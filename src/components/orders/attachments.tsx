"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ClipIcon, CloseIcon, FileIcon, WarningIcon } from "@/components/ui/icons";
import { MAX_FILE_BYTES, MAX_FILE_MB, formatBytes } from "@/lib/files";
import { ApiError, type LiveOrder } from "@/lib/orders/browser";
import { MAX_FILES } from "@/lib/orders/schema";

interface Attachment {
  file: File;
  /** Miniatura, si es una imagen. */
  thumbnail?: string;
  /** Por qué no se puede enviar. */
  error?: string;
}

const problemOf = ({ size }: File) => {
  if (!size) return "El archivo está vacío.";
  if (size > MAX_FILE_BYTES) return `Pesa más de ${MAX_FILE_MB} MB.`;
};

/** Archivos elegidos para un mensaje. Se suben al enviarlo. */
export function useAttachments(request: LiveOrder["request"]) {
  const [items, setItems] = useState<Attachment[]>([]);
  /** Identificador en el servidor de los que ya están subidos. */
  const uploaded = useRef(new Map<File, string>());
  const current = useRef(items);
  useEffect(() => {
    current.current = items;
  }, [items]);
  useEffect(() => () => current.current.forEach(release), []);

  const add = (files: File[]) =>
    setItems((previous) => {
      let free = MAX_FILES - previous.filter((item) => !item.error).length;
      return [
        ...previous,
        ...files.map((file) => {
          const error = problemOf(file) ?? (free-- > 0 ? undefined : `Solo puedes adjuntar ${MAX_FILES} archivos.`);
          const thumbnail = !error && /^image\/(png|jpeg|webp|gif|avif)$/.test(file.type) ? URL.createObjectURL(file) : undefined;
          return { file, error, thumbnail };
        }),
      ];
    });

  const remove = (item: Attachment) => {
    release(item);
    setItems((previous) => previous.filter((other) => other !== item));
  };

  const clear = useCallback(() => {
    current.current.forEach(release);
    setItems([]);
  }, []);

  /** Sube lo que falte. Devuelve los identificadores, o el error si algo no ha llegado. */
  const upload = async (): Promise<string[] | ApiError> => {
    const ids: string[] = [];
    for (const { file, error } of items) {
      if (error) continue;
      // Si un intento anterior se quedó a medias, no se vuelve a subir lo que ya llegó.
      const id = uploaded.current.get(file) ?? (await uploadFile(request, file));
      if (id instanceof ApiError) return id;
      uploaded.current.set(file, id);
      ids.push(id);
    }
    return ids;
  };

  return { items, ready: items.some((item) => !item.error), failed: items.some((item) => item.error), add, remove, clear, upload };
}

export type Attachments = ReturnType<typeof useAttachments>;

const release = ({ thumbnail }: Attachment) => thumbnail && URL.revokeObjectURL(thumbnail);

async function uploadFile(request: LiveOrder["request"], file: File): Promise<string | ApiError> {
  const json = { name: file.name, type: file.type, size: file.size };
  const slot = await request<{ id: string; partBytes: number }>("/archivos", { method: "POST", json });
  if (slot instanceof ApiError) return slot;
  for (let part = 0; part * slot.partBytes < file.size; part++) {
    const body = file.slice(part * slot.partBytes, (part + 1) * slot.partBytes);
    const answer = await request(`/archivos/${slot.id}?parte=${part}`, { method: "PUT", body });
    if (answer instanceof ApiError) return answer;
  }
  return slot.id;
}

/** Archivos ya elegidos y botón para añadir más. */
export function AttachmentPicker({ attachments, optional }: { attachments: Attachments; optional?: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const { items, add, remove } = attachments;
  const thumbnails = items.filter((item) => item.thumbnail);
  const others = items.filter((item) => !item.thumbnail);
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-4">
      {items.length > 0 && (
        <ul aria-label="Archivos adjuntos" className="flex flex-col gap-2">
          {thumbnails.length > 0 && (
            <li>
              <ul className="flex flex-wrap gap-2">
                {thumbnails.map((item) => (
                  <li key={item.thumbnail} className="relative size-24">
                    {/* eslint-disable-next-line @next/next/no-img-element -- es un archivo del propio navegador */}
                    <img src={item.thumbnail} alt={item.file.name} className="size-full rounded-16 bg-surface-strong object-cover" />
                    <button
                      type="button"
                      aria-label={`Quitar ${item.file.name}`}
                      onClick={() => remove(item)}
                      className="absolute top-2 right-2 flex size-6 items-center justify-center rounded-full bg-white hover:bg-hover"
                    >
                      <CloseIcon width={16} height={16} />
                    </button>
                  </li>
                ))}
              </ul>
            </li>
          )}
          {others.map((item, i) => (
            <li
              key={`${item.file.name}-${i}`}
              className={`flex w-full max-w-80 items-center gap-3 rounded-16 border px-4 py-3 ${item.error ? "border-error-text bg-error-soft" : "border-line bg-page"}`}
            >
              {item.error ? <WarningIcon className="shrink-0 text-error-text" /> : <FileIcon className="shrink-0" />}
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="type-label-small truncate">{item.file.name}</span>
                <span className={`type-note ${item.error ? "text-error-text" : "text-muted"}`}>
                  {item.error ?? formatBytes(item.file.size)}
                </span>
              </span>
              <button type="button" aria-label={`Quitar ${item.file.name}`} onClick={() => remove(item)} className="shrink-0 text-icon hover:text-ink">
                <CloseIcon width={20} height={20} />
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-col gap-1">
        <input
          ref={input}
          type="file"
          multiple
          hidden
          onChange={(event) => {
            add([...(event.target.files ?? [])]);
            event.target.value = "";
          }}
        />
        <button type="button" onClick={() => input.current?.click()} className="type-label-small flex items-center gap-2 self-start">
          <ClipIcon width={20} height={20} className="shrink-0" />
          <span className="underline underline-offset-3 hover:no-underline">Adjuntar archivos{optional && " (opcional)"}</span>
        </button>
        <p className="type-note text-muted">
          Hasta {MAX_FILES} archivos de {MAX_FILE_MB} MB cada uno
        </p>
      </div>
    </div>
  );
}

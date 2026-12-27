"use client";

import dynamic from "next/dynamic";
import { textLink } from "@/components/ui/button";
import { FileIcon } from "@/components/ui/icons";
import { useStoredModel } from "@/lib/calculator/use-stored-model";
import { formatBytes } from "@/lib/files";
import type { Size } from "@/lib/mesh/measure";
import { colorOf } from "@/lib/options";
import type { OrderView } from "@/lib/orders/types";
import { fileUrl } from "./history";

const Viewer = dynamic(() => import("@/components/quote/viewer"), { ssr: false });

/** Visor 3D con el archivo del pedido. */
export function ModelPanel({ order, buildVolume }: { order: OrderView; buildVolume: Size }) {
  const { file, options } = order;
  const { beds, failed } = useStoredModel(fileUrl(file), file.name, buildVolume);
  return (
    <div className="relative h-[440px] overflow-hidden rounded-56 bg-linear-to-b from-[#ededed] to-[#e9e9e9] tablet:h-[540px] desktop:h-[640px]">
      {beds && (
        <Viewer
          beds={beds}
          color={colorOf(options.color).hex}
          bedSize={[buildVolume[0], buildVolume[1]]}
          label={file.name}
          unsupported="Tu navegador no puede mostrar el modelo en 3D. Puedes descargar el archivo."
        />
      )}
      {!beds && (
        <div role="status" className="absolute inset-0 flex items-center justify-center p-12 text-center">
          {failed ? (
            <p className="type-body text-muted">No hemos podido enseñar el modelo. Puedes descargar el archivo.</p>
          ) : (
            <div className="h-1.5 w-60 overflow-hidden rounded-full bg-line">
              <div className="h-full w-2/5 animate-loading rounded-full bg-inverse-strong" />
              <span className="sr-only">Cargando el modelo</span>
            </div>
          )}
        </div>
      )}
      <div className="absolute top-6 left-6 flex max-w-[calc(100%-48px)] items-center gap-3 rounded-full bg-white py-3 pr-5 pl-4">
        <FileIcon className="shrink-0" />
        <span className="type-label-small truncate">{file.name}</span>
        <span className="type-note hidden shrink-0 text-muted tablet:inline">{formatBytes(file.size)}</span>
        <a href={fileUrl(file)} download={file.name} className={`${textLink} shrink-0`}>
          Descargar
        </a>
      </div>
    </div>
  );
}

import { Button } from "@/components/ui/button";
import { ArrowButton } from "@/components/ui/arrow-link";
import { AlertIcon, LockIcon, UploadIcon } from "@/components/ui/icons";
import type { ModelState } from "@/lib/calculator/use-model";
import { FORMATS_TEXT } from "@/lib/files";

interface DropzoneProps {
  state: Exclude<ModelState, { status: "ready" }>;
  dragging: boolean;
  onChoose: () => void;
  onExample: () => void;
}

export function Dropzone({ state, dragging, onChoose, onExample }: DropzoneProps) {
  const failed = state.status === "error" && !dragging;
  const border = dragging
    ? "bg-surface-strong outline-2 outline-inverse-strong"
    : failed
      ? "bg-surface outline-2 outline-dashed outline-error"
      : "bg-surface outline-[1.5px] outline-dashed outline-line-strong";

  return (
    <div className="flex flex-col gap-6 desktop:gap-10">
      <div
        className={`flex min-h-[410px] flex-col items-center justify-center gap-6 rounded-56 px-6 py-16 text-center outline-offset-[-1.5px] transition-colors tablet:min-h-[420px] desktop:min-h-[434px] desktop:px-10 desktop:py-20 ${border}`}
      >
        <span
          className={`flex size-18 items-center justify-center rounded-full ${failed ? "bg-error/15 text-error-text" : "bg-white"}`}
        >
          {failed ? <AlertIcon /> : <UploadIcon />}
        </span>
        <div aria-live="polite" className="flex flex-col items-center gap-2">
          <Message state={state} dragging={dragging} />
        </div>
        {state.status === "reading" && !dragging ? (
          <div className="flex h-17 items-center">
            <div className="h-1.5 w-60 overflow-hidden rounded-full bg-line tablet:w-80">
              <div className="h-full w-2/5 animate-loading rounded-full bg-inverse-strong" />
            </div>
          </div>
        ) : (
          <Button size="xl" onClick={onChoose} className={dragging ? "invisible" : ""}>
            {failed ? "Elegir otro archivo" : "Elegir archivo"}
          </Button>
        )}
      </div>
      <div className="flex flex-col items-start gap-4 tablet:flex-row tablet:items-center tablet:justify-between tablet:gap-8">
        <p className="type-body flex items-center gap-2.5 text-muted">
          <LockIcon className="shrink-0 text-ink" />
          Solo usamos tu archivo para calcular el precio y fabricar la pieza.
        </p>
        <ArrowButton onClick={onExample} disabled={state.status === "reading"} style={{ flexShrink: 0 }}>
          Probar con un archivo de ejemplo
        </ArrowButton>
      </div>
    </div>
  );
}

function Message({ state, dragging }: Pick<DropzoneProps, "state" | "dragging">) {
  if (dragging) return <h2 className="type-h2">Suelta el archivo para subirlo</h2>;
  switch (state.status) {
    case "reading":
      return (
        <>
          <h2 className="type-h2">Abriendo tu archivo</h2>
          <p className="type-body max-w-full truncate text-muted">{state.name}</p>
        </>
      );
    case "error":
      return (
        <>
          <h2 className="type-h2">No podemos leer este archivo</h2>
          <p className="type-body max-w-[520px] text-muted">{state.reason}</p>
        </>
      );
    default:
      return (
        <>
          <h2 className="type-h2">
            <span className="tablet:hidden">Sube tu archivo 3D</span>
            <span className="hidden tablet:inline">Arrastra aquí tu archivo 3D</span>
          </h2>
          <p className="type-body text-muted">{FORMATS_TEXT}</p>
        </>
      );
  }
}

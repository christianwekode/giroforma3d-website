import type { ReactNode } from "react";

/** Tarjeta de los formularios de entrada. */
export function AccessCard({ icon, title, text, children }: { icon?: ReactNode; title: string; text: string; children: ReactNode }) {
  return (
    <div className="mx-auto flex w-full max-w-[560px] flex-col gap-6 rounded-40 bg-surface-strong p-8 tablet:p-10">
      {icon && <span className="flex size-14 items-center justify-center rounded-full bg-white">{icon}</span>}
      <div className="flex flex-col gap-2">
        <h1 className="type-h2">{title}</h1>
        <p className="type-body text-muted">{text}</p>
      </div>
      {children}
    </div>
  );
}

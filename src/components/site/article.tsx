import type { ReactNode } from "react";

/** Página de solo texto, para los avisos legales. */
export function Article({ title, children }: { title: string; children: ReactNode }) {
  return (
    <article className="gutter pt-4 pb-16 tablet:pt-6 tablet:pb-20 desktop:pt-8 desktop:pb-30">
      <div className="type-body flex max-w-[720px] flex-col gap-4 text-muted [&_a]:underline [&_h2]:mt-6 [&_h2]:text-ink">
        <h1 className="type-h1 mb-4 text-ink">{title}</h1>
        {children}
      </div>
    </article>
  );
}

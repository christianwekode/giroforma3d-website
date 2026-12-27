import { SiteShell } from "@/components/site/shell";
import { ButtonLink } from "@/components/ui/button";

export default function NotFound() {
  return (
    <SiteShell>
      <div className="gutter flex flex-col items-center gap-10 py-20 text-center desktop:py-30">
        <div className="flex flex-col gap-3">
          <h1 className="type-h1">Esta página no existe</h1>
          <p className="type-body text-muted">Puede que el enlace esté mal escrito o que la hayamos movido.</p>
        </div>
        <ButtonLink href="/">Volver al inicio</ButtonLink>
      </div>
    </SiteShell>
  );
}

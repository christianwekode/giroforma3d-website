import { Reveal } from "@/components/ui/reveal";
import { SITE, phoneHref } from "@/lib/site";
import { ContactForm } from "./contact-form";

export function Contact() {
  return (
    <Reveal>
      <section
        id="contacto"
        className="grid gap-10 rounded-40 bg-surface px-6 py-10 tablet:rounded-56 tablet:p-12 desktop:grid-cols-[420px_1fr] desktop:gap-20 desktop:p-16"
      >
        <div className="flex flex-col gap-8">
          <div className="flex flex-col gap-3">
            <h2 className="type-h2">¿Tienes dudas? Escríbenos</h2>
            <p className="type-body text-muted">
              Cuéntanos qué quieres imprimir, aunque todavía no tengas el archivo.
            </p>
          </div>
          <div className="type-h5 flex flex-col items-start gap-2">
            <a href={`mailto:${SITE.email}`} className="hover:underline">
              {SITE.email}
            </a>
            <a href={phoneHref} className="hover:underline">
              {SITE.phone}
            </a>
          </div>
        </div>
        <ContactForm />
      </section>
    </Reveal>
  );
}

import { ArrowLink } from "@/components/ui/arrow-link";

const TIPS = [
  {
    title: "Varias piezas a la vez",
    text: "Si van en el mismo material y color, pueden ir en un solo archivo. Si no, súbelas por separado.",
  },
  {
    title: "Comprueba las medidas",
    text: "Exporta en milímetros. Verás las medidas de la pieza antes de enviarla.",
  },
  {
    title: "Cierra la malla",
    text: "Un modelo con agujeros o caras sueltas puede dar error o salir mal impreso.",
  },
];

/** Consejos que se esconden cuando ya hay un archivo abierto en la calculadora. */
export function Tips() {
  return (
    <section className="peer-data-ready:hidden flex flex-col gap-6 desktop:gap-8">
      <h2 className="type-h2">Antes de subir tu archivo</h2>
      <ul className="grid gap-3 tablet:grid-cols-3 tablet:gap-4 desktop:gap-6">
        {TIPS.map((tip) => (
          <li key={tip.title} className="flex flex-col gap-3 rounded-40 bg-surface p-8">
            <h3 className="type-body font-semibold">{tip.title}</h3>
            <p className="type-body text-muted">{tip.text}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

const HELP = [
  { title: "¿Tu archivo da error?", text: "Envíanoslo y lo revisamos a mano.", link: "Enviar archivo" },
  {
    title: "¿Todavía no tienes archivo?",
    text: "Cuéntanos tu idea y te decimos cómo seguir.",
    link: "Escribirnos",
  },
];

export function Help() {
  return (
    <section aria-label="Ayuda" className="grid gap-4 tablet:grid-cols-2 desktop:gap-8">
      {HELP.map((help) => (
        <div key={help.title} className="flex flex-col items-start gap-5 rounded-44 bg-surface px-6 py-8 tablet:p-8 desktop:gap-7 desktop:rounded-56 desktop:p-11">
          <div className="flex flex-1 flex-col gap-2">
            <h2 className="type-h3">{help.title}</h2>
            <p className="type-body text-muted">{help.text}</p>
          </div>
          <ArrowLink href="/#contacto">{help.link}</ArrowLink>
        </div>
      ))}
    </section>
  );
}

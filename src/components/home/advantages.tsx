import { LayersIcon, PriceIcon, SpeedIcon } from "@/components/ui/icons";
import { Reveal } from "@/components/ui/reveal";

const ADVANTAGES = [
  {
    Icon: SpeedIcon,
    title: "Rapidez",
    text: "Sabes el precio al momento y tu pieza entra en cola en cuanto confirmas.",
  },
  {
    Icon: LayersIcon,
    title: "Calidad",
    text: "Revisamos cada archivo antes de imprimir y cada pieza antes de entregarla.",
  },
  {
    Icon: PriceIcon,
    title: "Precio",
    text: "Pagas el material y el tiempo de máquina. Por eso cuesta menos que en otros sitios.",
  },
];

export function Advantages() {
  return (
    <section aria-label="Por qué elegirnos" className="grid gap-4 tablet:grid-cols-3 desktop:gap-8">
      {ADVANTAGES.map(({ Icon, title, text }, index) => (
        <Reveal key={title} delay={index * 100}>
          <div className="flex h-full flex-col items-center gap-6 rounded-24 bg-surface px-8 pt-12 pb-8 text-center">
            <Icon />
            <h2 className="type-h3">{title}</h2>
            <p className="type-body text-pretty text-muted">{text}</p>
          </div>
        </Reveal>
      ))}
    </section>
  );
}

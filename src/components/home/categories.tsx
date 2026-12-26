import Image from "next/image";
import accesorios from "@/assets/categoria-accesorios.webp";
import decoracion from "@/assets/categoria-decoracion.webp";
import figuras from "@/assets/categoria-figuras.webp";
import tecnicas from "@/assets/categoria-tecnicas.webp";
import { Reveal } from "@/components/ui/reveal";

const CATEGORIES = [
  { title: "Decoración", text: "Jarrones, lámparas y macetas.", image: decoracion },
  { title: "Figuras", text: "Juguetes articulados y miniaturas.", image: figuras },
  {
    title: "Piezas técnicas",
    text: "Carcasas, engranajes y prototipos.",
    image: tecnicas,
    crop: "origin-bottom-right scale-112 desktop:scale-105",
  },
  { title: "Accesorios", text: "Soportes, organizadores y recambios.", image: accesorios },
];

export function Categories() {
  return (
    <section className="flex flex-col gap-6 tablet:gap-10">
      <h2 className="type-h2">Qué imprimimos</h2>
      <div className="grid gap-4 tablet:grid-cols-2 tablet:gap-8">
        {CATEGORIES.map(({ title, text, image, crop = "" }, index) => (
          <Reveal key={title} delay={(index % 2) * 100}>
            <div className="relative flex h-[230px] flex-col justify-end gap-2 overflow-hidden rounded-56 bg-surface-strong p-6 desktop:h-[380px] desktop:p-11">
              <Image
                src={image}
                alt=""
                fill
                sizes="(min-width: 1200px) 640px, (min-width: 810px) 45vw, 100vw"
                className={`object-cover ${crop}`}
              />
              <h3 className="type-h2 relative">{title}</h3>
              <p className="type-body relative max-w-[300px] text-muted">{text}</p>
            </div>
          </Reveal>
        ))}
      </div>
    </section>
  );
}

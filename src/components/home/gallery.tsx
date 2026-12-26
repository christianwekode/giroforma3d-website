"use client";

import Image, { type StaticImageData } from "next/image";
import { useState } from "react";
import caballero from "@/assets/caballero.webp";
import engranaje from "@/assets/engranaje.webp";
import maceta from "@/assets/maceta.webp";
import organizador from "@/assets/organizador.webp";
import pulpo from "@/assets/pulpo.webp";

interface Work {
  name: string;
  material: string;
  badge: string;
  category: Category;
  image: StaticImageData;
}

const CATEGORIES = ["Figuras", "Decoración", "Piezas técnicas", "Accesorios"] as const;
type Category = (typeof CATEGORIES)[number];

/** Para añadir una impresión, guarda la foto en `src/assets` y suma una línea aquí. */
const WORKS: Work[] = [
  {
    name: "Engranaje planetario",
    material: "PETG gris y naranja",
    badge: "Pieza técnica",
    category: "Piezas técnicas",
    image: engranaje,
  },
  { name: "Maceta geométrica", material: "PLA mate terracota", badge: "Decoración", category: "Decoración", image: maceta },
  { name: "Pulpo articulado", material: "PLA seda rosa", badge: "Figura", category: "Figuras", image: pulpo },
  {
    name: "Organizador de mesa",
    material: "PLA mate amarillo",
    badge: "Accesorio",
    category: "Accesorios",
    image: organizador,
  },
  { name: "Caballero, 75 mm", material: "PLA gris", badge: "Figura", category: "Figuras", image: caballero },
];

export function Gallery() {
  const [filter, setFilter] = useState<Category | null>(null);
  const works = filter ? WORKS.filter((work) => work.category === filter) : WORKS;

  return (
    <section id="impresiones" className="flex flex-col gap-6 tablet:gap-10">
      <div className="flex flex-col gap-4 tablet:gap-6">
        <h2 className="type-h2">Impresiones que hemos realizado</h2>
        <div
          role="group"
          aria-label="Filtrar impresiones"
          className="-mx-6 -my-1 flex [scrollbar-width:none] gap-2 overflow-x-auto px-6 py-1 tablet:mx-0 tablet:px-0"
        >
          {[null, ...CATEGORIES].map((category) => (
            <button
              key={category}
              type="button"
              aria-pressed={filter === category}
              onClick={() => setFilter(category)}
              className="type-label shrink-0 rounded-33 border border-line px-6 py-3 transition-colors hover:bg-surface-strong aria-pressed:border-inverse aria-pressed:bg-inverse aria-pressed:text-white"
            >
              {category ?? "Todas"}
            </button>
          ))}
        </div>
      </div>
      {filter ? (
        <ul className="grid grid-cols-2 gap-x-4 gap-y-6 tablet:gap-x-8 tablet:gap-y-10 desktop:grid-cols-4">
          {works.map((work) => (
            <WorkCard key={work.name} work={work} />
          ))}
        </ul>
      ) : (
        <ul className="grid grid-cols-2 gap-x-4 gap-y-6 tablet:gap-x-8 tablet:gap-y-10 desktop:grid-cols-[640fr_304fr_304fr] desktop:gap-y-12">
          {works.map((work, index) => (
            <WorkCard key={work.name} work={work} featured={index === 0} />
          ))}
        </ul>
      )}
    </section>
  );
}

function WorkCard({ work, featured = false }: { work: Work; featured?: boolean }) {
  return (
    <li
      className={`flex flex-col gap-5 transition duration-500 ease-settle starting:translate-y-4 starting:opacity-0 ${featured ? "col-span-2 desktop:col-span-1 desktop:row-span-2" : ""}`}
    >
      <div
        className={`relative overflow-hidden rounded-40 bg-surface-strong ${featured ? "aspect-[342/345] tablet:aspect-[746/550] desktop:aspect-auto desktop:flex-1" : "aspect-[163/185] tablet:aspect-[357/360] desktop:aspect-[304/339]"}`}
      >
        <Image
          src={work.image}
          alt={work.name}
          fill
          sizes={
            featured
              ? "(min-width: 1200px) 640px, 100vw"
              : "(min-width: 1200px) 304px, (min-width: 810px) 45vw, 50vw"
          }
          className="object-cover transition-transform duration-700 ease-settle hover:scale-[1.03]"
        />
        <span className="type-badge pointer-events-none absolute top-3 left-3 rounded-40 bg-page p-2.5 text-muted shadow-badge tablet:top-5 tablet:left-5 tablet:p-3.5">
          {work.badge}
        </span>
      </div>
      <div className="flex flex-col gap-1">
        <h3 className="type-h5">{work.name}</h3>
        <p className="type-body text-muted">{work.material}</p>
      </div>
    </li>
  );
}

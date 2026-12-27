import Image, { type StaticImageData } from "next/image";
import type { CSSProperties } from "react";
import barco from "@/assets/barco.webp";
import dragon from "@/assets/dragon.webp";
import jarron from "@/assets/jarron.webp";
import lampara from "@/assets/lampara.webp";
import auriculares from "@/assets/soporte-auriculares.webp";
import { ButtonLink } from "@/components/ui/button";
import { QUOTE_PATH } from "@/lib/site";
import { Parallax } from "./parallax";

type Piece = {
  image: StaticImageData;
  alt: string;
  /** Cuánto se adelanta (negativo) o se atrasa al bajar, sin llegar a tapar el texto. */
  drift: number;
  /** Milisegundos que espera para aparecer. */
  delay: number;
  /** Segundos que tarda en subir o bajar mientras flota. Distintos en cada pieza para que no vayan a la vez. */
  float: number;
  place: string;
};

const PIECES: Piece[] = [
  {
    image: auriculares,
    alt: "Soporte de auriculares impreso en negro",
    drift: -0.12,
    delay: 0,
    float: 4.4,
    place:
      "-left-[30px] top-4 h-[180px] w-[130px] tablet:-left-10 tablet:top-[30px] tablet:h-[250px] tablet:w-[180px] desktop:-left-[50px] desktop:top-[70px] desktop:h-[350px] desktop:w-[250px]",
  },
  {
    image: barco,
    alt: "Barco de prueba impreso en azul",
    drift: -0.2,
    delay: 100,
    float: 3.6,
    place:
      "right-6 top-2.5 size-[138px] tablet:right-[30px] tablet:size-[200px] desktop:right-[30px] desktop:top-6 desktop:size-[240px]",
  },
  {
    image: lampara,
    alt: "Lámpara de mesa impresa en blanco",
    drift: 0.12,
    delay: 200,
    float: 4.8,
    place:
      "right-6 top-[530px] h-[204px] w-[min(158px,calc(50vw-31px))] max-[389px]:top-[575px] tablet:right-10 tablet:top-[620px] tablet:h-[280px] tablet:w-[200px] desktop:right-[max(40px,calc(50%-630px))] desktop:top-[420px] desktop:h-[370px] desktop:w-[260px]",
  },
  {
    image: dragon,
    alt: "Dragón articulado impreso en naranja",
    drift: 0.08,
    delay: 100,
    float: 4,
    place:
      "left-6 top-[570px] size-[min(164px,calc(50vw-31px))] max-[389px]:top-[600px] tablet:left-10 tablet:top-[650px] tablet:size-[240px] desktop:left-[170px] desktop:top-[525px] desktop:size-[280px]",
  },
  {
    image: jarron,
    alt: "Jarrón en espiral impreso en verde",
    drift: 0.15,
    delay: 300,
    float: 3.4,
    place:
      "hidden tablet:block tablet:left-1/2 tablet:-ml-[85px] tablet:top-[680px] tablet:h-[240px] tablet:w-[180px] desktop:-ml-[100px] desktop:top-[550px] desktop:h-[270px] desktop:w-[200px]",
  },
];

export function Hero() {
  return (
    <Parallax className="relative mx-auto h-[750px] max-w-[1440px] tablet:h-[930px] desktop:h-[840px]">
      {PIECES.map(({ image, alt, drift, delay, float, place }, index) => (
        <div
          key={alt}
          className={`absolute animate-float [--float-height:7px] desktop:[--float-height:11px] ${place}`}
          style={
            {
              transform: `translate3d(0, calc(var(--scroll, 0) * ${drift} * 1px), 0)`,
              "--float-time": `${float}s`,
              // En negativo, cada una empieza en un punto distinto del recorrido.
              "--float-delay": `${index * -1.7}s`,
            } as CSSProperties
          }
        >
          <div
            className="relative size-full animate-hero overflow-hidden rounded-24 bg-surface-strong tablet:rounded-40"
            style={{ animationDelay: `${200 + delay}ms` }}
          >
            <Image
              src={image}
              alt={alt}
              fill
              preload
              sizes="(min-width: 1200px) 300px, (min-width: 810px) 240px, 164px"
              className="object-cover"
            />
          </div>
        </div>
      ))}
      <div className="absolute inset-x-0 top-[226px] flex flex-col items-center gap-[30px] px-6 text-center tablet:top-[290px] desktop:top-[190px] desktop:gap-10">
        <div className="flex max-w-[680px] flex-col items-center gap-3">
          <h1 className="type-h1 max-[350px]:text-[30px]">
            Sube tu archivo 3D
            <br />y te lo imprimimos
          </h1>
          <p className="type-body max-w-80 text-muted tablet:max-w-[540px]">
            Calcula el precio aproximado en segundos. Rápido, con buen acabado y más barato que la competencia.
          </p>
        </div>
        <div className="flex flex-wrap justify-center gap-2.5 tablet:gap-6">
          <ButtonLink href={QUOTE_PATH}>Calcular presupuesto</ButtonLink>
          <ButtonLink href="#impresiones" variant="secondary">
            Ver impresiones
          </ButtonLink>
        </div>
      </div>
    </Parallax>
  );
}

"use client";

import { useId, useState } from "react";
import { MAX_FILE_MB } from "@/lib/files";

const QUESTIONS = [
  {
    question: "¿El precio de la calculadora es el definitivo?",
    answer:
      "No, es una estimación. Cuando envías la solicitud revisamos el archivo y te confirmamos el precio final antes de imprimir.",
  },
  {
    question: "¿Qué archivos puedo subir?",
    answer: `STL, OBJ, 3MF y STEP de hasta ${MAX_FILE_MB} MB. Si el tuyo pesa más o da error, escríbenos y lo vemos.`,
  },
  {
    question: "¿Qué material me conviene?",
    answer:
      "PLA para decoración, figuras y prototipos, porque da mejor detalle. PETG para piezas de uso diario, porque aguanta mejor los golpes y el calor.",
  },
  {
    question: "¿Cuánto tardáis?",
    answer:
      "Depende del tamaño y de la cantidad. La calculadora te da un plazo aproximado y te lo confirmamos junto con el precio final.",
  },
  {
    question: "No tengo archivo 3D, ¿qué hago?",
    answer: "Cuéntanos qué necesitas en el formulario de contacto y te decimos cómo seguir.",
  },
];

export function Faq() {
  const [open, setOpen] = useState(0);
  const id = useId();

  return (
    <section
      id="preguntas"
      className="grid gap-6 tablet:gap-10 desktop:grid-cols-[376px_1fr] desktop:items-start desktop:gap-20"
    >
      <h2 className="type-h2">Preguntas frecuentes</h2>
      <div className="flex flex-col gap-4">
        {QUESTIONS.map(({ question, answer }, index) => {
          const active = open === index;
          return (
            <div
              key={question}
              className={`rounded-16 border bg-surface px-5 transition-colors ${active ? "border-line" : "border-transparent"}`}
            >
              <h3>
                <button
                  type="button"
                  aria-expanded={active}
                  aria-controls={`${id}-${index}`}
                  onClick={() => setOpen(active ? -1 : index)}
                  className="type-body flex w-full items-center justify-between gap-6 py-[19px] text-left"
                >
                  {question}
                  <span
                    aria-hidden
                    className={`relative size-4 shrink-0 text-icon transition-transform duration-300 ease-settle before:absolute before:inset-x-0 before:top-[7px] before:h-[1.5px] before:bg-current after:absolute after:inset-y-0 after:left-[7px] after:w-[1.5px] after:bg-current ${active ? "rotate-45" : ""}`}
                  />
                </button>
              </h3>
              <div
                id={`${id}-${index}`}
                inert={!active}
                className={`grid transition-[grid-template-rows] duration-400 ease-settle ${active ? "grid-rows-[1fr]" : "grid-rows-[0fr]"}`}
              >
                <div className="overflow-hidden">
                  <p className="type-body border-t border-line pt-4 pr-10 pb-9 text-muted">{answer}</p>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

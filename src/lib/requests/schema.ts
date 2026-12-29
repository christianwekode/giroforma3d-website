import { z } from "zod";
import { COLOR_IDS, FINISH_IDS, MATERIAL_IDS, MAX_QUANTITY } from "../options";

/** Texto de una sola línea, sin saltos ni caracteres de control. */
export const line = z.string().transform((text) => text.replace(/[\u0000-\u001f\u007f]+/g, " ").trim());

const person = {
  name: line.pipe(z.string().min(1).max(120)),
  email: z.email().max(200),
};

const printOptions = z.object({
  material: z.enum(MATERIAL_IDS),
  color: z.enum(COLOR_IDS),
  finish: z.enum(FINISH_IDS),
  infill: z.number().int().min(0).max(100),
  quantity: z.number().int().min(1).max(MAX_QUANTITY),
});

/** Lo que cambia el peso y el tiempo de una pieza. */
export const sliceRequestSchema = printOptions.pick({ material: true, finish: true, infill: true });

const measure = z.number().finite().nonnegative().max(1e9);

export const quoteRequestSchema = z.object({
  ...person,
  phone: line.pipe(z.string().max(40)),
  comments: z.string().trim().max(3000),
  options: printOptions,
  /** Medidas de la pieza más grande en mm, volumen en mm³ y cuántas piezas trae el archivo. */
  model: z.object({
    size: z.tuple([measure, measure, measure]),
    volume: measure,
    pieces: z.number().int().min(1).max(1e6),
  }),
  /** Por pieza o por juego. Falta si no se ha podido calcular. */
  estimate: z.object({ grams: measure, supportGrams: measure, seconds: measure }).nullable(),
});

export const contactRequestSchema = z.object({
  ...person,
  message: z.string().trim().min(1).max(5000),
});

export type QuoteRequest = z.infer<typeof quoteRequestSchema>;
export type ContactRequest = z.infer<typeof contactRequestSchema>;

/** Respuesta a una solicitud de presupuesto. Si no se ha podido avisar por correo, lleva el enlace al pedido. */
export interface QuoteAnswer {
  mailed: boolean;
  path?: string;
}

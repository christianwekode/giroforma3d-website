import { formatBytes } from "../files";
import { formatDays, formatDuration, formatEuros, formatGrams, formatSize, formatVolume } from "../format";
import { FINISHES, colorOf, describeOptions, describeQuantity, unitOf } from "../options";
import type { Config } from "../pricing/config";
import type { Quote } from "../pricing/quote";
import type { ContactRequest, QuoteRequest } from "../requests/schema";
import type { Attachment, Mail } from "./send";

type Row = [label: string, value: string];
interface Section {
  title: string;
  rows?: Row[];
  text?: string;
}

export function quoteMail(request: QuoteRequest, file: Attachment, quote: Quote | null, config: Config): Mail {
  const { options, model, estimate } = request;
  const { material, color, finish, infill, quantity } = options;
  const amount = describeQuantity(quantity, model.pieces);
  const unit = unitOf(model.pieces);
  const price = quote ? formatEuros(quote.total) : "precio a consultar";
  const sections: Section[] = [
    {
      title: "Contacto",
      rows: [
        ["Nombre", request.name],
        ["Correo", request.email],
        ["Teléfono", request.phone || "No lo ha dejado"],
      ],
    },
    { title: "Comentarios", text: request.comments || "Sin comentarios." },
    {
      title: "Pedido",
      rows: [
        ["Cantidad", amount],
        ["Material", material],
        ["Color", colorOf(color).name],
        ["Acabado", `${FINISHES[finish].name}, capas de ${formatMillimeters(FINISHES[finish].print.layerHeight)}`],
        ["Relleno", `${infill} %`],
      ],
    },
    {
      title: "Archivo",
      rows: [
        ["Nombre", file.filename],
        ["Tamaño", formatBytes(file.content.byteLength)],
        ["Piezas", String(model.pieces)],
        [model.pieces > 1 ? "Pieza más grande" : "Medidas", formatSize(model.size)],
        ["Volumen", formatVolume(model.volume)],
      ],
    },
    {
      title: "Impresión estimada",
      rows:
        estimate && quote
          ? [
              [`Peso por ${unit}`, formatGrams(estimate.grams)],
              [`Soportes por ${unit}`, estimate.supportGrams >= 0.1 ? formatGrams(estimate.supportGrams) : "No necesita"],
              [`Tiempo por ${unit}`, formatDuration(estimate.seconds)],
              ["Peso total", formatGrams(quote.grams)],
              ["Tiempo total", formatDuration(quote.seconds)],
              ["Plazo", formatDays(quote.deliveryDays)],
            ]
          : undefined,
      text:
        estimate && quote
          ? undefined
          : "La calculadora no ha podido estimar este archivo (alguna pieza no cabe en la impresora o el modelo da error). Hay que revisarlo a mano.",
    },
  ];
  if (quote) {
    sections.push({
      title: "Precio aproximado",
      rows: [
        ["Material", formatEuros(quote.material)],
        ["Impresión", formatEuros(quote.printing)],
        ["Preparación", formatEuros(quote.setup)],
        ...(quote.minimumExtra ? [["Hasta el pedido mínimo", formatEuros(quote.minimumExtra)] as Row] : []),
        ["Total", formatEuros(quote.total)],
        [`Por ${unit}`, formatEuros(quote.perUnit)],
        [
          "Tarifas aplicadas",
          `${material} ${formatEuros(config.materiales[material].precioKg)}/kg, ${formatEuros(config.precioHora)}/h, margen ${config.margenPorcentaje.toLocaleString("es-ES")} %`,
        ],
      ],
    });
  }
  return {
    subject: `Presupuesto: ${file.filename}, ${amount}, ${price}`,
    replyTo: { name: request.name, address: request.email },
    attachments: [file],
    ...render("Nueva solicitud de presupuesto", `${describeOptions(options)}. ${amount}, ${price}.`, sections),
  };
}

export function contactMail(request: ContactRequest, file?: Attachment): Mail {
  const rows: Row[] = [
    ["Nombre", request.name],
    ["Correo", request.email],
  ];
  if (file) rows.push(["Archivo", `${file.filename} (${formatBytes(file.content.byteLength)})`]);
  return {
    subject: `Mensaje de ${request.name} desde la web`,
    replyTo: { name: request.name, address: request.email },
    attachments: file && [file],
    ...render("Nuevo mensaje desde la web", "Responde a este correo para contestar directamente.", [
      { title: "Contacto", rows },
      { title: "Mensaje", text: request.message },
    ]),
  };
}

const formatMillimeters = (mm: number) => `${mm.toLocaleString("es-ES", { minimumFractionDigits: 2 })} mm`;

const escape = (text: string) =>
  text.replace(/[&<>"']/g, (character) => `&#${character.charCodeAt(0)};`).replace(/\r?\n/g, "<br>");

function render(title: string, intro: string, sections: Section[]): Pick<Mail, "html" | "text"> {
  const date = new Date().toLocaleString("es-ES", { dateStyle: "long", timeStyle: "short", timeZone: "Europe/Madrid" });
  const blocks = sections.map(({ title, rows, text }) => {
    const content = rows
      ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${rows
          .map(
            ([label, value]) =>
              `<tr><td style="padding:6px 16px 6px 0;width:190px;color:#5b5b5b;vertical-align:top">${escape(label)}</td><td style="padding:6px 0;vertical-align:top;word-break:break-word">${escape(value)}</td></tr>`,
          )
          .join("")}</table>`
      : `<p style="margin:0;padding:6px 0">${escape(text ?? "")}</p>`;
    return `<tr><td style="padding:20px 32px;border-top:1px solid #e4e4e4"><h2 style="margin:0 0 6px;font-size:16px;font-weight:600">${escape(title)}</h2>${content}</td></tr>`;
  });
  const html = `<!doctype html><html lang="es"><body style="margin:0;padding:24px;background:#f2f2f2;font:15px/1.5 Inter,Helvetica,Arial,sans-serif;color:#0e0e0e"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:640px;margin:0 auto;background:#fff;border-radius:16px"><tr><td style="padding:32px"><h1 style="margin:0 0 6px;font-size:24px;font-weight:500">${escape(title)}</h1><p style="margin:0;color:#5b5b5b">${escape(intro)}</p></td></tr>${blocks.join("")}<tr><td style="padding:20px 32px 32px;border-top:1px solid #e4e4e4;color:#5b5b5b;font-size:13px">Recibido el ${escape(date)}</td></tr></table></body></html>`;
  const text = [
    title,
    intro,
    ...sections.map(({ title, rows, text }) =>
      [title.toUpperCase(), ...(rows ? rows.map(([label, value]) => `${label}: ${value}`) : [text])].join("\n"),
    ),
    `Recibido el ${date}`,
  ].join("\n\n");
  return { html, text };
}

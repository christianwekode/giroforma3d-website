import { formatBytes } from "../files";
import type { ContactRequest } from "../requests/schema";
import { escape } from "./html";
import type { Attachment, Mail } from "./send";

type Row = [label: string, value: string];
interface Section {
  title: string;
  rows?: Row[];
  text?: string;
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

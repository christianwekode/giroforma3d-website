import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import nodemailer, { type SendMailOptions } from "nodemailer";
import { SITE } from "../site";

export interface Attachment {
  filename: string;
  content: Buffer;
  contentType?: string;
  /** Para enseñar una imagen dentro del propio correo. */
  cid?: string;
}

export interface Mail {
  /** Si falta, es para quien lleva el negocio: va a `CORREO_DESTINO`. */
  to?: { name: string; address: string };
  subject: string;
  html: string;
  text: string;
  replyTo: { name: string; address: string };
  attachments?: Attachment[];
}

const DEFAULT_RECIPIENT = "christian@wekode.es";
/** Dirección de pruebas de Resend: solo entrega al dueño de la cuenta. */
const RESEND_TEST_SENDER = "onboarding@resend.dev";
const DEV_FOLDER = ".correos";
/** Si el servidor de correo no responde, se avisa al visitante antes de que Vercel corte la función. */
const TIMEOUTS = { connectionTimeout: 8_000, greetingTimeout: 8_000, socketTimeout: 15_000 };

export async function sendMail(mail: Mail): Promise<void> {
  const { RESEND_API_KEY, SMTP_URL, CORREO_DESTINO, CORREO_REMITENTE, NODE_ENV } = process.env;
  const message = {
    ...mail,
    to: mail.to ?? (CORREO_DESTINO || DEFAULT_RECIPIENT),
    from: { name: SITE.name, address: CORREO_REMITENTE || RESEND_TEST_SENDER },
  };

  if (RESEND_API_KEY) {
    const auth = { user: "resend", pass: RESEND_API_KEY };
    await nodemailer
      .createTransport({ host: "smtp.resend.com", port: 465, secure: true, auth, ...TIMEOUTS })
      .sendMail(message);
  } else if (SMTP_URL) {
    await nodemailer.createTransport({ url: SMTP_URL, ...TIMEOUTS }).sendMail(message);
  } else if (NODE_ENV === "development") {
    await saveForReview(message);
  } else {
    throw new Error("Falta configurar el correo: define RESEND_API_KEY o SMTP_URL.");
  }
}

/** Mientras desarrollas sin clave de correo, el mensaje se guarda en un archivo que puedes abrir. */
async function saveForReview(message: SendMailOptions) {
  const { message: content } = await nodemailer.createTransport({ streamTransport: true, buffer: true }).sendMail(message);
  await mkdir(DEV_FOLDER, { recursive: true });
  const moment = new Date().toISOString().replace(/[:.]/g, "-");
  const file = path.join(DEV_FOLDER, `${moment}-${randomUUID().slice(0, 4)}.eml`);
  await writeFile(file, content as Buffer);
  console.warn(`Correo NO enviado (falta RESEND_API_KEY o SMTP_URL). Lo tienes guardado en ${file}`);
}

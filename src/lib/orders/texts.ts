import { formatCents, formatDate, formatDayMonth } from "../format";
import type { EventView, OrderView } from "./types";

/** Lo que se cuenta de un pedido en cada momento, según quién lo mira. */

interface Text {
  title: string;
  text?: string;
}

/** Cómo ha ido el último intento de pago, al volver de Stripe. */
export type PaymentStep = "confirming" | "failed" | undefined;

const REFUND_TIME = "Pueden tardar entre 5 y 10 días en llegar a tu cuenta.";
const BANK_TIME = "Puede tardar entre 5 y 10 días en llegar a tu cuenta.";

export const statusText = (order: OrderView, step: PaymentStep): Text =>
  order.role === "admin" ? adminStatus(order) : clientStatus(order, step);

const hadPrice = (order: OrderView) => order.events.some((event) => event.type === "price-void");

function clientStatus(order: OrderView, step: PaymentStep): Text {
  const refunded = `Te hemos devuelto ${formatCents(order.refundedCents)}. ${REFUND_TIME}`;
  switch (order.status) {
    case "review":
      return hadPrice(order)
        ? {
            title: "Estamos preparando otro precio",
            text: "Hemos anulado el anterior. Te escribiremos en cuanto esté el nuevo.",
          }
        : { title: "Estamos revisando tu archivo", text: "En menos de 24 horas te enviaremos el precio final por correo." };
    case "payment":
      if (step === "confirming")
        return { title: "Estamos confirmando tu pago", text: "Suele tardar unos segundos. La página se actualiza sola." };
      if (step === "failed")
        return { title: "El pago no se ha completado", text: "No se ha cobrado nada. Puedes volver a intentarlo." };
      return { title: "Ya tienes el precio final", text: "Cuando pagues, empezamos a fabricar tu pieza." };
    case "paid":
      return { title: "Hemos recibido tu pago", text: "Te avisaremos por correo cuando empecemos a fabricar." };
    case "production":
      return order.repeating
        ? {
            title: "Estamos repitiendo tu pieza",
            text: "No tienes que pagar nada más. Te avisaremos cuando salga el envío.",
          }
        : { title: "Estamos fabricando tu pieza", text: "Te avisaremos por correo cuando salga el envío." };
    case "shipped":
      return { title: "Tu pedido está en camino", text: "Puedes ver dónde está en la web del transportista." };
    case "finished":
      if (order.resolution === "refund") return { title: "Reclamación resuelta", text: refunded };
      return {
        title: "Pedido entregado",
        text: order.can.claim
          ? `Si algo no está bien, puedes reclamar hasta el ${formatDate(order.claimUntil!)}.`
          : `El plazo para reclamar terminó el ${formatDate(order.claimUntil!)}. Puedes seguir escribiéndonos.`,
      };
    case "dispute":
      return {
        title: "Estamos revisando tu reclamación",
        text: "Te responderemos en el historial y te llegará un correo.",
      };
    case "cancelled":
      return { title: "Pedido cancelado", text: order.paidCents ? refunded : "No se ha cobrado nada." };
  }
}

function adminStatus(order: OrderView): Text {
  const paid = formatCents(order.paidCents);
  switch (order.status) {
    case "review":
      return hadPrice(order)
        ? {
            title: "Falta un precio nuevo",
            text: "El anterior está anulado. El cliente no puede pagar hasta que pongas otro.",
          }
        : { title: "Falta el precio final", text: "Revisa el archivo y pon el precio. El cliente lo recibirá por correo." };
    case "payment":
      return {
        title: "Esperando el pago",
        text: `El cliente ya puede pagar ${formatCents(order.price!.totalCents)}. Para cambiar el precio, anúlalo y pon otro.`,
      };
    case "paid":
      return { title: "Listo para fabricar", text: `El pago de ${paid} está confirmado.` };
    case "production":
      return order.repeating
        ? {
            title: "Hay que repetir la pieza",
            text: "El cliente no paga nada más. Cuando la envíes, añade el nuevo seguimiento.",
          }
        : { title: "La pieza se está fabricando", text: "Cuando la envíes, añade el enlace de seguimiento." };
    case "shipped":
      return { title: "El pedido está en camino", text: "Márcalo como finalizado cuando se confirme la entrega." };
    case "finished":
      if (order.resolution === "refund")
        return {
          title: "Reclamación resuelta",
          text: `Has devuelto ${formatCents(order.refundedCents)} y el pedido sigue finalizado.`,
        };
      return {
        title: "Pedido entregado",
        text: order.can.claim
          ? `El cliente puede reclamar hasta el ${formatDate(order.claimUntil!)}.`
          : `El plazo para reclamar terminó el ${formatDate(order.claimUntil!)}.`,
      };
    case "dispute":
      return {
        title: "El cliente ha reclamado",
        text: "Escríbele en el historial y, cuando lo tengáis claro, resuelve la reclamación.",
      };
    case "cancelled":
      return {
        title: "Pedido cancelado",
        text: order.paidCents
          ? `Se han devuelto ${formatCents(order.refundedCents)} a la tarjeta del cliente.`
          : "El cliente no había pagado. No hay nada que devolver.",
      };
  }
}

/** Título y explicación de una entrada del historial. Lo que ha escrito una persona se enseña aparte. */
export function eventText(event: EventView, order: OrderView): Text {
  const admin = order.role === "admin";
  const { data, text } = event;
  const amount = formatCents(data.cents ?? 0);
  const because = text && `Motivo: ${text}`;
  switch (event.type) {
    case "request":
      if (!admin)
        return { title: "Solicitud recibida", text: "Revisamos el archivo y te enviamos el precio final en menos de 24 horas." };
      return {
        title: "Solicitud recibida",
        text:
          data.cents === undefined
            ? "Enviada desde la calculadora, que no ha podido dar un precio."
            : `Enviada desde la calculadora con un precio aproximado de ${amount}.`,
      };
    case "message":
      return { title: event.author === "admin" ? "Giroforma3D" : admin ? order.name : "Tú" };
    case "price":
      return { title: "Precio final" };
    case "price-void":
      return { title: "Precio anulado", text: join(`El precio de ${amount} ya no es válido.`, because) };
    case "payment":
      return { title: "Pago recibido", text: `${amount}, con tarjeta.` };
    case "payment-returned":
      return {
        title: `Pago de ${amount} devuelto`,
        text: "Llegó cuando el precio ya no era válido y se ha devuelto entero.",
      };
    case "production":
      return data.repeat
        ? { title: "Empieza la fabricación", text: "Repetición de la pieza." }
        : { title: "Empieza la fabricación" };
    case "shipping":
      return {
        title: "Pedido enviado",
        text: admin ? "El cliente ha recibido el enlace de seguimiento." : "Puedes seguirlo en la web del transportista.",
      };
    case "tracking":
      return {
        title: "Nuevo enlace de seguimiento",
        text: admin ? "El cliente ha recibido el enlace nuevo." : "El anterior ya no vale.",
      };
    case "finished": {
      const day = formatDayMonth(data.claimUntil!);
      return {
        title: "Pedido entregado",
        text: admin ? `El cliente puede reclamar hasta el ${day}.` : `Puedes reclamar hasta el ${day} si algo no está bien.`,
      };
    }
    case "claim":
      return { title: admin ? `Reclamación de ${order.name}` : "Tu reclamación" };
    case "dispute":
      return {
        title: "Pedido en disputa",
        text: admin ? "Responde al cliente y resuelve la reclamación." : "Revisamos lo que ha pasado y te respondemos aquí.",
      };
    case "resolution":
      return { title: "Reclamación resuelta", text };
    case "refund":
      return { title: `Devolución de ${amount}`, text: admin ? "Enviada por Stripe a la tarjeta del cliente." : BANK_TIME };
    case "cancelled":
      return { title: "Pedido cancelado", text: cancelText(event, admin, because) };
  }
}

function cancelText({ author, data }: EventView, admin: boolean, because: string): string {
  if (author === "client")
    return admin
      ? join("Lo ha cancelado el cliente. No se había cobrado nada.", because)
      : "Lo has cancelado tú. No se ha cobrado nada.";
  if (admin) return because;
  return join("Lo ha cancelado Giroforma3D.", data.cents ? "" : "No se ha cobrado nada.", because);
}

const join = (...parts: string[]) => parts.filter(Boolean).join(" ");

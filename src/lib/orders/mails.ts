import { formatCents, formatDate } from "../format";
import { claimDeadline, orderNumber } from "./rules";
import type { Order } from "./store";

/** Contenido de los correos de un pedido. El aspecto está en `lib/mail/order-mail.ts`. */
export interface OrderMail {
  to: "client" | "admin";
  /** Sin el número de pedido, que se añade al enviarlo. */
  subject: string;
  title: string;
  text: string;
  quote?: { author: string; text: string };
  /** Enseña el desglose del precio. */
  price?: boolean;
  button: string;
  /** Si no lleva a la página del pedido. */
  link?: string;
  /** Debajo del botón. */
  note?: string;
}

const US = "Giroforma3D";
const REFUND_TIME = "Verás el dinero en tu tarjeta en un plazo de 5 a 10 días.";

export const totalCents = (order: Order) => (order.pieceCents ?? 0) + (order.shippingCents ?? 0);

/** Nombre de pila para saludar. Si no parece un nombre se deja fuera, para que nadie cuele texto en nuestros correos. */
export function firstName(name: string): string | undefined {
  const [first] = name.trim().split(/\s+/);
  return /^[\p{L}'’·-]{2,30}$/u.test(first) ? first : undefined;
}

function toClient(order: Order, mail: Omit<OrderMail, "to" | "button"> & { button?: string }): OrderMail {
  const name = firstName(order.name);
  return {
    to: "client",
    button: "Ver mi pedido",
    note: `Para entrar te pediremos este correo: ${order.email}`,
    ...mail,
    text: `${name ? `Hola, ${name}` : "Hola"}. ${mail.text}`,
  };
}

const toAdmin = (mail: Omit<OrderMail, "to" | "button"> & { button?: string }): OrderMail => ({
  to: "admin",
  button: "Abrir el pedido",
  ...mail,
});

const quote = (author: string, text: string) => (text ? { author, text } : undefined);

export const clientMails = {
  request: (order: Order) =>
    toClient(order, {
      subject: "Hemos recibido tu solicitud",
      title: "Hemos recibido tu solicitud",
      text: "Revisaremos el archivo y en menos de 24 horas te enviaremos el precio final. Desde tu pedido puedes ver cómo va y escribirnos.",
    }),
  price: (order: Order, note: string) =>
    toClient(order, {
      subject: "Tu precio final",
      title: `Tu precio final es ${formatCents(totalCents(order))}`,
      text: "Hemos revisado la pieza y se puede imprimir tal como la enviaste. Empezamos a fabricarla en cuanto recibamos el pago.",
      quote: quote(US, note),
      price: true,
      button: "Ver y pagar",
    }),
  priceVoid: (order: Order, cents: number, reason: string) =>
    toClient(order, {
      subject: "Hemos anulado el precio",
      title: "Hemos anulado el precio",
      text: `El precio de ${formatCents(cents)} ya no es válido. Estamos preparando otro y te avisaremos cuando esté listo.`,
      quote: quote(US, reason),
    }),
  payment: (order: Order) =>
    toClient(order, {
      subject: "Pago recibido",
      title: "Hemos recibido tu pago",
      text: "Gracias. Te avisaremos cuando empecemos a fabricar tu pieza.",
      price: true,
    }),
  paymentReturned: (order: Order, cents: number) =>
    toClient(order, {
      subject: "Te devolvemos el pago",
      title: `Te devolvemos ${formatCents(cents)}`,
      text: `Este pago ha llegado cuando el precio ya no era válido y lo hemos devuelto entero. ${REFUND_TIME}`,
    }),
  production: (order: Order) =>
    toClient(order, {
      subject: "Estamos fabricando tu pieza",
      title: "Tu pieza ya está en la impresora",
      text: "Te escribiremos en cuanto salga el envío.",
    }),
  shipping: (order: Order, changed = false) =>
    toClient(order, {
      subject: changed ? "Nuevo enlace de seguimiento" : "Tu pedido está en camino",
      title: changed ? "Hemos cambiado el enlace de seguimiento" : "Tu pedido está en camino",
      text: "Puedes seguir el envío en la web del transportista.",
      button: "Seguir el envío",
      link: order.trackingUrl!,
      note: "También tienes el enlace de seguimiento dentro de tu pedido.",
    }),
  finished: (order: Order) =>
    toClient(order, {
      subject: "Tu pedido está entregado",
      title: "Tu pedido está entregado",
      text: `Esperamos que la pieza te guste. Si algo no está bien, puedes reclamar hasta el ${formatDate(claimDeadline(order.finishedAt!))}.`,
    }),
  message: (order: Order, text: string) =>
    toClient(order, {
      subject: "Tienes un mensaje nuevo",
      title: "Te hemos escrito",
      text: "Hay un mensaje nuevo en tu pedido.",
      quote: quote(US, text || "Hemos añadido archivos."),
      button: "Responder",
      note: "Responde desde tu pedido, no a este correo.",
    }),
  claim: (order: Order, text: string) =>
    toClient(order, {
      subject: "Hemos recibido tu reclamación",
      title: "Hemos recibido tu reclamación",
      text: "La revisaremos y te responderemos en menos de 24 horas.",
      quote: quote(order.name, text),
    }),
  claimContinues: (order: Order, text: string) =>
    toClient(order, {
      subject: "Hemos respondido a tu reclamación",
      title: "Hemos respondido a tu reclamación",
      text: "Hemos revisado tu reclamación y el pedido sigue como estaba.",
      quote: quote(US, text),
    }),
  claimRepeats: (order: Order, text: string) =>
    toClient(order, {
      subject: "Vamos a repetir tu pieza",
      title: "Vamos a repetir tu pieza",
      text: "Hemos revisado tu reclamación. Fabricamos la pieza otra vez y te la enviamos sin coste.",
      quote: quote(US, text),
    }),
  claimRefund: (order: Order, cents: number, text: string) =>
    toClient(order, {
      subject: `Te devolvemos ${formatCents(cents)}`,
      title: `Te devolvemos ${formatCents(cents)}`,
      text: `Hemos revisado tu reclamación. ${REFUND_TIME}`,
      quote: quote(US, text),
    }),
  cancelled: (order: Order, reason: string) =>
    toClient(order, {
      subject: "Pedido cancelado",
      title: "Tu pedido está cancelado",
      text: "No hemos cobrado nada. Si quieres retomarlo, vuelve a enviarnos el archivo.",
      quote: quote(US, reason),
    }),
  cancelledRefund: (order: Order, cents: number, reason: string) =>
    toClient(order, {
      subject: "Pedido cancelado, te devolvemos el dinero",
      title: "Hemos cancelado tu pedido",
      text: `Te devolvemos los ${formatCents(cents)} que pagaste. ${REFUND_TIME}`,
      quote: quote(US, reason),
    }),
};

export const adminMails = {
  request: (order: Order, comments: string) =>
    toAdmin({
      subject: "Solicitud nueva",
      title: `Solicitud nueva de ${order.name}`,
      text: `${order.approxCents === null ? "La calculadora no ha podido dar un precio" : `Precio aproximado: ${formatCents(order.approxCents)}`}. Revisa el archivo y pon el precio final.`,
      quote: quote(order.name, comments),
    }),
  message: (order: Order, text: string) =>
    toAdmin({
      subject: `Mensaje de ${order.name}`,
      title: `${order.name} te ha escrito`,
      text: `Hay un mensaje nuevo en el pedido ${orderNumber(order.id)}.`,
      quote: quote(order.name, text || "Ha añadido archivos."),
      button: "Responder",
    }),
  payment: (order: Order) =>
    toAdmin({
      subject: "Pago recibido",
      title: `${order.name} ha pagado ${formatCents(order.paidCents)}`,
      text: "Ya puedes empezar la fabricación. La dirección de envío y los datos de la factura están en el pedido.",
      price: true,
    }),
  claim: (order: Order, text: string) =>
    toAdmin({
      subject: `Reclamación de ${order.name}`,
      title: `${order.name} ha abierto una reclamación`,
      text: `El pedido ${orderNumber(order.id)} está en disputa hasta que la resuelvas.`,
      quote: quote(order.name, text),
      button: "Abrir la reclamación",
    }),
  cancelled: (order: Order, reason: string) =>
    toAdmin({
      subject: `${order.name} ha cancelado`,
      title: `${order.name} ha cancelado el pedido`,
      text: "No había pagado, así que no hay que devolver nada.",
      quote: quote(order.name, reason),
    }),
};

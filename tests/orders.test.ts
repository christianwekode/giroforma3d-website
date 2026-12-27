import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Db } from "@/lib/db/connect";
import { openPostgres } from "@/lib/db/connect";
import { openLocal } from "@/lib/db/local";
import { renderOrderMail } from "@/lib/mail/order-mail";
import { enterAdmin, enterOrder, identify, isAdmin } from "@/lib/orders/access";
import { applyPayment, checkPayment, openCheckout, perform } from "@/lib/orders/actions";
import { createOrder } from "@/lib/orders/create";
import { PART_BYTES, openFile, receivePart, startAttachment } from "@/lib/orders/files";
import { clientMails, firstName } from "@/lib/orders/mails";
import type { Payments, Session } from "@/lib/orders/payments";
import { canClaim, claimDeadline } from "@/lib/orders/rules";
import { actionSchema, checkoutSchema, type Action, type CheckoutInput } from "@/lib/orders/schema";
import { findOrder, listOrders, type Order } from "@/lib/orders/store";
import type { Role } from "@/lib/orders/types";
import { viewOrder } from "@/lib/orders/view";
import type { QuoteRequest } from "@/lib/requests/schema";

const data: QuoteRequest = {
  name: "Marta Ruiz",
  email: "Marta@example.com",
  phone: "600 123 456",
  comments: "Es para el escritorio",
  options: { material: "PLA", color: "naranja", finish: "estandar", infill: 20, quantity: 2 },
  model: { size: [84, 78, 96], volume: 100_000, pieces: 1 },
  estimate: { grams: 42, supportGrams: 0, seconds: 10_200 },
};
const file = { filename: "soporte-movil.stl", content: Buffer.from("solid pieza") };

const address = { street: "Calle Mayor 12", extra: "3.º B", postalCode: "28013", city: "Madrid", province: "Madrid" as const, country: "España" as const };
const checkout: CheckoutInput = {
  delivery: { name: "Marta Ruiz", phone: "+34 600123456", ...address },
  billing: { kind: "company", name: "Estudio Ruiz, S. L.", nif: "b-58378431", address: { ...address, street: "Calle de Alcalá 200" } },
};

/** Stripe de mentira: guarda las páginas abiertas y las devoluciones. */
class FakePayments implements Payments {
  sessions = new Map<string, Session>();
  refunds = new Map<string, number>();
  failRefund = false;

  async open(order: Order) {
    const id = `cs_${this.sessions.size + 1}`;
    const cents = order.pieceCents! + order.shippingCents!;
    this.sessions.set(id, { id, status: "open", token: order.token, priceEvent: order.priceEvent!, cents, paymentIntent: "" });
    return { id, url: `https://stripe.example/${id}` };
  }
  async find(id: string) {
    return this.sessions.get(id);
  }
  async close(id: string) {
    const session = this.sessions.get(id);
    if (session?.status === "open") session.status = "expired";
    return session;
  }
  async refund(_intent: string, cents: number, key: string) {
    if (this.failRefund) throw new Error("sin saldo");
    this.refunds.set(key, cents);
  }
  pay(id: string): Session {
    return Object.assign(this.sessions.get(id)!, { status: "paid", paymentIntent: `pi_${id}` });
  }
  get refunded() {
    return [...this.refunds.values()].reduce((sum, cents) => sum + cents, 0);
  }
}

let db: Db;
let payments: FakePayments;
let token: string;

beforeAll(async () => {
  // Con DATABASE_URL_PRUEBAS se repiten contra un Postgres de verdad.
  const url = process.env.DATABASE_URL_PRUEBAS;
  db = url ? await openPostgres(url) : await openLocal("memory://");
});
beforeEach(async () => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.stubEnv("ADMIN_USUARIO", "admin@example.com");
  vi.stubEnv("ADMIN_PASSWORD", "una clave larga");
  await db.query("delete from attempts");
  payments = new FakePayments();
  token = (await createOrder(db, { data, file, approxCents: 1480 })).order.token;
});

const act = (role: Role, action: Action) => perform(db, payments, role, token, action);
const admin = (action: Action) => act("admin", action);
const client = (action: Action) => act("client", action);
const order = () => findOrder(db, token);
const view = async (role: Role = "client") => viewOrder(db, await order(), role);
const types = async () => (await view()).events.map((event) => event.type);

const price: Action = { action: "price", pieceCents: 1520, shippingCents: 590, text: "" };
const ship: Action = { action: "ship", url: "https://transportista.example/GF0042" };
const claim: Action = { action: "claim", text: "Ha llegado con una grieta", files: [] };

async function startPaying() {
  const { url } = await openCheckout(db, payments, token, checkoutSchema.parse(checkout), "http://localhost");
  return url!.split("/").pop()!;
}
async function pay() {
  await admin(price);
  return applyPayment(db, payments, payments.pay(await startPaying()));
}
async function upTo(status: "paid" | "production" | "shipped" | "finished") {
  await pay();
  if (status === "paid") return;
  await admin({ action: "produce" });
  if (status === "production") return;
  await admin(ship);
  if (status === "finished") await admin({ action: "finish" });
}

describe("recorrido de un pedido", () => {
  it("pasa por todos los estados y lo apunta en el historial", async () => {
    expect((await view()).status).toBe("review");
    await upTo("finished");
    const finished = await view();
    expect(finished.status).toBe("finished");
    expect(finished.paidCents).toBe(2110);
    expect(finished.claimUntil).toBe(claimDeadline((await order()).finishedAt!));
    expect(await types()).toEqual(["request", "message", "price", "payment", "production", "shipping", "finished"]);
    expect(finished.billing).toMatchObject({ nif: "B58378431", name: "Estudio Ruiz, S. L." });
    expect(finished.delivery?.phone).toBe("600 123 456");
  });

  it("avisa por correo a quien toca", async () => {
    const recipients = async (outcome: ReturnType<typeof act>) => (await outcome).mails.map((mail) => mail.to);
    expect(await recipients(admin(price))).toEqual(["client"]);
    expect(await recipients(client({ action: "message", text: "Hola", files: [] }))).toEqual(["admin"]);
    expect(await recipients(admin({ action: "message", text: "Hola", files: [] }))).toEqual(["client"]);
    expect(await recipients(client({ action: "cancel", text: "" }))).toEqual(["client", "admin"]);
  });

  it("no deja saltarse estados", async () => {
    for (const action of [{ action: "produce" }, ship, { action: "finish" }, { action: "void-price", text: "" }] as Action[])
      await expect(admin(action)).rejects.toMatchObject({ status: 409 });
    await admin(price);
    await expect(admin(price)).rejects.toMatchObject({ status: 409 });
  });

  it("el cliente no puede hacer lo del administrador", async () => {
    await expect(client(price)).rejects.toMatchObject({ status: 403 });
    await expect(client({ action: "seen" })).rejects.toMatchObject({ status: 403 });
    await expect(admin(claim)).rejects.toMatchObject({ status: 409 });
  });

  it("anular el precio vuelve a revisión, queda en el historial y permite poner otro", async () => {
    await admin(price);
    const session = await startPaying();
    await admin({ action: "void-price", text: "habíamos contado de más" });
    expect(payments.sessions.get(session)?.status).toBe("expired");
    expect(await view()).toMatchObject({ status: "review", price: null });
    await admin({ ...price, pieceCents: 1000 } as Action);
    expect(await view()).toMatchObject({ status: "payment", price: { totalCents: 1590 } });
    expect(await types()).toEqual(["request", "message", "price", "price-void", "price"]);
  });
});

describe("cancelar", () => {
  it("el cliente puede hasta que paga", async () => {
    await admin(price);
    await client({ action: "cancel", text: "" });
    expect(await view()).toMatchObject({ status: "cancelled", can: { write: false, cancel: false, claim: false } });
    await expect(client({ action: "message", text: "Hola", files: [] })).rejects.toMatchObject({ status: 409 });
  });

  it("después de pagar solo puede el administrador, y se devuelve todo", async () => {
    await upTo("production");
    await expect(client({ action: "cancel", text: "" })).rejects.toMatchObject({ status: 409 });
    await admin({ action: "cancel", text: "No se puede imprimir" });
    expect(payments.refunded).toBe(2110);
    expect(await view()).toMatchObject({ status: "cancelled", refundedCents: 2110 });
  });

  it("si Stripe no devuelve el dinero, el pedido no cambia", async () => {
    await upTo("paid");
    payments.failRefund = true;
    await expect(admin({ action: "cancel", text: "" })).rejects.toThrow("sin saldo");
    expect(await view()).toMatchObject({ status: "paid", refundedCents: 0 });
    expect(await types()).not.toContain("cancelled");
  });

  it("una vez enviado ya no se puede", async () => {
    await upTo("shipped");
    await expect(admin({ action: "cancel", text: "" })).rejects.toMatchObject({ status: 409 });
  });
});

describe("pagar", () => {
  it("cuenta el pago una sola vez aunque llegue repetido", async () => {
    await admin(price);
    const session = payments.pay(await startPaying());
    const [first, second] = await Promise.all([applyPayment(db, payments, session), checkPayment(db, payments, await order())]);
    expect(first.mails.length + second.mails.length).toBe(2);
    expect((await types()).filter((type) => type === "payment")).toHaveLength(1);
    expect(payments.refunded).toBe(0);
  });

  it("si el cliente paga mientras se anula el precio, manda el pago", async () => {
    await admin(price);
    payments.pay(await startPaying());
    const { notice } = await admin({ action: "void-price", text: "" });
    expect(notice).toBeTruthy();
    expect((await view()).status).toBe("paid");
  });

  it("devuelve entero un pago que llega con un precio anulado", async () => {
    await admin(price);
    const session = await startPaying();
    await admin({ action: "void-price", text: "" });
    await admin(price);
    await applyPayment(db, payments, payments.pay(session));
    await applyPayment(db, payments, payments.sessions.get(session)!);
    expect(payments.refunded).toBe(2110);
    expect((await types()).filter((type) => type === "payment-returned")).toHaveLength(1);
    expect(await view()).toMatchObject({ status: "payment", paidCents: 0 });
  });

  it("al abrir otra página de pago cierra la anterior", async () => {
    await admin(price);
    const first = await startPaying();
    await startPaying();
    expect(payments.sessions.get(first)?.status).toBe("expired");
  });

  it("no se puede abrir el pago sin precio", async () => {
    await expect(startPaying()).rejects.toMatchObject({ status: 409 });
  });
});

describe("reclamar", () => {
  it("se puede desde que está pagado hasta 14 días después de finalizar", async () => {
    await expect(client(claim)).rejects.toMatchObject({ status: 409 });
    const finishedAt = new Date("2026-12-31T12:30:00+01:00");
    expect(canClaim({ status: "finished", finishedAt }, new Date("2027-01-14T23:59:00+01:00"))).toBe(true);
    expect(canClaim({ status: "finished", finishedAt }, new Date("2027-01-15T00:01:00+01:00"))).toBe(false);
    expect(claimDeadline(finishedAt)).toBe("2027-01-14");
  });

  it("al resolver sin cambios vuelve a donde estaba", async () => {
    await upTo("finished");
    await client(claim);
    expect(await view("admin")).toMatchObject({ status: "dispute", unread: true });
    await admin({ action: "resolve", how: "continue", text: "Es la unión de las capas" });
    expect((await view()).status).toBe("finished");
  });

  it("repetir la pieza vuelve a fabricación sin cobrar", async () => {
    await upTo("finished");
    await client(claim);
    await admin({ action: "resolve", how: "repeat", text: "La repetimos" });
    expect(await view()).toMatchObject({ status: "production", repeating: true, trackingUrl: null, claimUntil: null });
    await admin(ship);
    await admin({ action: "finish" });
    expect(await view()).toMatchObject({ status: "finished", repeating: false, paidCents: 2110 });
  });

  it("devolver una parte deja el pedido como estaba y devolver todo lo cancela", async () => {
    await upTo("finished");
    await client(claim);
    await expect(admin({ action: "resolve", how: "refund", cents: 2111, text: "x" })).rejects.toThrow(/más de lo que/);
    await admin({ action: "resolve", how: "refund", cents: 1000, text: "Te devolvemos una" });
    expect(await view()).toMatchObject({ status: "finished", refundedCents: 1000, resolution: "refund" });
    await client(claim);
    await admin({ action: "resolve", how: "refund", cents: 1110, text: "Y la otra" });
    expect(await view()).toMatchObject({ status: "cancelled", refundedCents: 2110 });
    expect(payments.refunded).toBe(2110);
  });
});

describe("archivos", () => {
  const upload = async (role: Role, content: Uint8Array, name = "foto.png") => {
    const { id: orderId } = await order();
    const { id } = await startAttachment(db, orderId, role, { name, type: "image/png", size: content.byteLength });
    for (let part = 0; part * PART_BYTES < content.byteLength; part++)
      await receivePart(db, { orderId, author: role, id, part }, content.subarray(part * PART_BYTES, (part + 1) * PART_BYTES));
    return id;
  };

  it("se suben en trozos y se descargan iguales", async () => {
    const content = new Uint8Array(PART_BYTES + 1000).map((_, i) => i % 251);
    const id = await upload("client", content);
    await client({ action: "message", text: "", files: [id] });
    const [message] = (await view()).events.slice(-1);
    expect(message.files).toEqual([{ id, name: "foto.png", size: content.byteLength, image: true }]);
    const opened = await openFile(db, id);
    expect(Buffer.from(await new Response(opened!.content).arrayBuffer()).equals(Buffer.from(content))).toBe(true);
  });

  it("no acepta los que están a medias, los de otra persona ni los ya usados", async () => {
    const { id: orderId } = await order();
    const { id } = await startAttachment(db, orderId, "client", { name: "a.pdf", type: "", size: 10 });
    await expect(client({ action: "message", text: "", files: [id] })).rejects.toThrow(/no ha llegado bien/);
    await expect(receivePart(db, { orderId, author: "client", id, part: 0 }, new Uint8Array(9))).rejects.toThrow();
    const mine = await upload("client", new Uint8Array(5));
    await expect(admin({ action: "message", text: "", files: [mine] })).rejects.toThrow(/no ha llegado bien/);
    await client({ action: "message", text: "", files: [mine] });
    await expect(client({ action: "message", text: "", files: [mine] })).rejects.toThrow(/no ha llegado bien/);
    expect((await types()).filter((type) => type === "message")).toHaveLength(2);
  });

  it("como mucho 5 MB cada uno y 10 por mensaje", async () => {
    const { id } = await order();
    const big = { name: "a.zip", type: "", size: 5 * 1024 * 1024 + 1 };
    await expect(startAttachment(db, id, "client", big)).rejects.toThrow(/5 MB/);
    const files = Array.from({ length: 11 }, (_, i) => String(i));
    expect(actionSchema.safeParse({ action: "message", text: "Hola", files }).success).toBe(false);
  });
});

describe("acceso", () => {
  const request = (key: string) => new Request("http://localhost", { headers: { authorization: `Bearer ${key}` } });

  it("el cliente entra con el enlace y su correo", async () => {
    const key = await enterOrder(db, token, " marta@EXAMPLE.com ", "1.1.1.1");
    expect(await identify(db, request(key), token)).toMatchObject({ role: "client" });
    const other = (await createOrder(db, { data, file, approxCents: null })).order.token;
    await expect(identify(db, request(key), other)).rejects.toMatchObject({ status: 401 });
  });

  it("da el mismo error si falla el enlace o el correo, y bloquea tras cinco intentos", async () => {
    const message = (link: string, email: string) =>
      enterOrder(db, link, email, "2.2.2.2").then(() => "dentro", (error: Error) => error.message);
    expect(await message(token, "otra@example.com")).toBe(await message("no-existe", data.email));
    await message(token, "a@example.com");
    await message(token, "b@example.com");
    expect(await message(token, "c@example.com")).toMatch(/demasiadas veces/);
    expect(await message(token, data.email)).toMatch(/demasiadas veces/);
    await db.query("update attempts set since = now() - interval '16 minutes'");
    expect(await message(token, data.email)).toBe("dentro");
  });

  it("el administrador entra con sus credenciales y su sesión no se puede inventar", async () => {
    await expect(enterAdmin(db, "admin@example.com", "otra", "3.3.3.3")).rejects.toMatchObject({ status: 401 });
    const key = await enterAdmin(db, "Admin@example.com", "una clave larga", "3.3.3.3");
    expect(isAdmin(key)).toBe(true);
    expect(await identify(db, request(key), token)).toMatchObject({ role: "admin" });
    expect(isAdmin(key.replace(/^\d/, "9"))).toBe(false);
    vi.stubEnv("ADMIN_PASSWORD", "cambiada");
    expect(isAdmin(key)).toBe(false);
    vi.stubEnv("ADMIN_PASSWORD", "");
    expect(isAdmin(key)).toBe(false);
  });

  it("lo que recibe el navegador no lleva claves", async () => {
    const text = JSON.stringify(await view());
    expect(text).not.toContain((await order()).accessKey);
  });
});

describe("listado", () => {
  it("trae lo último primero y avisa de los mensajes sin leer", async () => {
    await client({ action: "message", text: "¿Cómo va?", files: [] });
    const [first] = await listOrders(db);
    expect(first).toMatchObject({ token, unread: true, file: "soporte-movil.stl" });
    await admin({ action: "seen" });
    expect((await listOrders(db))[0].unread).toBe(false);
  });
});

describe("datos de envío y factura", () => {
  const problems = (change: (data: CheckoutInput) => void) => {
    const input = structuredClone(checkout);
    change(input);
    return checkoutSchema.safeParse(input).error?.issues.map((issue) => issue.message) ?? [];
  };

  it("explica qué campo está mal", () => {
    expect(problems(() => {})).toEqual([]);
    expect(problems(({ delivery }) => (delivery.phone = "600 123"))).toEqual(["Escribe un teléfono de 9 cifras"]);
    expect(problems(({ delivery }) => (delivery.postalCode = "280"))).toEqual(["El código postal tiene 5 cifras"]);
    expect(problems(({ billing }) => (billing.nif = "B0000"))).toEqual(["Revisa el NIF, faltan cifras"]);
    expect(problems(({ billing }) => (billing.nif = "B58378432"))).toEqual(["Revisa el NIF, no es correcto"]);
    expect(problems(({ billing }) => (billing.nif = ""))).toEqual(["Escribe el NIF de la empresa"]);
  });

  it("acepta DNI y NIE, y en particulares el NIF es opcional", () => {
    for (const nif of ["12345678Z", "x1234567l", ""])
      expect(problems((data) => (data.billing = { kind: "person", nif, address: null }))).toEqual([]);
  });

  it("el seguimiento tiene que ser un enlace", () => {
    for (const url of ["javascript:alert(1)", "transportista.com/1", "https://sin-punto"])
      expect(actionSchema.safeParse({ action: "ship", url }).success).toBe(false);
    expect(actionSchema.safeParse(ship).success).toBe(true);
  });
});

describe("correos", () => {
  const extras = { origin: "https://giroforma.example", file: file.filename };

  it("llevan el enlace, el precio y los textos sin HTML ajeno", async () => {
    const { order: priced } = await admin(price);
    const mail = renderOrderMail(priced, clientMails.price(priced, "<b>Incluye</b> el envío"), extras);
    expect(mail.to?.address).toBe(data.email);
    expect(mail.subject).toMatch(/^Tu precio final, pedido \d{4,}$/);
    expect(mail.text).toContain(`https://giroforma.example/pedidos/${token}`);
    expect(mail.text).toContain("21,10");
    expect(mail.html).not.toContain("<b>Incluye");
  });

  it("saluda solo con algo que parezca un nombre", () => {
    expect(firstName("Marta Ruiz")).toBe("Marta");
    expect(firstName("www.premio.com entra")).toBeUndefined();
  });
});

import { createHash, createHmac, scryptSync, timingSafeEqual } from "node:crypto";
import type { Queries } from "../db/connect";
import { RequestError } from "../requests/receive";
import { findOrder, type Order } from "./store";
import type { Role } from "./types";

/**
 * Acceso provisional, hasta que lo lleve Supabase. El navegador guarda en localStorage la clave que
 * recibe al entrar y la manda en cada petición: la del pedido si es el cliente o una sesión firmada
 * si es el administrador.
 */

const MAX_FAILURES = 5;
const BLOCK_MINUTES = 15;
const SESSION_DAYS = 30;

export const WRONG_ACCESS =
  "No encontramos ningún pedido con este enlace y este correo. Revisa que sea el mismo con el que lo pediste.";
export const WRONG_ADMIN = "El correo o la contraseña no son correctos.";
const BLOCKED = `Has probado demasiadas veces. Vuelve a intentarlo dentro de ${BLOCK_MINUTES} minutos.`;

export function clientIp(request: { headers: Pick<Headers, "get"> }): string {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0].trim();
  return forwarded || request.headers.get("x-real-ip") || "local";
}

/** Suma un intento y devuelve cuántos van en los últimos minutos. Al llegar al límite deja de contar tiempo. */
async function countAttempt(db: Queries, key: string, limit: number, minutes: number): Promise<number> {
  const [{ count }] = await db.query<{ count: number }>(
    `insert into attempts as a (key, count, since) values ($1, 1, now())
     on conflict (key) do update set
       count = case when a.since < now() - make_interval(mins => $3) then 1 else a.count + 1 end,
       since = case when a.count >= $2 and a.since >= now() - make_interval(mins => $3) then a.since else now() end
     returning count`,
    [key, limit, minutes],
  );
  return count;
}

/** Corta a quien repite la misma petición más veces de la cuenta. */
export async function limitRequests(db: Queries, key: string, limit: number, minutes: number, message: string) {
  if ((await countAttempt(db, key, limit, minutes)) > limit) throw new RequestError(message, 429);
}

/** Comprueba unos datos de acceso y bloquea tras varios fallos seguidos desde el mismo sitio. */
async function guard<T>(db: Queries, key: string, message: string, check: () => Promise<T | undefined>): Promise<T> {
  const count = await countAttempt(db, key, MAX_FAILURES, BLOCK_MINUTES);
  if (count > MAX_FAILURES) throw new RequestError(BLOCKED, 429);
  const result = await check();
  if (result === undefined)
    throw count === MAX_FAILURES ? new RequestError(BLOCKED, 429) : new RequestError(message, 401);
  await db.query("delete from attempts where key = $1", [key]);
  return result;
}

/** Entra en un pedido con su enlace y su correo. Devuelve la clave que guarda el navegador. */
export const enterOrder = (db: Queries, token: string, email: string, ip: string) =>
  guard(db, `order:${ip}`, WRONG_ACCESS, async () => {
    const [order] = await db.query<Order>("select access_key, email from orders where token = $1", [token]);
    const matches = order && order.email.toLowerCase() === email.trim().toLowerCase();
    return matches ? order.accessKey : undefined;
  });

interface Credentials {
  user: string;
  password: string;
}

function adminCredentials(): Credentials {
  const { ADMIN_USUARIO, ADMIN_PASSWORD } = process.env;
  if (!ADMIN_USUARIO || !ADMIN_PASSWORD) {
    console.error("Falta configurar el acceso del administrador: define ADMIN_USUARIO y ADMIN_PASSWORD.");
    throw new RequestError("La administración todavía no está configurada.", 503);
  }
  return { user: ADMIN_USUARIO.trim().toLowerCase(), password: ADMIN_PASSWORD };
}

export const enterAdmin = (db: Queries, user: string, password: string, ip: string) => {
  const expected = adminCredentials();
  return guard(db, `admin:${ip}`, WRONG_ADMIN, async () => {
    const matches = [same(user.trim().toLowerCase(), expected.user), same(password, expected.password)];
    return matches.every(Boolean) ? signSession(Date.now() + SESSION_DAYS * 86_400_000) : undefined;
  });
};

export function isAdmin(key: string): boolean {
  const [expiry] = key.split(".");
  if (!/^\d+$/.test(expiry) || Number(expiry) < Date.now()) return false;
  const { ADMIN_USUARIO, ADMIN_PASSWORD } = process.env;
  return Boolean(ADMIN_USUARIO && ADMIN_PASSWORD) && same(key, signSession(Number(expiry)));
}

/** La firma sale de las propias credenciales: al cambiar la contraseña se cierran las sesiones abiertas. */
function signSession(expiry: number): string {
  const { user, password } = adminCredentials();
  return `${expiry}.${createHmac("sha256", signingKey(user, password)).update(String(expiry)).digest("base64url")}`;
}

let lastKey: { source: string; key: Buffer } | undefined;

/** Se calcula despacio a propósito, para que de una sesión robada no se pueda sacar la contraseña. */
function signingKey(user: string, password: string): Buffer {
  const source = `${user}\n${password}`;
  if (lastKey?.source !== source) lastKey = { source, key: scryptSync(password, `giroforma3d:${user}`, 32) };
  return lastKey.key;
}

const digest = (text: string) => createHash("sha256").update(text).digest();
const same = (a: string, b: string) => timingSafeEqual(digest(a), digest(b));

export const CLOSED = "Vuelve a entrar para seguir.";

const bearer = (request: Request) => request.headers.get("authorization")?.replace(/^Bearer /, "") ?? "";

export function requireAdmin(request: Request) {
  if (!isAdmin(bearer(request))) throw new RequestError(CLOSED, 401);
}

/** Quién hace la petición. Si el pedido no existe, responde igual que si la clave no vale. */
export async function identify(db: Queries, request: Request, token: string): Promise<{ order: Order; role: Role }> {
  const key = bearer(request);
  const admin = isAdmin(key);
  const order = await findOrder(db, token).catch((error) => {
    if (admin || !(error instanceof RequestError)) throw error;
    throw new RequestError(CLOSED, 401);
  });
  if (!admin && !same(key, order.accessKey)) throw new RequestError(CLOSED, 401);
  return { order, role: admin ? "admin" : "client" };
}

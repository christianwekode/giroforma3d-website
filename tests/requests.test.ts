import { gzipSync } from "node:zlib";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MAX_FILE_BYTES } from "@/lib/files";
import { quoteMail } from "@/lib/mail/templates";
import { buildConfig, toPricing } from "@/lib/pricing/config";
import { calculateQuote } from "@/lib/pricing/quote";
import { RequestError, receiveRequest } from "@/lib/requests/receive";
import { quoteRequestSchema, type QuoteRequest } from "@/lib/requests/schema";

const data: QuoteRequest = {
  name: "Ana <b>López</b>",
  email: "ana@example.com",
  phone: "",
  comments: "Para un acuario",
  options: { material: "PETG", color: "verde", finish: "rapido", infill: 35, quantity: 3 } as QuoteRequest["options"],
  model: { size: [80, 80, 80], volume: 268_000, pieces: 1 },
  estimate: { grams: 126, supportGrams: 0, seconds: 10_380 },
};

function request(fields: Record<string, string>, file?: { content: Uint8Array; name: string }) {
  const body = new FormData();
  for (const [name, value] of Object.entries(fields)) body.set(name, value);
  if (file) body.set("archivo", new File([new Uint8Array(file.content)], file.name));
  return new Request("http://localhost/api", { method: "POST", body });
}

beforeEach(() => void vi.spyOn(console, "warn").mockImplementation(() => {}));

describe("recibir una solicitud", () => {
  const datos = JSON.stringify(data);

  it("devuelve los datos y el archivo descomprimido", async () => {
    const content = Buffer.from("solid pieza");
    const received = await receiveRequest(
      request({ datos, comprimido: "gzip" }, { content: gzipSync(content), name: "../pieza.stl" }),
      quoteRequestSchema,
    );
    expect(received?.data.options.quantity).toBe(3);
    expect(received?.file?.content.equals(content)).toBe(true);
    expect(received?.file?.filename).not.toContain("/");
  });

  it("no admite más de 5 MB aunque llegue comprimido", async () => {
    const content = gzipSync(Buffer.alloc(MAX_FILE_BYTES + 1));
    await expect(
      receiveRequest(request({ datos, comprimido: "gzip" }, { content, name: "pieza.stl" }), quoteRequestSchema),
    ).rejects.toThrow(RequestError);
  });

  it("rechaza datos incompletos y otros formatos", async () => {
    await expect(receiveRequest(request({ datos: "{}" }), quoteRequestSchema)).rejects.toThrow(RequestError);
    const photo = { content: Buffer.from("x"), name: "foto.png" };
    await expect(receiveRequest(request({ datos }, photo), quoteRequestSchema)).rejects.toThrow(/STL/);
  });

  it("descarta lo que rellena un robot", async () => {
    expect(await receiveRequest(request({ datos, web: "spam" }), quoteRequestSchema)).toBeNull();
  });
});

describe("correo de la solicitud", () => {
  const config = buildConfig({});
  const file = { filename: "pieza.stl", content: Buffer.from("solid pieza") };

  it("lleva los datos, el precio y el archivo", () => {
    const quote = calculateQuote(data.estimate!, data.options, toPricing(config));
    const mail = quoteMail(data, file, quote, config);
    expect(mail.replyTo.address).toBe("ana@example.com");
    expect(mail.attachments).toEqual([file]);
    for (const text of ["PETG", "3 piezas", "35 %", "126", "2 h 53 min", "Para un acuario"]) expect(mail.text).toContain(text);
    expect(mail.html).not.toContain("<b>López");
  });

  it("avisa cuando no hay precio", () => {
    expect(quoteMail({ ...data, estimate: null }, file, null, config).subject).toContain("precio a consultar");
  });
});

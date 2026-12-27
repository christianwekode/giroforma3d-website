import { gzipSync } from "node:zlib";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MAX_FILE_BYTES } from "@/lib/files";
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

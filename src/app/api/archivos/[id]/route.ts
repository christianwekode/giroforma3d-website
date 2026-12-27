import { getDb } from "@/lib/db/connect";
import { isImage, openFile } from "@/lib/orders/files";

export const maxDuration = 30;

/** Descarga un archivo. Las imágenes se enseñan en el navegador y el resto se guarda en el ordenador. */
export async function GET(_request: Request, { params }: RouteContext<"/api/archivos/[id]">) {
  const file = await openFile(await getDb(), (await params).id);
  if (!file) return new Response("Este archivo no existe.", { status: 404 });
  const image = isImage(file.type);
  return new Response(file.content, {
    headers: {
      "Content-Type": image ? file.type : "application/octet-stream",
      "Content-Length": String(file.size),
      "Content-Disposition": `${image ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(file.name)}`,
      "Cache-Control": "private, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
      "X-Robots-Tag": "noindex",
    },
  });
}

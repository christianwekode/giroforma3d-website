import type { Metadata } from "next";
import { Article } from "@/components/site/article";
import { SITE } from "@/lib/site";

export const metadata: Metadata = { title: "Aviso legal", robots: { index: false } };

// Texto provisional: faltan los datos del titular y la revisión de un profesional.
export default function LegalNoticePage() {
  return (
    <Article title="Aviso legal">
      <h2 className="type-h3">Titular de la web</h2>
      <p>Nombre o razón social: pendiente de completar.</p>
      <p>NIF: pendiente de completar.</p>
      <p>Domicilio: pendiente de completar.</p>
      <p>
        Correo: <a href={`mailto:${SITE.email}`}>{SITE.email}</a>
      </p>
      <h2 className="type-h3">Precios de la calculadora</h2>
      <p>
        El precio que muestra la calculadora es una estimación. El precio final se confirma por correo después de revisar
        el archivo, y no imprimimos nada hasta que lo aceptas.
      </p>
      <h2 className="type-h3">Archivos que nos envías</h2>
      <p>
        Al enviarnos un modelo confirmas que puedes usarlo y encargar su impresión. Solo lo usamos para calcular el precio
        y fabricar la pieza.
      </p>
    </Article>
  );
}

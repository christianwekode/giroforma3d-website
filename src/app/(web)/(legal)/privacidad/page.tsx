import type { Metadata } from "next";
import { connection } from "next/server";
import { Article } from "@/components/site/article";
import { loadConfig } from "@/lib/pricing/load";
import { SITE } from "@/lib/site";

export const metadata: Metadata = { title: "Privacidad", robots: { index: false } };

// Texto provisional: faltan los datos del titular y la revisión de un profesional.
export default async function PrivacyPage() {
  // Depende de quién lamine, y eso se puede cambiar sin volver a desplegar.
  await connection();
  const { laminado } = await loadConfig();
  return (
    <Article title="Privacidad">
      <h2 className="type-h3">Quién trata tus datos</h2>
      <p>Responsable: pendiente de completar.</p>
      <h2 className="type-h3">Qué datos recogemos</h2>
      <p>
        Los que escribes en los formularios (nombre, correo, teléfono si lo dejas, y tu mensaje) y el archivo 3D que
        adjuntas.{" "}
        {laminado === "servidor"
          ? "Al calcular el precio, el archivo se envía a nuestro servidor, que lo borra al terminar y guarda solo el resultado. El archivo se queda con nosotros únicamente si mandas la solicitud."
          : "Mientras calculas el precio, el archivo no sale de tu navegador: solo se envía si mandas la solicitud."}
      </p>
      <p>
        Si haces un pedido, guardamos también los mensajes y archivos que nos mandas en él, la dirección de envío y los
        datos de la factura, incluido el NIF. El número de tu tarjeta lo recibe Stripe y nosotros no lo vemos.
      </p>
      <h2 className="type-h3">Para qué los usamos</h2>
      <p>Para responderte, preparar tu presupuesto y, si lo pagas, fabricar la pieza, enviártela y hacer la factura.</p>
      <h2 className="type-h3">Con quién los compartimos</h2>
      <p>
        Solo con los proveedores que alojan la web y sus datos, los que entregan el correo, Stripe para el pago y la
        empresa de transporte que lleva el paquete.
      </p>
      <h2 className="type-h3">Tus derechos</h2>
      <p>
        Puedes pedir que te enseñemos, corrijamos o borremos tus datos escribiendo a{" "}
        <a href={`mailto:${SITE.email}`}>{SITE.email}</a>. También puedes reclamar ante la Agencia Española de Protección
        de Datos.
      </p>
    </Article>
  );
}

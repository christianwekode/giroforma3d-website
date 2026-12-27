import type { Metadata } from "next";
import { Article } from "@/components/site/article";

export const metadata: Metadata = { title: "Cookies", robots: { index: false } };

export default function CookiesPage() {
  return (
    <Article title="Cookies">
      <p>Esta web no usa cookies propias ni de terceros, ni herramientas de seguimiento.</p>
      <p>
        Cuando entras en un pedido, tu navegador guarda una clave para que no tengas que escribir el correo cada vez.
        Solo sirve para eso y se borra al borrar los datos de esta web en tu navegador.
      </p>
      <p>El pago se hace en la página de Stripe, que tiene sus propias cookies.</p>
    </Article>
  );
}

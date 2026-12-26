/** Datos públicos de la web. Cámbialos aquí y se actualizan en todas las páginas. */
export const SITE = {
  name: "Giroforma3D",
  description: "Impresión 3D a partir de tu archivo. Rápida, con buen acabado y a mejor precio.",
  email: "hola@ejemplo.com",
  phone: "600 000 000",
  instagram: "https://www.instagram.com/",
};

export const phoneHref = `tel:+34${SITE.phone.replace(/\D/g, "")}`;

export const QUOTE_PATH = "/presupuesto";

export const NAV_LINKS = [
  { href: "/#impresiones", label: "Impresiones" },
  { href: "/#como-funciona", label: "Cómo funciona" },
  { href: "/#preguntas", label: "Preguntas" },
  { href: "/#contacto", label: "Contacto" },
];

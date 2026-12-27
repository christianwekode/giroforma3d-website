/** Prepara un texto escrito por otra persona para meterlo en el HTML de un correo. */
export const escape = (text: string) =>
  text.replace(/[&<>"']/g, (character) => `&#${character.charCodeAt(0)};`).replace(/\r?\n/g, "<br>");

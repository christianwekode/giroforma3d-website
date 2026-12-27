const DNI_LETTERS = "TRWAGMYFPDXBNJZSQVHLCKE";
const COMPANY_LETTERS = "JABCDEFGHI";

/** Comprueba un NIF español (DNI, NIE o empresa), sin espacios y en mayúsculas. Devuelve lo que falla. */
export function nifProblem(nif: string): string | undefined {
  if (nif.length < 9) return "Revisa el NIF, faltan cifras";
  if (!isValid(nif)) return "Revisa el NIF, no es correcto";
}

function isValid(nif: string): boolean {
  const person = /^([XYZ]?)(\d{7,8})([A-Z])$/.exec(nif);
  if (person && nif.length === 9) {
    const [, prefix, digits, letter] = person;
    const number = Number((prefix && String("XYZ".indexOf(prefix))) + digits);
    return DNI_LETTERS[number % 23] === letter;
  }
  const company = /^([A-HJ-NP-SUVW])(\d{7})([0-9A-J])$/.exec(nif);
  if (!company) return false;
  const [, , digits, control] = company;
  const sum = [...digits].reduce((total, digit, i) => {
    const value = Number(digit) * (i % 2 ? 1 : 2);
    return total + Math.floor(value / 10) + (value % 10);
  }, 0);
  const expected = (10 - (sum % 10)) % 10;
  return control === String(expected) || control === COMPANY_LETTERS[expected];
}

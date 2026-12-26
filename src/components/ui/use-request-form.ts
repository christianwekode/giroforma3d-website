import { useState, type FormEvent } from "react";
import { checkPerson, sendRequest } from "@/lib/requests/send";

type Fields = Record<string, string>;

interface Submission {
  data: unknown;
  file?: File;
}

interface RequestForm {
  url: string;
  /** Mensajes de los campos propios de este formulario que estén mal. */
  check?: (fields: Fields) => Fields;
  /** Datos que se envían, a partir de lo escrito. */
  build: (fields: Fields) => Submission | Promise<Submission>;
  onSent: () => void;
}

/** Valida, envía y guarda el estado de un formulario. */
export function useRequestForm({ url, check, build, onSent }: RequestForm) {
  const [pending, setPending] = useState(false);
  const [errors, setErrors] = useState<Fields>({});
  const [failure, setFailure] = useState<string>();

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pending) return;
    const form = event.currentTarget;
    const fields = Object.fromEntries(
      [...new FormData(form)].filter((entry): entry is [string, string] => typeof entry[1] === "string"),
    );
    const found: Fields = { ...checkPerson(fields.name, fields.email), ...check?.(fields) };
    setErrors(found);
    setFailure(undefined);
    const [firstError] = Object.keys(found);
    if (firstError) {
      form.querySelector<HTMLElement>(`[name="${firstError}"]`)?.focus();
      return;
    }
    setPending(true);
    const { data, file } = await build(fields);
    const problem = await sendRequest(url, data, fields.web ?? "", file);
    setPending(false);
    if (problem) return setFailure(problem);
    form.reset();
    onSent();
  };

  /** Quita el aviso de un campo en cuanto se corrige. */
  const onInput = (event: FormEvent<HTMLFormElement>) => {
    const { name } = event.target as HTMLInputElement;
    if (errors[name]) setErrors(Object.fromEntries(Object.entries(errors).filter(([field]) => field !== name)));
  };

  return { pending, errors, failure, onSubmit, onInput };
}

"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type ChangeEvent, type FormEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { FormError, SelectField, TextField } from "@/components/ui/field";
import { CheckIcon, LockIcon } from "@/components/ui/icons";
import { OptionCard } from "@/components/ui/option-card";
import { describeOptions, describeQuantity } from "@/lib/options";
import { ApiError, type LiveOrder } from "@/lib/orders/browser";
import { PROVINCES } from "@/lib/orders/provinces";
import { checkoutSchema, type Address } from "@/lib/orders/schema";
import type { OrderView } from "@/lib/orders/types";
import { BackLink } from "./back-link";
import { ClientGate } from "./client-order";
import { LoadError } from "./order-screen";
import { PriceLines } from "./prices";

/** Datos de envío y de factura, antes de abrir la página de pago. */
export function Checkout({ token }: { token: string }) {
  return <ClientGate token={token}>{(live) => <CheckoutPage token={token} live={live} />}</ClientGate>;
}

function CheckoutPage({ token, live }: { token: string; live: LiveOrder }) {
  const router = useRouter();
  const { order, failure, reload } = live;
  const page = `/pedidos/${token}`;
  const [leaving, setLeaving] = useState(false);
  const payable = order?.status === "payment";

  useEffect(() => {
    // Si ya está pagado o el precio se ha anulado, aquí no hay nada que hacer.
    if (order && !payable && !leaving) router.replace(page);
  }, [leaving, order, page, payable, router]);

  if (!order) return failure ? <LoadError text={failure} onRetry={reload} /> : null;
  if (!payable) return null;
  return (
    <div className="flex flex-col gap-6 tablet:gap-8 desktop:gap-10">
      <div className="flex flex-col gap-2">
        <BackLink href={page}>Volver al pedido</BackLink>
        <h1 className="type-h1">Envío y factura</h1>
        <p className="type-body text-muted">Necesitamos estos datos antes de abrir el pago.</p>
      </div>
      <div className="grid items-start gap-6 desktop:grid-cols-[minmax(0,1fr)_432px] desktop:gap-8">
        <aside aria-label="Tu pedido" className="flex flex-col gap-6 rounded-40 border border-line p-8 desktop:order-last">
          <div className="flex flex-col gap-1">
            <h2 className="type-h5">Tu pedido {order.number}</h2>
            <p className="type-body break-words text-muted">
              {order.file.name}, {describeQuantity(order.options.quantity, order.model.pieces)}
            </p>
            <p className="type-body text-muted">{describeOptions(order.options)}</p>
          </div>
          <div className="border-t border-line pt-6">
            <PriceLines {...order.price!} />
          </div>
        </aside>
        <CheckoutForm
          order={order}
          request={live.request}
          onOpened={(url) => {
            setLeaving(true);
            if (url) location.assign(url);
            else router.replace(page);
          }}
        />
      </div>
    </div>
  );
}

type Values = Record<string, string>;
type Kind = "person" | "company";

interface CheckoutFormProps {
  order: OrderView;
  request: LiveOrder["request"];
  /** Sin dirección, el pedido ya estaba pagado. */
  onOpened: (url?: string) => void;
}

const addressValues = (prefix: string, address?: Address | null): Values => ({
  [`${prefix}.street`]: address?.street ?? "",
  [`${prefix}.extra`]: address?.extra ?? "",
  [`${prefix}.postalCode`]: address?.postalCode ?? "",
  [`${prefix}.city`]: address?.city ?? "",
  [`${prefix}.province`]: address?.province ?? "",
});

function CheckoutForm({ order, request, onOpened }: CheckoutFormProps) {
  const { delivery, billing } = order;
  const [values, setValues] = useState<Values>({
    "delivery.name": delivery?.name ?? order.name,
    "delivery.phone": delivery?.phone ?? order.phone,
    ...addressValues("delivery", delivery),
    "billing.name": billing?.kind === "company" ? billing.name : "",
    "billing.nif": billing?.nif ?? "",
    ...addressValues("billing.address", billing?.address),
  });
  const [kind, setKind] = useState<Kind>(billing?.kind ?? "person");
  const [sameAddress, setSameAddress] = useState(!billing?.address);
  const [errors, setErrors] = useState<Values>({});
  const [failure, setFailure] = useState<string>();
  const [pending, setPending] = useState(false);

  useEffect(() => {
    // Al volver atrás desde Stripe, el navegador recupera la página tal como estaba.
    const restore = (event: PageTransitionEvent) => event.persisted && setPending(false);
    window.addEventListener("pageshow", restore);
    return () => window.removeEventListener("pageshow", restore);
  }, []);

  const count = Object.keys(errors).length;
  const summary =
    count > 1 ? `Revisa los ${count} campos marcados en rojo para poder pagar.`
    : count ? "Revisa el campo marcado en rojo para poder pagar."
    : failure;

  const field = (name: string) => ({
    name,
    value: values[name],
    error: errors[name],
    onChange: ({ target }: ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
      setValues((previous) => ({ ...previous, [name]: target.value }));
      setErrors((previous) => Object.fromEntries(Object.entries(previous).filter(([key]) => key !== name)));
    },
  });

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pending) return;
    const form = event.currentTarget;
    const address = (prefix: string) => ({
      street: values[`${prefix}.street`],
      extra: values[`${prefix}.extra`],
      postalCode: values[`${prefix}.postalCode`],
      city: values[`${prefix}.city`],
      province: values[`${prefix}.province`],
      country: "España",
    });
    const input = {
      delivery: { name: values["delivery.name"], phone: values["delivery.phone"], ...address("delivery") },
      billing: {
        kind,
        ...(kind === "company" && { name: values["billing.name"] }),
        nif: values["billing.nif"],
        address: sameAddress ? null : address("billing.address"),
      },
    };
    setFailure(undefined);
    const parsed = checkoutSchema.safeParse(input);
    const found: Values = {};
    for (const { path, message } of parsed.error?.issues ?? []) found[path.join(".")] ??= message;
    setErrors(found);
    if (!parsed.success) {
      const first = [...form.elements].find((element) => (element as HTMLInputElement).name in found);
      (first as HTMLElement | undefined)?.focus();
      return;
    }
    setPending(true);
    const answer = await request<{ url?: string }>("/pago", { method: "POST", json: input });
    if (!(answer instanceof ApiError)) return onOpened(answer.url);
    setFailure(answer.message);
    setPending(false);
  };

  return (
    <form noValidate onSubmit={submit} className="flex min-w-0 flex-col gap-6">
      <Card title="Envío">
        <Fields>
          <TextField label="Nombre y apellidos" autoComplete="shipping name" maxLength={120} {...field("delivery.name")} />
          <TextField label="Teléfono" type="tel" autoComplete="shipping tel-national" maxLength={30} {...field("delivery.phone")} />
          <AddressFields prefix="delivery" autoComplete="shipping" field={field} />
        </Fields>
      </Card>

      <Card title="Factura">
        <fieldset className="flex flex-col gap-2">
          <legend className="type-label mb-2">¿A nombre de quién va la factura?</legend>
          <div className="grid gap-4 tablet:grid-cols-2">
            <OptionCard name="kind" checked={kind === "person"} onSelect={() => setKind("person")}>
              <span className="type-label">Particular</span>
              <span className="type-note text-muted">Con tu nombre</span>
            </OptionCard>
            <OptionCard name="kind" checked={kind === "company"} onSelect={() => setKind("company")}>
              <span className="type-label">Empresa o autónomo</span>
              <span className="type-note text-muted">Con razón social y NIF</span>
            </OptionCard>
          </div>
        </fieldset>
        <Fields>
          {kind === "company" && (
            <TextField
              label="Razón social"
              placeholder="Nombre de la empresa"
              autoComplete="billing organization"
              maxLength={200}
              {...field("billing.name")}
            />
          )}
          <TextField
            label={kind === "company" ? "NIF de la empresa" : "NIF (opcional)"}
            placeholder={kind === "company" ? "B12345678" : "12345678Z"}
            autoCapitalize="characters"
            maxLength={16}
            {...field("billing.nif")}
          />
        </Fields>
        <label className="type-body flex cursor-pointer items-start gap-3">
          <input
            type="checkbox"
            checked={sameAddress}
            onChange={(event) => setSameAddress(event.target.checked)}
            className="peer sr-only"
          />
          <span className="flex size-6 shrink-0 items-center justify-center rounded-8 border border-field bg-white text-transparent transition-colors peer-checked:border-accent peer-checked:bg-accent peer-checked:text-white peer-focus-visible:outline-2 peer-focus-visible:outline-offset-3 peer-focus-visible:outline-accent">
            <CheckIcon width={16} height={16} />
          </span>
          La dirección de la factura es la misma que la de envío
        </label>
        {!sameAddress && (
          <Fields>
            <AddressFields prefix="billing.address" autoComplete="billing" field={field} />
          </Fields>
        )}
      </Card>

      <FormError>{summary}</FormError>
      <div className="flex flex-col gap-3">
        <Button type="submit" size="sm" disabled={pending} className="w-full">
          {pending ? "Abriendo Stripe…" : "Continuar al pago"}
        </Button>
        <p className="type-note flex items-start gap-2 text-muted">
          <LockIcon width={20} height={20} className="shrink-0" />
          Pagas en Stripe, una página segura. Nosotros no vemos los datos de tu tarjeta.
        </p>
      </div>
    </form>
  );
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-6 rounded-40 bg-surface-strong p-8">
      <h2 className="type-h3">{title}</h2>
      {children}
    </section>
  );
}

const Fields = ({ children }: { children: ReactNode }) => (
  <div className="grid items-start gap-x-4 gap-y-5 tablet:grid-cols-2">{children}</div>
);

interface AddressFieldsProps {
  prefix: string;
  autoComplete: "shipping" | "billing";
  field: (name: string) => {
    name: string;
    value: string;
    error?: string;
    onChange: (event: ChangeEvent<HTMLInputElement | HTMLSelectElement>) => void;
  };
}

function AddressFields({ prefix, autoComplete, field }: AddressFieldsProps) {
  return (
    <>
      <TextField label="Dirección" autoComplete={`${autoComplete} address-line1`} maxLength={200} {...field(`${prefix}.street`)} />
      <TextField
        label="Piso, puerta (opcional)"
        autoComplete={`${autoComplete} address-line2`}
        maxLength={120}
        {...field(`${prefix}.extra`)}
      />
      <TextField
        label="Código postal"
        inputMode="numeric"
        autoComplete={`${autoComplete} postal-code`}
        maxLength={5}
        {...field(`${prefix}.postalCode`)}
      />
      <TextField label="Ciudad" autoComplete={`${autoComplete} address-level2`} maxLength={120} {...field(`${prefix}.city`)} />
      <SelectField label="Provincia" autoComplete={`${autoComplete} address-level1`} {...field(`${prefix}.province`)}>
        <option value="" disabled>
          Elige una
        </option>
        {PROVINCES.map((province) => (
          <option key={province}>{province}</option>
        ))}
      </SelectField>
      <SelectField label="País" autoComplete={`${autoComplete} country-name`} defaultValue="España">
        <option>España</option>
      </SelectField>
    </>
  );
}

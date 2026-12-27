import { ClientOrder } from "@/components/orders/client-order";
import { loadPricing } from "@/lib/pricing/load";

export default async function OrderPage({ params, searchParams }: PageProps<"/pedidos/[token]">) {
  const { token } = await params;
  const { pago } = await searchParams;
  const { buildVolume } = await loadPricing();
  return <ClientOrder token={token} buildVolume={buildVolume} payment={typeof pago === "string" ? pago : undefined} />;
}

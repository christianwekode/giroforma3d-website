import { AdminOrder } from "@/components/admin/admin-order";
import { loadPricing } from "@/lib/pricing/load";

export default async function AdminOrderPage({ params }: PageProps<"/admin/pedidos/[token]">) {
  const { token } = await params;
  const { buildVolume } = await loadPricing();
  return <AdminOrder token={token} buildVolume={buildVolume} />;
}

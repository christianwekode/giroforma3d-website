import type { Metadata } from "next";
import { Checkout } from "@/components/orders/checkout";

export const metadata: Metadata = { title: "Envío y factura" };

export default async function CheckoutPage({ params }: PageProps<"/pedidos/[token]/pago">) {
  return <Checkout token={(await params).token} />;
}

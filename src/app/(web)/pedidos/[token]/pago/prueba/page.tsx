import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { TestPayment } from "@/components/orders/test-payment";
import { isTestPayment } from "@/lib/orders/payments";

export const metadata: Metadata = { title: "Pago de prueba" };

export default async function TestPaymentPage({ params }: PageProps<"/pedidos/[token]/pago/prueba">) {
  await connection();
  if (!isTestPayment()) notFound();
  return <TestPayment token={(await params).token} />;
}

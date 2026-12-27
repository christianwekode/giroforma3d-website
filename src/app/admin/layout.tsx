import type { Metadata } from "next";
import type { ReactNode } from "react";
import { AdminGate } from "@/components/admin/admin-gate";

export const metadata: Metadata = {
  title: "Administración",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default function AdminLayout({ children }: { children: ReactNode }) {
  return <AdminGate>{children}</AdminGate>;
}

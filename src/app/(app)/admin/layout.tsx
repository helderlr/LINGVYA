import type { Metadata } from "next";

import { ensureAdmin } from "@/lib/admin/guard";

export const metadata: Metadata = { title: "Administração" };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await ensureAdmin();
  return children;
}

import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";

export const metadata: Metadata = { title: "Administração" };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await connection();
  return <Suspense fallback={<p className="text-sm text-muted-foreground">A carregar…</p>}>{children}</Suspense>;
}

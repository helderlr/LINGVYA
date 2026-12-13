import type { Metadata } from "next";
import Link from "next/link";

import { SessionsPanel } from "@/components/settings/sessions-panel";
import { SettingsForm } from "@/components/settings/settings-form";
import { UsagePanel } from "@/components/usage/usage-panel";
import { isAdminEmail } from "@/lib/admin/guard";
import { ensureUser } from "@/lib/auth/session";

export const metadata: Metadata = {
  title: "Configurações",
};

export default async function SettingsPage() {
  const user = await ensureUser();

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <p className="text-sm font-medium text-primary">Configurações</p>
        <h1 className="font-serif text-4xl tracking-tight">Preferências</h1>
        <p className="text-base leading-7 text-muted-foreground">
          Ajuste a leitura local e gerencie a sessão da conta.
        </p>
      </div>
      {isAdminEmail(user.email) ? (
        <Link href="/admin" className="block rounded-2xl border border-border bg-card p-5 text-sm">
          Administração
        </Link>
      ) : null}
      <UsagePanel />
      <SessionsPanel />
      <SettingsForm userName={user.name} userEmail={user.email} />
    </div>
  );
}

import type { Metadata } from "next";

import { SettingsForm } from "@/components/settings/settings-form";
import { UsagePanel } from "@/components/usage/usage-panel";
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
      <UsagePanel />
      <SettingsForm userName={user.name} userEmail={user.email} />
    </div>
  );
}

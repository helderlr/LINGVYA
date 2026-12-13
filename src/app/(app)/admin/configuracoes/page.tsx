import { SESSION_TTL_MS } from "@/lib/auth/constants";
import { areUsageLimitsEnabled, defaultPlanCode } from "@/lib/usage/config";

export default function AdminGeneralSettingsPage() {
  const days = Math.round(SESSION_TTL_MS / (1000 * 60 * 60 * 24));
  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm font-medium text-primary">Configurações gerais</p>
        <h1 className="font-serif text-4xl tracking-tight">Plataforma</h1>
        <p className="text-muted-foreground">
          Valores de ambiente no servidor. Câmbio e preços ficam em Parâmetros / Provedores.
        </p>
      </div>
      <dl className="grid gap-3 sm:grid-cols-2">
        <Item label="Duração da sessão" value={`${days} dias (cookie httpOnly)`} />
        <Item
          label="Limites de consumo"
          value={areUsageLimitsEnabled() ? "ativos (USAGE_LIMITS_ENABLED)" : "desligados"}
        />
        <Item label="Plano padrão" value={defaultPlanCode()} />
        <Item
          label="Administradores"
          value={process.env.ADMIN_EMAILS?.trim() ? "ADMIN_EMAILS definido" : "nenhum e-mail em ADMIN_EMAILS"}
        />
      </dl>
    </div>
  );
}

function Item({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-border bg-card p-4">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-1 font-medium">{value}</dd>
    </div>
  );
}

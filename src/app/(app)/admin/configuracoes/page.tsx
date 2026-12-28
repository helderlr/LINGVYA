import { CONVERSATION_LANGUAGES } from "@/lib/ai/conversation-languages";
import { SESSION_TTL_MS } from "@/lib/auth/constants";
import { isOpenAiAdminConfigured } from "@/lib/openai/admin-billing";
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
          label="Chave admin OpenAI"
          value={
            isOpenAiAdminConfigured()
              ? "OPENAI_ADMIN_KEY definida (painel OpenAI)"
              : "defina OPENAI_ADMIN_KEY no servidor para ver gasto e limite"
          }
        />
        <Item
          label="Acesso admin"
          value={
            process.env.ADMIN_PASSWORD?.trim()
              ? "ADMIN_PASSWORD definido (login em /admin/login)"
              : "defina ADMIN_PASSWORD no servidor"
          }
        />

      </dl>
      <section className="rounded-2xl border border-border bg-card p-5">
        <h2 className="mb-3 font-semibold">Idiomas da plataforma</h2>
        <p className="mb-4 text-sm text-muted-foreground">
          Lista usada na conversa, nas configurações da conta e no perfil do utilizador.
        </p>
        <ul className="grid gap-2 sm:grid-cols-2">
          {CONVERSATION_LANGUAGES.map((language) => (
            <li key={language.code} className="flex items-center gap-3 rounded-xl border border-border px-3 py-2 text-sm">
              <span className="text-xl" aria-hidden="true">
                {language.flag}
              </span>
              <span>
                {language.label}
                <span className="mt-0.5 block text-xs text-muted-foreground">{language.code}</span>
              </span>
            </li>
          ))}
        </ul>
      </section>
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

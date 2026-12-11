"use client";

import { useEffect, useState } from "react";

type UsageSnapshot = {
  limitsEnabled: boolean;
  billableRule: string;
  periodStart: string;
  plan: { code: string; name: string };
  meetingSeconds: { used: number; limit: number | null; remaining: number | null; exhausted: boolean };
  aiTokens: { used: number; limit: number | null; remaining: number | null; exhausted: boolean };
  storageBytes: { used: number; limit: number | null; remaining: number | null; exhausted: boolean };
  exports: { used: number; limit: number | null; remaining: number | null; exhausted: boolean };
  shareLinks: { used: number; limit: number | null; remaining: number | null; exhausted: boolean };
  warnings: string[];
  paymentGateway: false;
};

function formatLimit(used: number, limit: number | null, unit: string) {
  if (limit == null) {
    return `${Math.round(used)} ${unit} · ilimitado`;
  }
  return `${Math.round(used)} / ${Math.round(limit)} ${unit}`;
}

export function UsagePanel() {
  const [usage, setUsage] = useState<UsageSnapshot | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void fetch("/api/usage")
        .then(async (response) => {
          const data = (await response.json()) as { usage?: UsageSnapshot; error?: string };
          if (!response.ok || !data.usage) {
            throw new Error(data.error ?? "Falha ao carregar uso.");
          }
          setUsage(data.usage);
        })
        .catch((cause: unknown) => {
          setError(cause instanceof Error ? cause.message : "Falha ao carregar uso.");
        });
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  if (error) {
    return (
      <p role="alert" className="rounded-2xl bg-destructive/10 px-4 py-3 text-sm">
        {error}
      </p>
    );
  }

  if (!usage) {
    return <p className="text-sm text-muted-foreground">Carregando consumo…</p>;
  }

  return (
    <section className="space-y-4 rounded-2xl border border-border p-4">
      <div>
        <h2 className="text-lg font-semibold">Consumo e plano</h2>
        <p className="mt-1 text-xs leading-5 text-muted-foreground">
          Plano {usage.plan.name} (`{usage.plan.code}`). Gateway de pagamento ainda não integrado.
          Limites {usage.limitsEnabled ? "ativos" : "desativados"} (`USAGE_LIMITS_ENABLED`).
        </p>
      </div>
      <p className="text-xs leading-5 text-muted-foreground">{usage.billableRule}</p>
      <p className="text-xs text-muted-foreground">
        Período desde {new Date(usage.periodStart).toLocaleDateString("pt-BR")} (UTC).
      </p>
      <dl className="grid gap-3 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-muted-foreground">Reunião (segundos)</dt>
          <dd>{formatLimit(usage.meetingSeconds.used, usage.meetingSeconds.limit, "s")}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Tokens de IA</dt>
          <dd>{formatLimit(usage.aiTokens.used, usage.aiTokens.limit, "tok")}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Armazenamento</dt>
          <dd>
            {formatLimit(
              usage.storageBytes.used / 1024 / 1024,
              usage.storageBytes.limit == null ? null : usage.storageBytes.limit / 1024 / 1024,
              "MB",
            )}
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Exportações</dt>
          <dd>{formatLimit(usage.exports.used, usage.exports.limit, "")}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Links compartilhados</dt>
          <dd>{formatLimit(usage.shareLinks.used, usage.shareLinks.limit, "")}</dd>
        </div>
      </dl>
      {usage.warnings.length > 0 ? (
        <ul className="space-y-2">
          {usage.warnings.map((warning) => (
            <li key={warning} className="rounded-xl bg-warning/20 px-3 py-2 text-sm">
              {warning}
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}

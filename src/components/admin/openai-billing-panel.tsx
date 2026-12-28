"use client";

import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";

type SpendLimit = {
  thresholdUsd: number;
  currency: string;
  interval: string;
  enforcing: boolean;
};

type ProjectBilling = {
  id: string;
  name: string;
  spentUsd: number;
  limit: SpendLimit | null;
  limitError: string | null;
  alerts: Array<{ id: string; thresholdUsd: number; currency: string; interval: string }>;
  alertsError: string | null;
};

type Snapshot = {
  fetchedAt: string;
  periodStart: string;
  resetsInDays: number;
  organizationSpentUsd: number;
  organizationLimit: SpendLimit | null;
  organizationLimitError: string | null;
  projects: ProjectBilling[];
  selectedProjectId: string | null;
  daily: Array<{ day: string; amountUsd: number }>;
  byLineItem: Array<{ name: string; amountUsd: number }>;
};

function usd(value: number) {
  return value.toLocaleString("pt-BR", { style: "currency", currency: "USD" });
}

function SpendBar({ spent, limit }: { spent: number; limit: number | null }) {
  const ratio = limit && limit > 0 ? Math.min(1, spent / limit) : 0;
  const tone = ratio >= 1 ? "bg-destructive" : ratio >= 0.8 ? "bg-amber-500" : "bg-emerald-500";
  return (
    <div className="h-2 overflow-hidden rounded-full bg-muted">
      <div className={`h-full ${tone}`} style={{ width: `${Math.max(limit ? 2 : 0, ratio * 100)}%` }} />
    </div>
  );
}

export function OpenAiBillingPanel() {
  const [data, setData] = useState<Snapshot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const response = await fetch("/api/admin/openai-billing", { cache: "no-store" });
        const json = (await response.json()) as Snapshot & { error?: string };
        if (cancelled) return;
        if (!response.ok) {
          setError(json.error ?? "Não foi possível ler o gasto da OpenAI.");
          setData(null);
          return;
        }
        setData(json);
        setError(null);
      } catch {
        if (!cancelled) setError("Erro de rede.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  async function refresh() {
    setLoading(true);
    try {
      const response = await fetch("/api/admin/openai-billing?refresh=1", { cache: "no-store" });
      const json = (await response.json()) as Snapshot & { error?: string };
      if (!response.ok) {
        setError(json.error ?? "Não foi possível ler o gasto da OpenAI.");
        setData(null);
        return;
      }
      setData(json);
      setError(null);
    } catch {
      setError("Erro de rede.");
    } finally {
      setLoading(false);
    }
  }

  const selected =
    data?.projects.find((project) => project.id === data.selectedProjectId) ??
    (data?.projects.length === 1 ? data.projects[0] : null);
  const spent = selected?.spentUsd ?? data?.organizationSpentUsd ?? 0;
  const limit = selected?.limit ?? data?.organizationLimit ?? null;
  const remaining = limit ? Math.max(0, limit.thresholdUsd - spent) : null;
  const maxDaily = Math.max(...(data?.daily.map((item) => item.amountUsd) ?? [0]), 0.0001);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          Gasto oficial do mês corrente na OpenAI e limite do projeto. Isto não é o saldo em dinheiro da conta.
        </p>
        <Button
          type="button"
          variant="outline"
          disabled={loading}
          onClick={() => void refresh()}
        >
          {loading ? "A atualizar…" : "Atualizar"}
        </Button>
      </div>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      {data ? (
        <>
          <section className="space-y-4 rounded-2xl border border-border bg-card p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-sm text-muted-foreground">
                  {selected ? selected.name : "Organização"} · limite mensal
                </p>
                <p className="mt-1 text-3xl font-semibold tracking-tight">
                  {usd(spent)}
                  {limit ? ` / ${usd(limit.thresholdUsd)}` : ""}
                </p>
              </div>
              {limit ? (
                <span className="rounded-full bg-muted px-3 py-1 text-xs">
                  {limit.enforcing ? "Limite aplicado" : "Limite sem bloqueio"}
                </span>
              ) : (
                <span className="rounded-full bg-muted px-3 py-1 text-xs">Sem limite configurado</span>
              )}
            </div>
            <SpendBar spent={spent} limit={limit?.thresholdUsd ?? null} />
            <dl className="grid gap-3 text-sm sm:grid-cols-3">
              <div>
                <dt className="text-xs text-muted-foreground">Falta até o limite</dt>
                <dd className="font-medium">{remaining == null ? "—" : usd(remaining)}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Reinicia</dt>
                <dd className="font-medium">
                  em {data.resetsInDays} {data.resetsInDays === 1 ? "dia" : "dias"}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Atualizado</dt>
                <dd className="font-medium">{new Date(data.fetchedAt).toLocaleString("pt-BR")}</dd>
              </div>
            </dl>
            {limit?.enforcing && remaining === 0 ? (
              <p className="text-sm text-destructive">
                O limite foi atingido. As chamadas da API podem começar a falhar até o reinício ou até o limite ser aumentado na OpenAI.
              </p>
            ) : null}
            {selected?.limitError ? <p className="text-sm text-destructive">{selected.limitError}</p> : null}
          </section>

          {data.projects.length > 1 ? (
            <section className="rounded-2xl border border-border bg-card p-5">
              <h2 className="mb-3 font-semibold">Projetos</h2>
              <ul className="space-y-3 text-sm">
                {data.projects.map((project) => (
                  <li key={project.id} className="space-y-1">
                    <div className="flex justify-between gap-4">
                      <span>{project.name}</span>
                      <span>
                        {usd(project.spentUsd)}
                        {project.limit ? ` / ${usd(project.limit.thresholdUsd)}` : ""}
                      </span>
                    </div>
                    <SpendBar spent={project.spentUsd} limit={project.limit?.thresholdUsd ?? null} />
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-xs text-muted-foreground">
                Para fixar um projeto, defina OPENAI_PROJECT_ID no servidor.
              </p>
            </section>
          ) : null}

          <section className="rounded-2xl border border-border bg-card p-5">
            <h2 className="mb-3 font-semibold">Alertas de gasto</h2>
            {selected?.alertsError ? <p className="text-sm text-destructive">{selected.alertsError}</p> : null}
            {selected && selected.alerts.length > 0 ? (
              <ul className="space-y-1 text-sm">
                {selected.alerts.map((alert) => (
                  <li key={alert.id}>
                    Aviso quando o gasto chega a {usd(alert.thresholdUsd)} no mês.
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">Nenhum alerta de gasto neste projeto.</p>
            )}
          </section>

          <section className="rounded-2xl border border-border bg-card p-5">
            <h2 className="mb-4 font-semibold">Gasto por dia</h2>
            {data.daily.length === 0 ? (
              <p className="text-sm text-muted-foreground">Ainda não há custo registado neste mês.</p>
            ) : (
              <div className="flex h-40 items-end gap-1">
                {data.daily.map((item) => (
                  <div key={item.day} className="flex flex-1 flex-col items-center justify-end">
                    <div
                      className="w-full rounded-t bg-primary"
                      style={{ height: `${Math.max(4, (item.amountUsd / maxDaily) * 100)}%` }}
                      title={`${item.day}: ${usd(item.amountUsd)}`}
                    />
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="rounded-2xl border border-border bg-card p-5">
            <h2 className="mb-3 font-semibold">Por item</h2>
            {data.byLineItem.length === 0 ? (
              <p className="text-sm text-muted-foreground">Sem detalhe por item neste mês.</p>
            ) : (
              <ul className="space-y-1 text-sm">
                {data.byLineItem.map((row) => (
                  <li key={row.name} className="flex justify-between gap-4">
                    <span>{row.name}</span>
                    <span>{usd(row.amountUsd)}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      ) : loading ? (
        <p className="text-sm text-muted-foreground">A carregar…</p>
      ) : null}
    </div>
  );
}

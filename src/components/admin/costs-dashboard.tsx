"use client";

import { useEffect, useState } from "react";

type CostPayload = {
  totals: {
    usd: number;
    brl: number;
    minutes: number;
    hours: number;
    meetings: number;
    perMeeting: number;
    perHour: number;
  };
  byProvider: { name: string; amount: number }[];
  byUser: { name: string; amount: number }[];
  byFeature: { name: string; amount: number }[];
  series: { day: string; amount: number }[];
  records: {
    id: string;
    occurredAt: string;
    kind: string;
    feature: string;
    provider?: string;
    user?: string;
    unit: string;
    quantity: number;
    usd: number;
    brl: number;
    fx: number;
    model?: string;
  }[];
};

const PRESETS = [
  ["today", "Hoje"],
  ["yesterday", "Ontem"],
  ["7d", "Últimos 7 dias"],
  ["30d", "Últimos 30 dias"],
  ["month", "Mês atual"],
  ["prev-month", "Mês anterior"],
  ["custom", "Intervalo"],
] as const;

export function CostsDashboard() {
  const [preset, setPreset] = useState("30d");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [data, setData] = useState<CostPayload | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const qs = new URLSearchParams({ preset });
    if (preset === "custom" && from && to) {
      qs.set("from", from);
      qs.set("to", to);
    }
    void fetch(`/api/admin/costs?${qs}`)
      .then(async (response) => {
        const json = await response.json();
        if (!response.ok) {
          throw new Error(json.error ?? "Falha");
        }
        setData(json as CostPayload);
        setError(null);
      })
      .catch((err: Error) => setError(err.message));
  }, [preset, from, to]);

  const max = Math.max(...(data?.series.map((item) => item.amount) ?? [0]), 0.0001);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2">
        {PRESETS.map(([id, label]) => (
          <button
            key={id}
            type="button"
            className={`rounded-full px-3 py-1 text-sm ${preset === id ? "bg-primary text-primary-foreground" : "bg-muted"}`}
            onClick={() => setPreset(id)}
          >
            {label}
          </button>
        ))}
      </div>
      {preset === "custom" ? (
        <div className="flex flex-wrap gap-3">
          <input type="datetime-local" className="h-10 rounded-md border px-3" value={from} onChange={(e) => setFrom(e.target.value)} />
          <input type="datetime-local" className="h-10 rounded-md border px-3" value={to} onChange={(e) => setTo(e.target.value)} />
        </div>
      ) : null}
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      {data ? (
        <>
          <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Stat label="Total USD" value={data.totals.usd.toFixed(4)} />
            <Stat label="Total BRL" value={data.totals.brl.toFixed(2)} />
            <Stat label="Minutos de áudio" value={data.totals.minutes.toFixed(2)} />
            <Stat label="Horas" value={data.totals.hours.toFixed(3)} />
            <Stat label="Custo/reunião" value={data.totals.perMeeting.toFixed(4)} />
            <Stat label="Custo médio/hora" value={data.totals.perHour.toFixed(4)} />
            <Stat label="Reuniões" value={String(data.totals.meetings)} />
          </dl>
          <section className="rounded-2xl border border-border bg-card p-5">
            <h2 className="mb-4 font-semibold">Evolução (USD)</h2>
            <div className="flex h-40 items-end gap-1">
              {data.series.map((item) => (
                <div key={item.day} className="flex flex-1 flex-col items-center justify-end">
                  <div
                    className="w-full rounded-t bg-primary"
                    style={{ height: `${Math.max(4, (item.amount / max) * 100)}%` }}
                    title={`${item.day}: ${item.amount.toFixed(4)}`}
                  />
                </div>
              ))}
            </div>
          </section>
          <Split title="Por provedor" rows={data.byProvider} />
          <Split title="Por utilizador" rows={data.byUser} />
          <Split title="Por funcionalidade" rows={data.byFeature} />
          <section className="overflow-x-auto rounded-2xl border border-border bg-card p-5">
            <h2 className="mb-3 font-semibold">Detalhe</h2>
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b text-muted-foreground">
                  <th className="py-2">UTC</th>
                  <th>Tipo</th>
                  <th>Provedor</th>
                  <th>Função</th>
                  <th>Qtd</th>
                  <th>USD</th>
                  <th>BRL</th>
                  <th>FX</th>
                </tr>
              </thead>
              <tbody>
                {data.records.map((row) => (
                  <tr key={row.id} className="border-b border-border/50">
                    <td className="py-2">{row.occurredAt}</td>
                    <td>{row.kind}</td>
                    <td>{row.provider}</td>
                    <td>{row.feature}</td>
                    <td>
                      {row.quantity} {row.unit}
                    </td>
                    <td>{row.usd.toFixed(4)}</td>
                    <td>{row.brl.toFixed(4)}</td>
                    <td>{row.fx.toFixed(4)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </>
      ) : (
        <p className="text-sm text-muted-foreground">A carregar…</p>
      )}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-border bg-card p-4">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-lg font-semibold">{value}</dd>
    </div>
  );
}

function Split({ title, rows }: { title: string; rows: { name: string; amount: number }[] }) {
  return (
    <section className="rounded-2xl border border-border bg-card p-5">
      <h2 className="mb-3 font-semibold">{title}</h2>
      <ul className="space-y-1 text-sm">
        {rows.map((row) => (
          <li key={row.name} className="flex justify-between gap-4">
            <span>{row.name}</span>
            <span>USD {row.amount.toFixed(4)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

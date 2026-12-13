"use client";

import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type Schedule = {
  id: string;
  name: string;
  startsAt: string;
  endsAt: string;
  timezone: string;
  recurrence: string;
  budgetUsd: string | null;
  active: boolean;
  user?: { email: string } | null;
};

type Alert = { scheduleId: string; name: string; message: string; interrupt: boolean };

export function SchedulesPanel() {
  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [users, setUsers] = useState<{ id: string; email: string; name: string }[]>([]);
  const [name, setName] = useState("");
  const [userId, setUserId] = useState("");
  const [startsAt, setStartsAt] = useState("");
  const [endsAt, setEndsAt] = useState("");
  const [timezone, setTimezone] = useState("America/Sao_Paulo");
  const [maxDurationMin, setMaxDurationMin] = useState("");
  const [recurrence, setRecurrence] = useState("ONCE");
  const [weekdays, setWeekdays] = useState<number[]>([]);
  const [preferredProvider, setPreferredProvider] = useState("");
  const [budgetUsd, setBudgetUsd] = useState("");
  const [notify, setNotify] = useState("80,100");

  async function load() {
    const response = await fetch("/api/admin/schedules");
    const json = await response.json();
    setSchedules(json.schedules ?? []);
    setAlerts(json.alerts ?? []);
    setUsers(json.users ?? []);
  }

  useEffect(() => {
    void load();
  }, []);

  async function create() {
    const notifyPercents = notify
      .split(",")
      .map((item) => Number(item.trim()))
      .filter((n) => Number.isFinite(n));
    await fetch("/api/admin/schedules", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name,
        userId: userId || null,
        startsAt: new Date(startsAt).toISOString(),
        endsAt: new Date(endsAt).toISOString(),
        timezone,
        maxDurationMin: maxDurationMin ? Number(maxDurationMin) : null,
        recurrence,
        weekdays,
        preferredProvider: preferredProvider || null,
        budgetUsd: budgetUsd ? Number(budgetUsd) : null,
        notifyPercents,
        active: true,
      }),
    });
    await load();
  }

  async function tick() {
    await fetch("/api/admin/schedules/tick", { method: "POST" });
    await load();
  }

  const days = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

  return (
    <div className="space-y-8">
      {alerts.length > 0 ? (
        <section className="rounded-2xl border border-destructive/40 bg-card p-4 text-sm">
          {alerts.map((alert) => (
            <p key={alert.scheduleId + alert.message}>
              {alert.name}: {alert.message}
              {alert.interrupt ? " · interromper operação (dados já capturados ficam guardados)." : ""}
            </p>
          ))}
        </section>
      ) : null}

      <section className="space-y-3 rounded-2xl border border-border bg-card p-5">
        <h2 className="font-semibold">Novo agendamento</h2>
        <p className="text-sm text-muted-foreground">Datas no fuso escolhido; o servidor guarda UTC. Avaliação via tarefa de backend (/api/admin/schedules/tick).</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Nome">
            <Input value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Field label="Utilizador">
            <select className="h-10 w-full rounded-md border px-3" value={userId} onChange={(e) => setUserId(e.target.value)}>
              <option value="">Todos</option>
              {users.map((user) => (
                <option key={user.id} value={user.id}>
                  {user.name} ({user.email})
                </option>
              ))}
            </select>
          </Field>
          <Field label="Início">
            <Input type="datetime-local" value={startsAt} onChange={(e) => setStartsAt(e.target.value)} />
          </Field>
          <Field label="Término">
            <Input type="datetime-local" value={endsAt} onChange={(e) => setEndsAt(e.target.value)} />
          </Field>
          <Field label="Fuso">
            <Input value={timezone} onChange={(e) => setTimezone(e.target.value)} />
          </Field>
          <Field label="Duração máxima (min)">
            <Input type="number" value={maxDurationMin} onChange={(e) => setMaxDurationMin(e.target.value)} />
          </Field>
          <Field label="Recorrência">
            <select className="h-10 w-full rounded-md border px-3" value={recurrence} onChange={(e) => setRecurrence(e.target.value)}>
              <option value="ONCE">Único</option>
              <option value="WEEKLY">Semanal</option>
            </select>
          </Field>
          <Field label="Provedor preferencial">
            <Input value={preferredProvider} onChange={(e) => setPreferredProvider(e.target.value)} placeholder="openai-realtime" />
          </Field>
          <Field label="Orçamento máximo USD">
            <Input type="number" step="0.01" value={budgetUsd} onChange={(e) => setBudgetUsd(e.target.value)} />
          </Field>
          <Field label="Alertas %">
            <Input value={notify} onChange={(e) => setNotify(e.target.value)} />
          </Field>
        </div>
        <div className="flex flex-wrap gap-2">
          {days.map((label, index) => (
            <button
              key={label}
              type="button"
              className={`rounded-full px-3 py-1 text-xs ${weekdays.includes(index) ? "bg-primary text-primary-foreground" : "bg-muted"}`}
              onClick={() =>
                setWeekdays((current) => (current.includes(index) ? current.filter((d) => d !== index) : [...current, index]))
              }
            >
              {label}
            </button>
          ))}
        </div>
        <Button type="button" onClick={() => void create()}>
          Criar
        </Button>
      </section>

      <section className="space-y-3 rounded-2xl border border-border bg-card p-5">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold">Calendário (UTC nas datas gravadas)</h2>
          <Button type="button" variant="secondary" onClick={() => void tick()}>
            Avaliar agora
          </Button>
        </div>
        <ul className="space-y-2 text-sm">
          {schedules.map((item) => (
            <li key={item.id} className="rounded-xl border border-border p-3">
              <p className="font-medium">{item.name}</p>
              <p className="text-muted-foreground">
                {item.startsAt} → {item.endsAt} · {item.timezone} · {item.recurrence}
                {item.user ? ` · ${item.user.email}` : " · todos"}
                {item.budgetUsd ? ` · orçamento USD ${item.budgetUsd}` : ""}
              </p>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="space-y-1 text-sm">
      <Label>{label}</Label>
      {children}
    </label>
  );
}

"use client";

import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";

type SessionRow = {
  id: string;
  createdAt: string;
  expiresAt: string;
  userAgent: string | null;
  current: boolean;
};

export function SessionsPanel() {
  const [sessions, setSessions] = useState<SessionRow[]>([]);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    const response = await fetch("/api/auth/sessions");
    const data = (await response.json()) as { sessions?: SessionRow[]; error?: string };
    if (!response.ok) {
      setError(data.error ?? "Não foi possível listar sessões.");
      return;
    }
    setSessions(data.sessions ?? []);
  }

  useEffect(() => {
    void load();
  }, []);

  async function revoke(id?: string, all?: boolean) {
    const qs = all ? "all=1" : `id=${id}`;
    await fetch(`/api/auth/sessions?${qs}`, { method: "DELETE" });
    await load();
  }

  return (
    <section className="space-y-3 rounded-2xl border border-border bg-card p-5">
      <h2 className="text-base font-semibold">Sessões</h2>
      <p className="text-sm text-muted-foreground">
        Dispositivos com sessão ativa. Encerrar não apaga reuniões.
      </p>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      <ul className="space-y-2 text-sm">
        {sessions.map((session) => (
          <li key={session.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border p-3">
            <div>
              <p>
                {new Date(session.createdAt).toLocaleString("pt-BR")}
                {session.current ? " · este aparelho" : ""}
              </p>
              <p className="text-xs text-muted-foreground">{session.userAgent ?? "navegador"}</p>
            </div>
            {!session.current ? (
              <Button type="button" size="sm" variant="outline" onClick={() => void revoke(session.id)}>
                Encerrar
              </Button>
            ) : null}
          </li>
        ))}
      </ul>
      <Button type="button" variant="secondary" onClick={() => void revoke(undefined, true)}>
        Encerrar outras sessões
      </Button>
    </section>
  );
}

"use client";

import { useEffect, useState } from "react";

type PresenceState = {
  open: boolean;
  inUse: boolean;
  path: string | null;
  seenAt: string | null;
};

export function AdminPresencePanel({ userId }: { userId: string }) {
  const [state, setState] = useState<PresenceState | null>(null);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      const response = await fetch(`/api/admin/users/${userId}/presence`);
      const data = (await response.json()) as PresenceState & { error?: string };
      if (!cancelled && response.ok) {
        setState(data);
      }
    };
    void load();
    const timer = window.setInterval(() => void load(), 5000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [userId]);

  const seen = state?.seenAt
    ? new Date(state.seenAt).toLocaleString("pt-BR")
    : "ainda sem sinal";

  return (
    <section className="rounded-2xl border border-border bg-card p-5">
      <h2 className="font-semibold">Uso do app</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Mostra se o LINGVYA está aberto e em uso neste momento.
      </p>
      <dl className="mt-4 grid gap-3 sm:grid-cols-3">
        <div>
          <dt className="text-xs text-muted-foreground">App aberto</dt>
          <dd className="mt-1 font-semibold">{state?.open ? "sim" : "não"}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Em uso agora</dt>
          <dd className="mt-1 font-semibold">{state?.inUse ? "sim" : "não"}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Último sinal</dt>
          <dd className="mt-1 text-sm font-semibold">{seen}</dd>
        </div>
      </dl>
      <p className="mt-3 text-sm text-muted-foreground">
        Tela: {state?.path || "—"}
      </p>
    </section>
  );
}

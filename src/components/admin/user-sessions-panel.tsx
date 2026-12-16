"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/ui/button";

type SessionRow = {
  id: string;
  createdAt: string | Date;
  expiresAt: string | Date;
  userAgent: string | null;
  active: boolean;
};

function fmtDate(value: string | Date) {
  const date = typeof value === "string" ? new Date(value) : value;
  return date.toISOString().replace("T", " ").slice(0, 19) + " UTC";
}

export function UserSessionsPanel({
  userId,
  sessions,
}: {
  userId: string;
  sessions: SessionRow[];
}) {
  const router = useRouter();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  async function revoke(sessionId?: string) {
    setBusyId(sessionId ?? "all");
    setMsg(null);
    const url = sessionId
      ? `/api/admin/users/${userId}/sessions?sessionId=${encodeURIComponent(sessionId)}`
      : `/api/admin/users/${userId}/sessions`;
    const response = await fetch(url, { method: "DELETE" });
    const data = (await response.json()) as { error?: string; revoked?: number };
    setBusyId(null);
    setMsg(response.ok ? `Sessões encerradas: ${data.revoked ?? 0}` : data.error ?? "Falha.");
    router.refresh();
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">Sessões</h2>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          disabled={busyId !== null || sessions.length === 0}
          onClick={() => void revoke()}
        >
          {busyId === "all" ? "A encerrar…" : "Derrubar todas"}
        </Button>
      </div>
      <ul className="space-y-2 text-sm">
        {sessions.map((session) => (
          <li key={session.id} className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-border p-3">
            <div>
              <p>
                {fmtDate(session.createdAt)} → {fmtDate(session.expiresAt)}
                <span
                  className={
                    session.active
                      ? "ml-2 text-xs font-medium text-emerald-600"
                      : "ml-2 text-xs text-muted-foreground"
                  }
                >
                  {session.active ? "ativa" : "expirada"}
                </span>
              </p>
              <p className="mt-1 text-xs text-muted-foreground">{session.userAgent ?? "—"}</p>
            </div>
            {session.active ? (
              <Button
                type="button"
                variant="destructive"
                size="sm"
                disabled={busyId !== null}
                onClick={() => void revoke(session.id)}
              >
                {busyId === session.id ? "…" : "Derrubar"}
              </Button>
            ) : null}
          </li>
        ))}
        {sessions.length === 0 ? <li className="text-muted-foreground">Nenhuma sessão.</li> : null}
      </ul>
      {msg ? <p className="text-sm text-muted-foreground">{msg}</p> : null}
    </div>
  );
}

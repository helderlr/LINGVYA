"use client";

import { useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";

type Snapshot = {
  allowed: boolean;
  liveMeeting: { id: string; title: string; status: string } | null;
  session: { id: string; status: string; meetingId: string } | null;
};

function base64ToBlob(base64: string, mimeType: string) {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType });
}

export function AdminAudioListenPanel({ userId }: { userId: string }) {
  const [snap, setSnap] = useState<Snapshot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [listening, setListening] = useState(false);
  const [busy, setBusy] = useState(false);
  const afterRef = useRef(-1);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const queueRef = useRef<string[]>([]);

  async function refresh() {
    const response = await fetch(`/api/admin/users/${userId}/audio-listen`);
    const data = (await response.json()) as Snapshot & { error?: string };
    if (!response.ok) {
      setError(data.error ?? "Falha ao carregar.");
      return;
    }
    setSnap(data);
    setError(null);
  }

  useEffect(() => {
    void refresh();
    const timer = window.setInterval(() => void refresh(), 4000);
    return () => window.clearInterval(timer);
  }, [userId]);

  useEffect(() => {
    if (!listening || !snap?.session || snap.session.status !== "ACTIVE") {
      return;
    }
    let cancelled = false;
    const tick = async () => {
      const response = await fetch(
        `/api/admin/users/${userId}/audio-listen?sessionId=${encodeURIComponent(snap.session!.id)}&after=${afterRef.current}`,
      );
      if (!response.ok || cancelled) return;
      const data = (await response.json()) as {
        session?: { status: string };
        chunks?: Array<{ sequence: number; mimeType: string; payload: string }>;
      };
      if (data.session?.status === "BLOCKED" || data.session?.status === "ENDED") {
        setListening(false);
        setError("Utilizador bloqueou ou a sessão terminou.");
        await refresh();
        return;
      }
      for (const chunk of data.chunks ?? []) {
        afterRef.current = Math.max(afterRef.current, chunk.sequence);
        const blob = base64ToBlob(chunk.payload, chunk.mimeType);
        const url = URL.createObjectURL(blob);
        queueRef.current.push(url);
        const audio = audioRef.current ?? new Audio();
        audioRef.current = audio;
        audio.src = url;
        try {
          await audio.play();
        } catch {
          /* autoplay policies */
        }
      }
    };
    void tick();
    const timer = window.setInterval(() => void tick(), 1200);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [listening, snap?.session?.id, snap?.session?.status, userId]);

  useEffect(() => {
    return () => {
      for (const url of queueRef.current) {
        URL.revokeObjectURL(url);
      }
      queueRef.current = [];
      audioRef.current?.pause();
    };
  }, []);

  async function requestListen() {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/admin/users/${userId}/audio-listen`, { method: "POST" });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) {
        setError(data.error ?? "Não foi possível pedir acompanhamento.");
        return;
      }
      afterRef.current = -1;
      await refresh();
    } finally {
      setBusy(false);
    }
  }

  async function stopListen() {
    if (!snap?.session) {
      setListening(false);
      return;
    }
    setBusy(true);
    try {
      await fetch(
        `/api/admin/users/${userId}/audio-listen?sessionId=${encodeURIComponent(snap.session.id)}`,
        { method: "DELETE" },
      );
      setListening(false);
      await refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3">
      <h2 className="font-semibold">Acompanhamento de áudio</h2>
      <p className="text-sm text-muted-foreground">
        Exige opt-in do utilizador e autorização na sala ao vivo. Sem isso, nenhum áudio chega aqui.
      </p>
      <dl className="grid gap-2 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-xs text-muted-foreground">Consentimento da conta</dt>
          <dd className="font-medium">{snap?.allowed ? "autorizado" : "não autorizado"}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Reunião ao vivo</dt>
          <dd className="font-medium">
            {snap?.liveMeeting
              ? `${snap.liveMeeting.title} (${snap.liveMeeting.status})`
              : "nenhuma"}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Pedido / sessão</dt>
          <dd className="font-medium">{snap?.session ? snap.session.status : "—"}</dd>
        </div>
      </dl>
      <div className="flex flex-wrap gap-2">
        <Button type="button" disabled={busy || !snap?.allowed || !snap.liveMeeting} onClick={() => void requestListen()}>
          Pedir acompanhamento
        </Button>
        {snap?.session?.status === "ACTIVE" ? (
          <Button
            type="button"
            variant="secondary"
            disabled={busy}
            onClick={() => {
              setListening(true);
              setError(null);
            }}
          >
            {listening ? "A ouvir…" : "Ouvir áudio autorizado"}
          </Button>
        ) : null}
        {snap?.session ? (
          <Button type="button" variant="destructive" disabled={busy} onClick={() => void stopListen()}>
            Encerrar acompanhamento
          </Button>
        ) : null}
      </div>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
    </div>
  );
}

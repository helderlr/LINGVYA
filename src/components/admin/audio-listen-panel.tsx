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
  return new Blob([bytes], { type: mimeType || "audio/webm" });
}

export function AdminAudioListenPanel({ userId }: { userId: string }) {
  const [snap, setSnap] = useState<Snapshot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [listening, setListening] = useState(false);
  const [listenEpoch, setListenEpoch] = useState(0);
  const [busy, setBusy] = useState(false);
  const [chunksHeard, setChunksHeard] = useState(0);
  const [statusLine, setStatusLine] = useState<string | null>(null);
  const afterRef = useRef(-1);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const queueRef = useRef<string[]>([]);
  const playingRef = useRef(false);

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
    const sessionId = snap.session.id;

    async function playNext() {
      if (cancelled || playingRef.current) return;
      const url = queueRef.current.shift();
      if (!url) return;
      playingRef.current = true;
      const audio = audioRef.current ?? new Audio();
      audioRef.current = audio;
      audio.src = url;
      audio.onended = () => {
        URL.revokeObjectURL(url);
        playingRef.current = false;
        void playNext();
      };
      audio.onerror = () => {
        URL.revokeObjectURL(url);
        playingRef.current = false;
        setStatusLine("Falha ao tocar um pedaço de áudio (formato).");
        void playNext();
      };
      try {
        await audio.play();
        setStatusLine("A reproduzir áudio da sala…");
      } catch {
        playingRef.current = false;
        setStatusLine("O browser bloqueou o áudio. Clique de novo em Ouvir.");
        URL.revokeObjectURL(url);
      }
    }

    const tick = async () => {
      const response = await fetch(
        `/api/admin/users/${userId}/audio-listen?sessionId=${encodeURIComponent(sessionId)}&after=${afterRef.current}`,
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
      const chunks = data.chunks ?? [];
      if (chunks.length === 0) {
        setStatusLine((prev) =>
          prev?.startsWith("A reproduzir") ? prev : "À espera de áudio… o utilizador precisa autorizar e ter o microfone ligado.",
        );
        return;
      }
      for (const chunk of chunks) {
        afterRef.current = Math.max(afterRef.current, chunk.sequence);
        const blob = base64ToBlob(chunk.payload, chunk.mimeType);
        const url = URL.createObjectURL(blob);
        queueRef.current.push(url);
        setChunksHeard((n) => n + 1);
      }
      void playNext();
    };

    void tick();
    const timer = window.setInterval(() => void tick(), 1200);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [listenEpoch, listening, snap?.session?.id, snap?.session?.status, userId]);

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
      setChunksHeard(0);
      setListening(false);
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
      setStatusLine(null);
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
        <div>
          <dt className="text-xs text-muted-foreground">Pedaços recebidos</dt>
          <dd className="font-medium">{chunksHeard}</dd>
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
              afterRef.current = -1;
              setChunksHeard(0);
              for (const url of queueRef.current) {
                URL.revokeObjectURL(url);
              }
              queueRef.current = [];
              playingRef.current = false;
              audioRef.current?.pause();
              setListening(true);
              setListenEpoch((n) => n + 1);
              setError(null);
              setStatusLine("A ligar reprodução…");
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
      {statusLine ? <p className="text-sm text-muted-foreground">{statusLine}</p> : null}
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
    </div>
  );
}

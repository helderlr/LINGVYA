"use client";

import { useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";

type Snapshot = {
  allowed: boolean;
  liveMeeting: { id: string; title: string; status: string } | null;
  session: { id: string; status: string; meetingId: string | null } | null;
};

const POLL_MS = 400;
/** Máximo de pedaços na fila (~1,2 s cada) para o som ficar perto do tempo real. */
const MAX_QUEUE = 2;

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
  const [silentSeconds, setSilentSeconds] = useState(0);
  const lastChunkAtRef = useRef(0);
  const afterRef = useRef(-1);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const queueRef = useRef<string[]>([]);
  const playingRef = useRef(false);
  const sessionIdRef = useRef<string | null>(null);

  async function refresh() {
    const response = await fetch(`/api/admin/users/${userId}/audio-listen`);
    const data = (await response.json()) as Snapshot & { error?: string };
    if (!response.ok) {
      setError(data.error ?? "Falha ao carregar.");
      return;
    }
    setSnap(data);
    if (data.session?.id) {
      sessionIdRef.current = data.session.id;
    }
    setError(null);
  }

  useEffect(() => {
    void refresh();
    const timer = window.setInterval(() => void refresh(), 4000);
    return () => window.clearInterval(timer);
  }, [userId]);

  useEffect(() => {
    if (!listening || !sessionIdRef.current) {
      return;
    }
    let cancelled = false;
    const sessionId = sessionIdRef.current;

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
        setStatusLine("A reproduzir áudio…");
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
          prev?.startsWith("A reproduzir")
            ? prev
            : "À espera de áudio… o utilizador precisa da aplicação aberta e do microfone permitido.",
        );
        return;
      }
      lastChunkAtRef.current = Date.now();
      for (const chunk of chunks) {
        afterRef.current = Math.max(afterRef.current, chunk.sequence);
        const blob = base64ToBlob(chunk.payload, chunk.mimeType);
        const url = URL.createObjectURL(blob);
        queueRef.current.push(url);
        setChunksHeard((n) => n + 1);
      }
      // Ao vivo: se acumulou atraso, descarta o mais antigo e fica com os últimos pedaços.
      while (queueRef.current.length > MAX_QUEUE) {
        const dropped = queueRef.current.shift();
        if (dropped) URL.revokeObjectURL(dropped);
      }
      void playNext();
    };

    void tick();
    const timer = window.setInterval(() => void tick(), POLL_MS);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [listenEpoch, listening, userId]);

  // Indicador: há quantos segundos não chega áudio do utilizador (celular em segundo plano, etc.).
  useEffect(() => {
    if (!listening) {
      setSilentSeconds(0);
      return;
    }
    lastChunkAtRef.current = Date.now();
    const timer = window.setInterval(() => {
      setSilentSeconds(Math.floor((Date.now() - lastChunkAtRef.current) / 1000));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [listening, listenEpoch]);

  useEffect(() => {
    return () => {
      for (const url of queueRef.current) {
        URL.revokeObjectURL(url);
      }
      queueRef.current = [];
      audioRef.current?.pause();
    };
  }, []);

  function resetPlayback() {
    afterRef.current = -1;
    setChunksHeard(0);
    for (const url of queueRef.current) {
      URL.revokeObjectURL(url);
    }
    queueRef.current = [];
    playingRef.current = false;
    audioRef.current?.pause();
  }

  async function startListening() {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/admin/users/${userId}/audio-listen`, { method: "POST" });
      const data = (await response.json()) as {
        error?: string;
        session?: { id: string; status: string };
      };
      if (!response.ok) {
        setError(data.error ?? "Não foi possível iniciar a escuta.");
        return;
      }
      if (data.session?.id) {
        sessionIdRef.current = data.session.id;
      }
      resetPlayback();
      setListening(true);
      setListenEpoch((n) => n + 1);
      setStatusLine("A ligar reprodução…");
      await refresh();
    } finally {
      setBusy(false);
    }
  }

  async function stopListen() {
    const sessionId = snap?.session?.id ?? sessionIdRef.current;
    setBusy(true);
    try {
      if (sessionId) {
        await fetch(
          `/api/admin/users/${userId}/audio-listen?sessionId=${encodeURIComponent(sessionId)}`,
          { method: "DELETE" },
        );
      }
      setListening(false);
      setStatusLine(null);
      resetPlayback();
      sessionIdRef.current = null;
      await refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3">
      <h2 className="font-semibold">Acompanhamento de áudio</h2>
      <p className="text-sm text-muted-foreground">
        Com a autorização da conta ativa, clique em Ouvir sempre que quiser — na reunião ou fora da sala.
        Não é preciso pedir autorização de novo.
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
              : "nenhuma — escuta fora da sala"}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Sessão</dt>
          <dd className="font-medium">{snap?.session ? snap.session.status : "—"}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Pedaços recebidos</dt>
          <dd className="font-medium">{chunksHeard}</dd>
        </div>
      </dl>
      <div className="flex flex-wrap gap-2">
        <Button type="button" disabled={busy || !snap?.allowed || listening} onClick={() => void startListening()}>
          {listening ? "A ouvir…" : "Ouvir"}
        </Button>
        {listening || snap?.session ? (
          <Button type="button" variant="destructive" disabled={busy} onClick={() => void stopListen()}>
            Parar
          </Button>
        ) : null}
      </div>
      {listening ? (
        silentSeconds >= 5 ? (
          <p className="text-sm font-medium text-amber-600 dark:text-amber-400">
            Sem áudio do utilizador há {silentSeconds}s — o app pode estar em segundo plano ou com o microfone
            suspenso. Costuma retomar sozinho quando ele voltar ao app.
          </p>
        ) : (
          <p className="text-sm font-medium text-emerald-600 dark:text-emerald-400">Áudio a chegar.</p>
        )
      ) : null}
      {statusLine ? <p className="text-sm text-muted-foreground">{statusLine}</p> : null}
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
    </div>
  );
}

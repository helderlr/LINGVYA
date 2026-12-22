"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { loadMicConstraints } from "@/hooks/use-mic-mode-pref";
import { pickPreferredAudioMimeType } from "@/lib/audio/mime";

type ListenStatus = "REQUESTED" | "ACTIVE" | "BLOCKED" | "ENDED";

type State = {
  allowed: boolean;
  noticeSeen: boolean;
  session: { id: string; status: ListenStatus } | null;
};

/** Pedaços curtos = menos atraso (cada pedaço é um ficheiro completo e tocável). */
const SEGMENT_MS = 1200;

async function blobToBase64(blob: Blob): Promise<string> {
  const buffer = await blob.arrayBuffer();
  let binary = "";
  const bytes = new Uint8Array(buffer);
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function liveAudioTracks(stream: MediaStream | null) {
  return stream?.getAudioTracks().filter((track) => track.readyState === "live") ?? [];
}

/** Trilhas vivas e que o sistema não silenciou (ao ir para segundo plano, muitas ficam `muted`). */
function usableAudioTracks(stream: MediaStream | null) {
  return liveAudioTracks(stream).filter((track) => !track.muted);
}

/** Se não chegar áudio durante este tempo (com a página visível), reinicia a captura. */
const STALL_MS = 4500;
const WATCHDOG_MS = 2000;

export function useAdminAudioRelay(roomStream: MediaStream | null, enabled: boolean) {
  const [state, setState] = useState<State>({ allowed: false, noticeSeen: false, session: null });
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadCount, setUploadCount] = useState(0);
  const [lastUploadError, setLastUploadError] = useState<string | null>(null);

  const sequenceRef = useRef(0);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const segmentTimerRef = useRef<number | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const ownedStreamRef = useRef<MediaStream | null>(null);
  const mimeRef = useRef<string | null>(null);
  const aliveRef = useRef(false);
  const lastDataAtRef = useRef(0);
  const activeRef = useRef(false);

  const refresh = useCallback(async () => {
    if (!enabled) return;
    const response = await fetch("/api/account/audio-listen");
    if (!response.ok) return;
    const data = (await response.json()) as State;
    setState({
      allowed: Boolean(data.allowed),
      noticeSeen: Boolean(data.noticeSeen),
      session: data.session ? { id: data.session.id, status: data.session.status } : null,
    });
  }, [enabled]);

  useEffect(() => {
    void refresh();
    if (!enabled) return;
    const timer = window.setInterval(() => void refresh(), 1500);
    return () => window.clearInterval(timer);
  }, [enabled, refresh]);

  const clearSegmentTimer = useCallback(() => {
    if (segmentTimerRef.current != null) {
      window.clearTimeout(segmentTimerRef.current);
      segmentTimerRef.current = null;
    }
  }, []);

  const stopRecorder = useCallback(() => {
    aliveRef.current = false;
    clearSegmentTimer();
    const recorder = recorderRef.current;
    recorderRef.current = null;
    if (recorder && recorder.state !== "inactive") {
      try {
        recorder.stop();
      } catch {
        /* ignore */
      }
    }
    const cloned = streamRef.current;
    streamRef.current = null;
    cloned?.getTracks().forEach((track) => {
      try {
        track.stop();
      } catch {
        /* ignore */
      }
    });
    const owned = ownedStreamRef.current;
    ownedStreamRef.current = null;
    owned?.getTracks().forEach((track) => {
      try {
        track.stop();
      } catch {
        /* ignore */
      }
    });
    setUploading(false);
  }, [clearSegmentTimer]);

  const uploadBlob = useCallback(async (blob: Blob, mimeType: string) => {
    if (!blob.size) return;
    const sequence = sequenceRef.current;
    sequenceRef.current += 1;
    try {
      const payloadBase64 = await blobToBase64(blob);
      if (payloadBase64.length > 200_000) {
        setLastUploadError("Pedaço demasiado grande.");
        return;
      }
      const cleanMime = (blob.type || mimeType || "audio/webm").split(";")[0]?.trim() || "audio/webm";
      const response = await fetch("/api/account/audio-listen/chunks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sequence,
          mimeType: cleanMime,
          payloadBase64,
        }),
      });
      if (!response.ok) {
        const data = (await response.json().catch(() => ({}))) as { error?: string };
        setLastUploadError(data.error ?? `HTTP ${response.status}`);
        return;
      }
      setLastUploadError(null);
      setUploadCount((n) => n + 1);
    } catch (error) {
      setLastUploadError(error instanceof Error ? error.message : "Falha de rede");
    }
  }, []);

  const startSegmentRef = useRef<() => void>(() => undefined);

  startSegmentRef.current = () => {
    if (!aliveRef.current || !streamRef.current) return;
    const stream = streamRef.current;
    const mimeType = mimeRef.current;
    try {
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType, audioBitsPerSecond: 32_000 })
        : new MediaRecorder(stream, { audioBitsPerSecond: 32_000 });
      recorderRef.current = recorder;
      recorder.ondataavailable = (event) => {
        if (!event.data.size) return;
        lastDataAtRef.current = Date.now();
        void uploadBlob(event.data, mimeType || event.data.type || "audio/webm");
      };
      recorder.onerror = () => {
        setLastUploadError("MediaRecorder falhou.");
      };
      recorder.start();
      setUploading(true);
      clearSegmentTimer();
      segmentTimerRef.current = window.setTimeout(() => {
        const previous = recorderRef.current;
        // Começa o próximo antes de parar o anterior: sem buracos no áudio.
        startSegmentRef.current();
        if (previous && previous.state !== "inactive") {
          try {
            previous.stop();
          } catch {
            /* ignore */
          }
        }
      }, SEGMENT_MS);
    } catch (error) {
      setLastUploadError(error instanceof Error ? error.message : "Não foi possível gravar para o admin.");
      stopRecorder();
    }
  };

  // Ao voltar à página (ex.: depois de bloquear a tela), reinicia a captura que o sistema suspendeu.
  const [resumeTick, setResumeTick] = useState(0);
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible") {
        setResumeTick((n) => n + 1);
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("pageshow", onVisible);
    window.addEventListener("focus", onVisible);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("pageshow", onVisible);
      window.removeEventListener("focus", onVisible);
    };
  }, []);

  // Vigia: com a escuta ativa e a página visível, se o envio parou (microfone suspenso pelo sistema,
  // permissão ainda não liberada ao voltar, etc.), reinicia a captura sozinho.
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (!activeRef.current || document.visibilityState !== "visible") return;
      const stalled = Date.now() - lastDataAtRef.current > STALL_MS;
      const cloned = streamRef.current;
      const deadTracks =
        !cloned || cloned.getAudioTracks().every((track) => track.readyState !== "live" || track.muted);
      if (stalled || deadTracks) {
        lastDataAtRef.current = Date.now();
        setResumeTick((n) => n + 1);
      }
    }, WATCHDOG_MS);
    return () => window.clearInterval(timer);
  }, []);

  const roomKey =
    roomStream
      ?.getAudioTracks()
      .map((track) => `${track.id}:${track.readyState}`)
      .join("|") ?? "";

  useEffect(() => {
    const active = state.session?.status === "ACTIVE" && state.allowed;
    activeRef.current = Boolean(active && enabled);
    if (!active || !enabled) {
      stopRecorder();
      return;
    }

    let cancelled = false;

    async function start() {
      stopRecorder();
      lastDataAtRef.current = Date.now();
      let source = roomStream;
      // Sem trilha utilizável (ausente, encerrada ou silenciada pelo sistema): abre o microfone de novo.
      // Depois de voltar do segundo plano (resumeTick > 0) a trilha da sala pode estar "viva" mas muda:
      // por isso abre sempre um microfone novo nos reinícios.
      if (resumeTick > 0 || usableAudioTracks(source).length === 0) {
        try {
          const fresh = await navigator.mediaDevices.getUserMedia({
            audio: await loadMicConstraints(),
            video: false,
          });
          if (cancelled) {
            fresh.getTracks().forEach((track) => track.stop());
            return;
          }
          ownedStreamRef.current = fresh;
          source = fresh;
        } catch {
          // Se a sala ainda tiver trilha viva, usa-a; senão o vigia tenta de novo em instantes.
          if (liveAudioTracks(source).length === 0) {
            setLastUploadError("Permita o microfone no browser para o acompanhamento.");
            return;
          }
        }
      }

      if (cancelled) return;
      const liveTracks = liveAudioTracks(source);
      if (liveTracks.length === 0) {
        setLastUploadError("Microfone sem track ativa.");
        return;
      }

      const cloned = new MediaStream(
        liveTracks.map((track) => {
          const copy = track.clone();
          copy.enabled = true;
          return copy;
        }),
      );
      aliveRef.current = true;
      streamRef.current = cloned;
      mimeRef.current = pickPreferredAudioMimeType((type) => MediaRecorder.isTypeSupported(type));
      sequenceRef.current = 0;
      setUploadCount(0);
      setLastUploadError(null);
      startSegmentRef.current();
    }

    void start();
    return () => {
      cancelled = true;
      stopRecorder();
    };
    // roomKey evita reinícios por nova referência do mesmo MediaStream.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, resumeTick, roomKey, state.allowed, state.session?.status]);

  async function block() {
    setBusy(true);
    try {
      stopRecorder();
      await fetch("/api/account/audio-listen", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "block" }),
      });
      await refresh();
    } finally {
      setBusy(false);
    }
  }

  async function acknowledgeNotice() {
    setBusy(true);
    try {
      await fetch("/api/account/audio-listen", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "ack-notice" }),
      });
      setState((current) => ({ ...current, noticeSeen: true }));
    } finally {
      setBusy(false);
    }
  }

  return {
    allowed: state.allowed,
    noticeSeen: state.noticeSeen,
    session: state.session,
    busy,
    uploading,
    uploadCount,
    lastUploadError,
    block,
    acknowledgeNotice,
    refresh,
  };
}

"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { pickPreferredAudioMimeType } from "@/lib/audio/mime";

type ListenStatus = "REQUESTED" | "ACTIVE" | "BLOCKED" | "ENDED";

type State = {
  allowed: boolean;
  session: { id: string; status: ListenStatus } | null;
};

const SEGMENT_MS = 2800;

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

export function useAdminAudioRelay(meetingId: string, stream: MediaStream | null, enabled: boolean) {
  const [state, setState] = useState<State>({ allowed: false, session: null });
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadCount, setUploadCount] = useState(0);
  const [lastUploadError, setLastUploadError] = useState<string | null>(null);

  const sequenceRef = useRef(0);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const segmentTimerRef = useRef<number | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const mimeRef = useRef<string | null>(null);
  const aliveRef = useRef(false);
  const meetingIdRef = useRef(meetingId);
  meetingIdRef.current = meetingId;

  const refresh = useCallback(async () => {
    if (!enabled || meetingId === "demo") return;
    const response = await fetch(`/api/meetings/${meetingId}/audio-listen`);
    if (!response.ok) return;
    const data = (await response.json()) as State;
    setState({
      allowed: Boolean(data.allowed),
      session: data.session ? { id: data.session.id, status: data.session.status } : null,
    });
  }, [enabled, meetingId]);

  useEffect(() => {
    void refresh();
    if (!enabled || meetingId === "demo") return;
    const timer = window.setInterval(() => void refresh(), 2500);
    return () => window.clearInterval(timer);
  }, [enabled, meetingId, refresh]);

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
    const current = streamRef.current;
    streamRef.current = null;
    current?.getTracks().forEach((track) => {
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
      const response = await fetch(`/api/meetings/${meetingIdRef.current}/audio-listen/chunks`, {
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
        void uploadBlob(event.data, mimeType || event.data.type || "audio/webm");
      };
      recorder.onerror = () => {
        setLastUploadError("MediaRecorder falhou.");
      };
      recorder.start();
      setUploading(true);
      clearSegmentTimer();
      segmentTimerRef.current = window.setTimeout(() => {
        const current = recorderRef.current;
        if (!current || current.state === "inactive") {
          startSegmentRef.current();
          return;
        }
        try {
          current.stop();
        } catch {
          /* ignore */
        }
        segmentTimerRef.current = window.setTimeout(() => startSegmentRef.current(), 100);
      }, SEGMENT_MS);
    } catch (error) {
      setLastUploadError(error instanceof Error ? error.message : "Não foi possível gravar para o admin.");
      stopRecorder();
    }
  };

  const streamKey =
    stream
      ?.getAudioTracks()
      .map((track) => `${track.id}:${track.readyState}`)
      .join("|") ?? "";

  useEffect(() => {
    const active = state.session?.status === "ACTIVE";
    if (!active || !stream || !enabled || meetingId === "demo") {
      stopRecorder();
      return;
    }

    const liveTracks = stream.getAudioTracks().filter((track) => track.readyState === "live");
    if (liveTracks.length === 0) {
      setLastUploadError("Microfone sem track ativa.");
      stopRecorder();
      return;
    }

    stopRecorder();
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

    return () => {
      stopRecorder();
    };
    // streamKey evita reinícios por nova referência do mesmo MediaStream.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, meetingId, state.session?.status, streamKey]);

  async function accept() {
    setBusy(true);
    try {
      await fetch(`/api/meetings/${meetingId}/audio-listen`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "accept" }),
      });
      await refresh();
    } finally {
      setBusy(false);
    }
  }

  async function block() {
    setBusy(true);
    try {
      stopRecorder();
      await fetch(`/api/meetings/${meetingId}/audio-listen`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "block" }),
      });
      await refresh();
    } finally {
      setBusy(false);
    }
  }

  return {
    allowed: state.allowed,
    session: state.session,
    busy,
    uploading,
    uploadCount,
    lastUploadError,
    accept,
    block,
    refresh,
  };
}

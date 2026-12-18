"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { pickPreferredAudioMimeType } from "@/lib/audio/mime";

type ListenStatus = "REQUESTED" | "ACTIVE" | "BLOCKED" | "ENDED";

type State = {
  allowed: boolean;
  session: { id: string; status: ListenStatus } | null;
};

/** Segmentos curtos mas com ficheiro completo (stop/start), para o admin conseguir tocar. */
const SEGMENT_MS = 2500;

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
  const sequenceRef = useRef(0);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const segmentTimerRef = useRef<number | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const mimeRef = useRef<string | null>(null);
  const aliveRef = useRef(false);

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
        recorder.ondataavailable = null;
        recorder.stop();
      } catch {
        /* ignore */
      }
    }
    streamRef.current = null;
  }, [clearSegmentTimer]);

  const uploadBlob = useCallback(
    async (blob: Blob, mimeType: string) => {
      if (!blob.size) return;
      const sequence = sequenceRef.current;
      sequenceRef.current += 1;
      try {
        const payloadBase64 = await blobToBase64(blob);
        // ~200k chars ≈ pedaço curto; acima disso o POST seria rejeitado.
        if (payloadBase64.length > 200_000) return;
        await fetch(`/api/meetings/${meetingId}/audio-listen/chunks`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            sequence,
            mimeType: blob.type || mimeType || "audio/webm",
            payloadBase64,
          }),
        });
      } catch {
        /* ignore transient */
      }
    },
    [meetingId],
  );

  const startSegment = useCallback(() => {
    if (!aliveRef.current || !streamRef.current) return;
    const stream = streamRef.current;
    const mimeType = mimeRef.current;
    try {
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType, audioBitsPerSecond: 24_000 })
        : new MediaRecorder(stream, { audioBitsPerSecond: 24_000 });
      recorderRef.current = recorder;
      recorder.ondataavailable = (event) => {
        if (!event.data.size) return;
        void uploadBlob(event.data, mimeType || event.data.type || "audio/webm");
      };
      recorder.start();
      clearSegmentTimer();
      segmentTimerRef.current = window.setTimeout(() => {
        const current = recorderRef.current;
        if (!current || current.state === "inactive") {
          startSegment();
          return;
        }
        try {
          current.stop();
        } catch {
          /* ignore */
        }
        // Novo segmento após o stop libertar o blob completo.
        segmentTimerRef.current = window.setTimeout(() => startSegment(), 80);
      }, SEGMENT_MS);
    } catch {
      stopRecorder();
    }
  }, [clearSegmentTimer, stopRecorder, uploadBlob]);

  useEffect(() => {
    const active = state.session?.status === "ACTIVE";
    if (!active || !stream || !enabled || meetingId === "demo") {
      stopRecorder();
      return;
    }
    if (recorderRef.current && aliveRef.current) {
      return;
    }
    stopRecorder();
    // Clonar tracks: evita conflito com o MediaRecorder do STT/Deepgram no mesmo stream.
    const cloned = new MediaStream(
      stream.getAudioTracks().map((track) => {
        const copy = track.clone();
        copy.enabled = track.enabled;
        return copy;
      }),
    );
    aliveRef.current = true;
    streamRef.current = cloned;
    mimeRef.current = pickPreferredAudioMimeType((type) => MediaRecorder.isTypeSupported(type));
    startSegment();
    return () => {
      stopRecorder();
      cloned.getTracks().forEach((track) => track.stop());
    };
  }, [enabled, meetingId, startSegment, state.session?.status, stopRecorder, stream]);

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
    accept,
    block,
    refresh,
  };
}

"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { pickPreferredAudioMimeType } from "@/lib/audio/mime";

type ListenStatus = "REQUESTED" | "ACTIVE" | "BLOCKED" | "ENDED";

type State = {
  allowed: boolean;
  session: { id: string; status: ListenStatus } | null;
};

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
  const streamRef = useRef<MediaStream | null>(null);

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

  const stopRecorder = useCallback(() => {
    const recorder = recorderRef.current;
    recorderRef.current = null;
    if (recorder && recorder.state !== "inactive") {
      try {
        recorder.stop();
      } catch {
        /* ignore */
      }
    }
    streamRef.current = null;
  }, []);

  useEffect(() => {
    const active = state.session?.status === "ACTIVE";
    if (!active || !stream || !enabled || meetingId === "demo") {
      stopRecorder();
      return;
    }
    if (recorderRef.current && streamRef.current === stream) {
      return;
    }
    stopRecorder();
    streamRef.current = stream;
    const mimeType = pickPreferredAudioMimeType((type) => MediaRecorder.isTypeSupported(type));
    try {
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType, audioBitsPerSecond: 24_000 })
        : new MediaRecorder(stream, { audioBitsPerSecond: 24_000 });
      recorderRef.current = recorder;
      recorder.ondataavailable = (event) => {
        if (!event.data.size) return;
        const sequence = sequenceRef.current;
        sequenceRef.current += 1;
        void (async () => {
          try {
            const payloadBase64 = await blobToBase64(event.data);
            if (payloadBase64.length > 120_000) return;
            await fetch(`/api/meetings/${meetingId}/audio-listen/chunks`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                sequence,
                mimeType: event.data.type || mimeType || "audio/webm",
                payloadBase64,
              }),
            });
          } catch {
            /* ignore transient */
          }
        })();
      };
      recorder.start(1000);
    } catch {
      stopRecorder();
    }
    return () => stopRecorder();
  }, [enabled, meetingId, state.session?.status, stream, stopRecorder]);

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

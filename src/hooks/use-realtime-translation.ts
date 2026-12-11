"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import {
  connectTranslationSession,
  type LiveTranslationSession,
} from "@/lib/ai/webrtc-translation";
import { toRealtimeOutputLanguage } from "@/lib/ai/languages";
import type { TranscriptSegment, TranslationMode } from "@/types/meeting";

const SILENCE_FLUSH_MS = 2000;

type LiveBuffers = {
  input: string;
  output: string;
  startedAt: number;
  direction: "a_to_b" | "b_to_a" | "fixed" | "uncertain";
};

export type RealtimeStatus =
  | "idle"
  | "connecting"
  | "live"
  | "paused"
  | "unavailable"
  | "error";

type Options = {
  meetingId: string;
  mode: TranslationMode;
  languageA: string;
  languageB: string;
  translationEnabled: boolean;
  muted: boolean;
};

async function fetchSecret(meetingId: string, outputLanguage: string) {
  const response = await fetch(`/api/meetings/${meetingId}/realtime/translation-secret`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ outputLanguage }),
  });
  const data = (await response.json()) as {
    error?: string;
    code?: string;
    clientSecret?: string;
    callsUrl?: string;
    outputLanguage?: string;
    sessionId?: string;
  };
  if (!response.ok || !data.clientSecret || !data.callsUrl || !data.outputLanguage || !data.sessionId) {
    const error = new Error(data.error ?? "Não foi possível obter credencial efêmera.") as Error & {
      code?: string;
    };
    error.code = data.code;
    throw error;
  }
  return {
    clientSecret: data.clientSecret,
    callsUrl: data.callsUrl,
    outputLanguage: data.outputLanguage,
    sessionId: data.sessionId,
  };
}

async function persistSegment(meetingId: string, segment: TranscriptSegment) {
  await fetch(`/api/meetings/${meetingId}/segments`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      sequence: segment.sequence,
      sourceText: segment.sourceText,
      translatedText: segment.translatedText,
      sourceLanguage: segment.sourceLanguage,
      targetLanguage: segment.targetLanguage,
      languageDetectionConfidence: segment.confidence,
      speakerLabel: segment.speakerLabel,
      startMs: null,
      endMs: null,
      isFinal: true,
      uncertain: segment.uncertain,
    }),
  });
}

function emptyBuffers(mode: TranslationMode): LiveBuffers {
  return {
    input: "",
    output: "",
    startedAt: 0,
    direction: mode === "FIXED" ? "fixed" : "uncertain",
  };
}

export function useRealtimeTranslation(options: Options) {
  const [status, setStatus] = useState<RealtimeStatus>("idle");
  const [error, setError] = useState<string | null>(null);
  const [partial, setPartial] = useState<{ source: string; translation: string }>({
    source: "",
    translation: "",
  });
  const [segments, setSegments] = useState<TranscriptSegment[]>([]);
  const sessionsRef = useRef<LiveTranslationSession[]>([]);
  const buffersRef = useRef<LiveBuffers>(emptyBuffers(options.mode));
  const sequenceRef = useRef(0);
  const flushTimerRef = useRef<number | null>(null);
  const connectingRef = useRef(false);

  const clearFlushTimer = useCallback(() => {
    if (flushTimerRef.current !== null) {
      window.clearTimeout(flushTimerRef.current);
      flushTimerRef.current = null;
    }
  }, []);

  const flushBuffers = useCallback(
    async (reason: "silence" | "pause" | "stop") => {
      clearFlushTimer();
      const buffer = buffersRef.current;
      const sourceText = buffer.input.trim();
      const translatedText = buffer.output.trim();
      if (!sourceText && !translatedText) {
        return;
      }

      let sourceLanguage = options.languageA;
      let targetLanguage = options.languageB;
      let uncertain = false;
      let confidence: number | null = 0.7;

      if (options.mode === "FIXED") {
        sourceLanguage = options.languageA;
        targetLanguage = options.languageB;
      } else if (buffer.direction === "a_to_b") {
        sourceLanguage = options.languageA;
        targetLanguage = options.languageB;
      } else if (buffer.direction === "b_to_a") {
        sourceLanguage = options.languageB;
        targetLanguage = options.languageA;
      } else {
        uncertain = true;
        confidence = null;
        sourceLanguage = options.languageA;
        targetLanguage = options.languageB;
      }

      if (!translatedText && sourceText) {
        uncertain = true;
        confidence = null;
      }

      const segment: TranscriptSegment = {
        id: `live-${sequenceRef.current}`,
        sequence: sequenceRef.current,
        speakerLabel: "Locutor 1",
        sourceLanguage,
        targetLanguage,
        sourceText: sourceText || "(sem texto de origem neste trecho)",
        translatedText: uncertain && !translatedText ? "" : translatedText,
        confidence,
        uncertain,
        partial: false,
        startLabel: reason === "stop" ? "fim" : "trecho",
      };

      sequenceRef.current += 1;
      buffersRef.current = emptyBuffers(options.mode);
      buffersRef.current.startedAt = Date.now();
      setPartial({ source: "", translation: "" });
      setSegments((current) => [...current, segment]);

      if (options.meetingId !== "demo") {
        void persistSegment(options.meetingId, segment).catch(() => undefined);
      }
    },
    [clearFlushTimer, options.languageA, options.languageB, options.meetingId, options.mode],
  );

  const scheduleFlush = useCallback(() => {
    clearFlushTimer();
    flushTimerRef.current = window.setTimeout(() => {
      void flushBuffers("silence");
    }, SILENCE_FLUSH_MS);
  }, [clearFlushTimer, flushBuffers]);

  const handleInputDelta = useCallback(
    (delta: string, sessionKey: string) => {
      buffersRef.current.input += delta;
      if (options.mode === "BIDIRECTIONAL" && buffersRef.current.direction === "uncertain") {
        buffersRef.current.direction = sessionKey === "a_to_b" ? "a_to_b" : "b_to_a";
      }
      setPartial({
        source: buffersRef.current.input,
        translation: buffersRef.current.output,
      });
      scheduleFlush();
    },
    [options.mode, scheduleFlush],
  );

  const handleOutputDelta = useCallback(
    (delta: string, sessionKey: string) => {
      buffersRef.current.output += delta;
      if (options.mode === "BIDIRECTIONAL") {
        buffersRef.current.direction = sessionKey === "a_to_b" ? "a_to_b" : "b_to_a";
      } else {
        buffersRef.current.direction = "fixed";
      }
      setPartial({
        source: buffersRef.current.input,
        translation: buffersRef.current.output,
      });
      scheduleFlush();
    },
    [options.mode, scheduleFlush],
  );

  const disconnect = useCallback(async () => {
    clearFlushTimer();
    await flushBuffers("stop");
    sessionsRef.current.forEach((session) => session.close());
    sessionsRef.current = [];
    setStatus((current) => (current === "error" || current === "unavailable" ? current : "idle"));
  }, [clearFlushTimer, flushBuffers]);

  const connect = useCallback(
    async (stream: MediaStream) => {
      if (!options.translationEnabled || connectingRef.current) {
        return;
      }

      if (sessionsRef.current.length > 0) {
        sessionsRef.current.forEach((session) => session.close());
        sessionsRef.current = [];
      }

      const outB = toRealtimeOutputLanguage(options.languageB);
      const outA = toRealtimeOutputLanguage(options.languageA);
      if (!outB || (options.mode === "BIDIRECTIONAL" && !outA)) {
        setStatus("unavailable");
        setError("Um dos idiomas escolhidos não é saída suportada pelo gpt-realtime-translate.");
        return;
      }

      connectingRef.current = true;
      setStatus("connecting");
      setError(null);
      buffersRef.current = emptyBuffers(options.mode);
      buffersRef.current.startedAt = Date.now();

      try {
        const sessions: LiveTranslationSession[] = [];
        const events = {
          onInputDelta: handleInputDelta,
          onOutputDelta: handleOutputDelta,
          onError: (message: string) => {
            setError(message);
            setStatus("error");
          },
        };

        if (options.mode === "FIXED") {
          const secret = await fetchSecret(options.meetingId, outB);
          sessions.push(
            await connectTranslationSession({
              key: "fixed",
              secret,
              stream,
              events,
            }),
          );
        } else {
          const [secretAb, secretBa] = await Promise.all([
            fetchSecret(options.meetingId, outB),
            fetchSecret(options.meetingId, outA!),
          ]);
          sessions.push(
            await connectTranslationSession({
              key: "a_to_b",
              secret: secretAb,
              stream,
              events,
            }),
            await connectTranslationSession({
              key: "b_to_a",
              secret: secretBa,
              stream,
              events,
            }),
          );
        }

        sessionsRef.current = sessions;
        sessions.forEach((session) => session.setTrackEnabled(!options.muted));
        setStatus("live");
      } catch (cause) {
        const code =
          cause && typeof cause === "object" && "code" in cause
            ? String((cause as { code?: string }).code)
            : "";
        if (code === "OPENAI_NOT_CONFIGURED") {
          setStatus("unavailable");
          setError(
            cause instanceof Error
              ? cause.message
              : "OPENAI_API_KEY ausente. A captura local segue sem tradução.",
          );
        } else {
          setStatus("error");
          setError(cause instanceof Error ? cause.message : "Falha ao conectar o Realtime.");
        }
        sessionsRef.current.forEach((session) => session.close());
        sessionsRef.current = [];
      } finally {
        connectingRef.current = false;
      }
    },
    [
      handleInputDelta,
      handleOutputDelta,
      options.languageA,
      options.languageB,
      options.meetingId,
      options.mode,
      options.muted,
      options.translationEnabled,
    ],
  );

  useEffect(() => {
    sessionsRef.current.forEach((session) => session.setTrackEnabled(!options.muted));
  }, [options.muted]);

  useEffect(() => {
    return () => {
      clearFlushTimer();
      sessionsRef.current.forEach((session) => session.close());
      sessionsRef.current = [];
    };
  }, [clearFlushTimer]);

  const pauseRealtime = useCallback(async () => {
    sessionsRef.current.forEach((session) => session.setTrackEnabled(false));
    await flushBuffers("pause");
    setStatus((current) =>
      current === "unavailable" || current === "error" ? current : "paused",
    );
  }, [flushBuffers]);

  const resumeRealtime = useCallback(() => {
    sessionsRef.current.forEach((session) => session.setTrackEnabled(!options.muted));
    setStatus((current) => {
      if (current === "unavailable" || current === "error") {
        return current;
      }
      return sessionsRef.current.length > 0 ? "live" : "idle";
    });
  }, [options.muted]);

  return {
    status,
    error,
    partial,
    segments,
    connect,
    pauseRealtime,
    resumeRealtime,
    disconnect,
  };
}

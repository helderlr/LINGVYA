"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import {
  bidirectionalPartial,
  chooseBidirectionalTurn,
  emptyBidirectionalBuffers,
  sessionTurn,
  takeCompletedBidirectionalTurn,
  type BidirectionalBuffers,
} from "@/lib/ai/bidirectional-turn";
import {
  connectTranslationSession,
  type LiveTranslationSession,
} from "@/lib/ai/webrtc-translation";
import { toRealtimeOutputLanguage } from "@/lib/ai/languages";
import type { TranscriptSegment, TranslationMode } from "@/types/meeting";

/** Fecha o balão parcial mais cedo (antes: 2s) para leitura frase a frase. */
const SILENCE_FLUSH_MS = 900;
/** Espera a tradução chegar depois da transcrição, sem cortar a frase no meio. */
const BIDIRECTIONAL_SILENCE_FLUSH_MS = 1100;
const BIDIRECTIONAL_TRANSLATION_WAIT_MS = 1400;
const BIDIRECTIONAL_MAX_CHARS = 150;
/** Segmentos completos (stop/start), não timeslice — evita WebM corrupto no Deepgram/mobile. */
const STT_SEGMENT_MS = 3000;

const SENTENCE_END = /[.!?…。！？]["'”’)\]»]*\s*$/u;

function shouldFlushPhrase(buffer: LiveBuffers): boolean {
  const input = buffer.input.trim();
  const output = buffer.output.trim();
  if (output.length >= 8 && SENTENCE_END.test(output)) {
    return true;
  }
  if (input.length >= 12 && SENTENCE_END.test(input) && output.length >= 3) {
    return true;
  }
  // Evita um único balão gigante se a API não mandar pontuação.
  if (input.length + output.length >= 220) {
    return true;
  }
  return false;
}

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
  /** Se false, silencia a voz traduzida da OpenAI (WebRTC). */
  playTranslationAudio?: boolean;
};

type Pipeline = {
  engine: "openai-webrtc" | "chunked-stt";
  transcriptionName: string;
  translationNote: string | null;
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

async function fetchPipeline(
  meetingId: string,
  translationEnabled: boolean,
  languageB: string,
): Promise<Pipeline> {
  const qs = new URLSearchParams({
    translate: translationEnabled ? "1" : "0",
    to: languageB,
  });
  const response = await fetch(`/api/meetings/${meetingId}/live/session?${qs}`);
  const data = (await response.json()) as Pipeline & { error?: string; code?: string };
  if (!response.ok) {
    const error = new Error(data.error ?? "Não foi possível resolver o provedor.") as Error & {
      code?: string;
    };
    error.code = data.code;
    throw error;
  }
  return data;
}

async function persistSegment(meetingId: string, segment: TranscriptSegment) {
  let lastError = "Não foi possível salvar o trecho da reunião.";
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const response = await fetch(`/api/meetings/${meetingId}/segments`, {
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
    if (response.ok) {
      return;
    }
    const data = (await response.json().catch(() => null)) as { error?: string } | null;
    lastError = data?.error ?? lastError;
  }
  throw new Error(lastError);
}

const SENTENCE_DONE = /[.!?…]["'”’)\]»]*\s*$/u;

function endsSentence(text: string) {
  return SENTENCE_DONE.test(text.trim());
}

function emptyBuffers(mode: TranslationMode): LiveBuffers {
  return {
    input: "",
    output: "",
    startedAt: 0,
    direction: mode === "FIXED" ? "fixed" : "uncertain",
  };
}

function pickRecorderMime(): string | undefined {
  const candidates = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"];
  if (typeof MediaRecorder === "undefined") {
    return undefined;
  }
  return candidates.find((item) => MediaRecorder.isTypeSupported(item));
}

export function useRealtimeTranslation(options: Options) {
  const [status, setStatus] = useState<RealtimeStatus>("idle");
  const [error, setError] = useState<string | null>(null);
  const [providerName, setProviderName] = useState<string | null>(null);
  const [partial, setPartial] = useState<{ source: string; translation: string }>({
    source: "",
    translation: "",
  });
  const [segments, setSegments] = useState<TranscriptSegment[]>([]);
  const sessionsRef = useRef<LiveTranslationSession[]>([]);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const segmentTimerRef = useRef<number | null>(null);
  const recorderAliveRef = useRef(false);
  const mimeRef = useRef<string | undefined>(undefined);
  const streamRef = useRef<MediaStream | null>(null);
  const buffersRef = useRef<LiveBuffers>(emptyBuffers(options.mode));
  const bidirectionalRef = useRef<BidirectionalBuffers>(emptyBidirectionalBuffers());
  const playTranslationAudioRef = useRef(options.playTranslationAudio === true);
  const lastSegmentRef = useRef<TranscriptSegment | null>(null);
  const segmentsRef = useRef<TranscriptSegment[]>([]);
  const lastFlushAtRef = useRef(0);
  const translationWaitRef = useRef(false);
  const sequenceRef = useRef(0);
  const flushTimerRef = useRef<number | null>(null);
  const flushBuffersRef = useRef<(reason: "silence" | "pause" | "stop") => Promise<void>>(async () => undefined);
  const sentenceFlushingRef = useRef(false);
  const sentenceFlushAgainRef = useRef(false);
  const flushCompletedSentencesRef = useRef<() => Promise<void>>(async () => undefined);
  const connectingRef = useRef(false);
  const engineRef = useRef<Pipeline["engine"] | null>(null);
  const sendQueueRef = useRef(Promise.resolve());

  const clearFlushTimer = useCallback(() => {
    if (flushTimerRef.current !== null) {
      window.clearTimeout(flushTimerRef.current);
      flushTimerRef.current = null;
    }
  }, []);

  const commitBidirectionalTurn = useCallback(
    async (chosen: ReturnType<typeof chooseBidirectionalTurn>, reason: "silence" | "pause" | "stop") => {
      const segment: TranscriptSegment = {
        id: `live-${sequenceRef.current}`,
        sequence: sequenceRef.current,
        speakerLabel: "Locutor 1",
        sourceLanguage: chosen.sourceLanguage,
        targetLanguage: chosen.targetLanguage,
        sourceText: chosen.sourceText || "(sem texto de origem neste trecho)",
        translatedText: chosen.translatedText,
        confidence: chosen.uncertain ? null : 0.7,
        uncertain: chosen.uncertain,
        partial: false,
        startLabel: reason === "stop" ? "fim" : "trecho",
      };
      sequenceRef.current += 1;
      lastSegmentRef.current = segment;
      lastFlushAtRef.current = Date.now();
      segmentsRef.current = [...segmentsRef.current, segment];
      setSegments(segmentsRef.current);
      if (options.meetingId !== "demo") {
        try {
          await persistSegment(options.meetingId, segment);
        } catch (cause) {
          setError(cause instanceof Error ? cause.message : "Não foi possível salvar o trecho.");
        }
      }
    },
    [options.meetingId],
  );

  const flushCompletedSentences = useCallback(async () => {
    if (options.mode !== "BIDIRECTIONAL") {
      return;
    }
    if (sentenceFlushingRef.current) {
      sentenceFlushAgainRef.current = true;
      return;
    }
    sentenceFlushingRef.current = true;
    try {
      let guard = 0;
      while (guard < 12) {
        guard += 1;
        const taken = takeCompletedBidirectionalTurn(
          bidirectionalRef.current,
          options.languageA,
          options.languageB,
        );
        if (!taken) break;
        bidirectionalRef.current = taken.rest;
        await commitBidirectionalTurn(taken.turn, "silence");
      }
      const partial = bidirectionalPartial(bidirectionalRef.current, options.languageA, options.languageB);
      setPartial(partial);
    } finally {
      sentenceFlushingRef.current = false;
      if (sentenceFlushAgainRef.current) {
        sentenceFlushAgainRef.current = false;
        await flushCompletedSentencesRef.current();
      }
    }
  }, [commitBidirectionalTurn, options.languageA, options.languageB, options.mode]);

  useEffect(() => {
    flushCompletedSentencesRef.current = flushCompletedSentences;
  }, [flushCompletedSentences]);

  const flushBuffers = useCallback(
    async (reason: "silence" | "pause" | "stop") => {
      clearFlushTimer();
      if (options.mode === "BIDIRECTIONAL") {
        await flushCompletedSentences();
        const chosen = chooseBidirectionalTurn(bidirectionalRef.current, options.languageA, options.languageB);
        if (!chosen.sourceText && !chosen.translatedText) {
          return;
        }
        // A tradução chega depois da transcrição. Espera mais um pouco antes de fechar só com o original.
        if (
          reason === "silence" &&
          chosen.sourceText &&
          !chosen.translatedText &&
          !translationWaitRef.current
        ) {
          translationWaitRef.current = true;
          flushTimerRef.current = window.setTimeout(() => {
            void flushBuffersRef.current("silence");
          }, BIDIRECTIONAL_TRANSLATION_WAIT_MS);
          return;
        }
        translationWaitRef.current = false;

        const replaceSegment = async (next: TranscriptSegment) => {
          lastSegmentRef.current = next;
          lastFlushAtRef.current = Date.now();
          segmentsRef.current = segmentsRef.current.map((item) => (item.id === next.id ? next : item));
          bidirectionalRef.current = emptyBidirectionalBuffers();
          setPartial({ source: "", translation: "" });
          setSegments(segmentsRef.current);
          if (options.meetingId !== "demo") {
            try {
              await persistSegment(options.meetingId, next);
            } catch (cause) {
              setError(cause instanceof Error ? cause.message : "Não foi possível salvar o trecho.");
            }
          }
        };

        // A tradução atrasada completa o balão que já tem o original, em vez de criar outro trecho.
        if (!chosen.sourceText && chosen.translatedText) {
          const missing = [...segmentsRef.current]
            .reverse()
            .find(
              (item) =>
                item.sourceText &&
                item.sourceText !== "(sem texto de origem neste trecho)" &&
                !item.translatedText.trim(),
            );
          if (missing) {
            await replaceSegment({
              ...missing,
              translatedText: chosen.translatedText,
              uncertain: false,
              confidence: 0.7,
            });
            return;
          }
          const previous = lastSegmentRef.current;
          const recent = previous && Date.now() - lastFlushAtRef.current < 5000;
          if (previous && recent && previous.translatedText && !endsSentence(previous.translatedText)) {
            await replaceSegment({
              ...previous,
              translatedText: `${previous.translatedText} ${chosen.translatedText}`.trim(),
              uncertain: false,
              confidence: 0.7,
            });
            return;
          }
          // Ainda não há original para este pedaço: segura o texto até a transcrição chegar.
          if (reason !== "stop") {
            return;
          }
        }

        const previous = lastSegmentRef.current;
        const recent = previous && Date.now() - lastFlushAtRef.current < 4000;
        if (
          previous &&
          recent &&
          chosen.sourceText &&
          !endsSentence(previous.sourceText) &&
          chosen.sourceText.length < 48
        ) {
          await replaceSegment({
            ...previous,
            sourceText: `${previous.sourceText} ${chosen.sourceText}`.trim(),
            translatedText: `${previous.translatedText} ${chosen.translatedText}`.trim(),
            uncertain: !`${previous.translatedText} ${chosen.translatedText}`.trim(),
          });
          return;
        }

        if (!chosen.sourceText && !chosen.translatedText) {
          return;
        }

        const segment: TranscriptSegment = {
          id: `live-${sequenceRef.current}`,
          sequence: sequenceRef.current,
          speakerLabel: "Locutor 1",
          sourceLanguage: chosen.sourceLanguage,
          targetLanguage: chosen.targetLanguage,
          sourceText: chosen.sourceText || "(sem texto de origem neste trecho)",
          translatedText: chosen.translatedText,
          confidence: chosen.uncertain ? null : 0.7,
          uncertain: chosen.uncertain,
          partial: false,
          startLabel: reason === "stop" ? "fim" : "trecho",
        };
        sequenceRef.current += 1;
        lastSegmentRef.current = segment;
        lastFlushAtRef.current = Date.now();
        segmentsRef.current = [...segmentsRef.current, segment];
        bidirectionalRef.current = emptyBidirectionalBuffers();
        bidirectionalRef.current.startedAt = Date.now();
        setPartial({ source: "", translation: "" });
        setSegments(segmentsRef.current);
        if (options.meetingId !== "demo") {
          try {
            await persistSegment(options.meetingId, segment);
          } catch (cause) {
            setError(cause instanceof Error ? cause.message : "Não foi possível salvar o trecho.");
          }
        }
        return;
      }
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
      segmentsRef.current = [...segmentsRef.current, segment];
      setSegments(segmentsRef.current);

      if (options.meetingId !== "demo") {
        try {
          await persistSegment(options.meetingId, segment);
        } catch (cause) {
          setError(cause instanceof Error ? cause.message : "Não foi possível salvar o trecho.");
        }
      }
    },
    [clearFlushTimer, flushCompletedSentences, options.languageA, options.languageB, options.meetingId, options.mode],
  );

  useEffect(() => {
    flushBuffersRef.current = flushBuffers;
  }, [flushBuffers]);

  const pushChunkSegment = useCallback(
    (input: {
      sourceText: string;
      translatedText: string;
      language?: string | null;
      speakerLabel?: string | null;
      confidence?: number | null;
    }) => {
      if (!input.sourceText && !input.translatedText) {
        return;
      }
      const segment: TranscriptSegment = {
        id: `live-${sequenceRef.current}`,
        sequence: sequenceRef.current,
        speakerLabel: input.speakerLabel || "Locutor 1",
        sourceLanguage: input.language || options.languageA,
        targetLanguage: options.languageB,
        sourceText: input.sourceText || "(sem texto de origem neste trecho)",
        translatedText: input.translatedText,
        confidence: input.confidence ?? 0.7,
        uncertain: !input.translatedText && options.translationEnabled,
        partial: false,
        startLabel: "trecho",
      };
      sequenceRef.current += 1;
      setPartial({ source: "", translation: "" });
      segmentsRef.current = [...segmentsRef.current, segment];
      setSegments(segmentsRef.current);
      if (options.meetingId !== "demo") {
        void persistSegment(options.meetingId, segment).catch((cause: unknown) => {
          setError(cause instanceof Error ? cause.message : "Não foi possível salvar o trecho.");
        });
      }
    },
    [options.languageA, options.languageB, options.meetingId, options.translationEnabled],
  );

  const scheduleFlush = useCallback(() => {
    clearFlushTimer();
    flushTimerRef.current = window.setTimeout(() => {
      void flushBuffers("silence");
    }, options.mode === "BIDIRECTIONAL" ? BIDIRECTIONAL_SILENCE_FLUSH_MS : SILENCE_FLUSH_MS);
  }, [clearFlushTimer, flushBuffers, options.mode]);

  const handleInputDelta = useCallback(
    (delta: string, sessionKey: string) => {
      if (options.mode === "BIDIRECTIONAL") {
        sessionTurn(bidirectionalRef.current, sessionKey).input += delta;
        const partial = bidirectionalPartial(bidirectionalRef.current, options.languageA, options.languageB);
        setPartial(partial);
        void flushCompletedSentences().then(() => {
          const rest = bidirectionalPartial(bidirectionalRef.current, options.languageA, options.languageB);
          if (rest.source.length >= BIDIRECTIONAL_MAX_CHARS && rest.translation.length >= 8) {
            void flushBuffersRef.current("silence");
            return;
          }
          scheduleFlush();
        });
        return;
      }
      buffersRef.current.input += delta;
      setPartial({
        source: buffersRef.current.input,
        translation: buffersRef.current.output,
      });
      if (shouldFlushPhrase(buffersRef.current)) {
        void flushBuffers("silence");
        return;
      }
      scheduleFlush();
    },
    [flushBuffers, flushCompletedSentences, options.languageA, options.languageB, options.mode, scheduleFlush],
  );

  const handleOutputDelta = useCallback(
    (delta: string, sessionKey: string) => {
      if (options.mode === "BIDIRECTIONAL") {
        sessionTurn(bidirectionalRef.current, sessionKey).output += delta;
        const partial = bidirectionalPartial(bidirectionalRef.current, options.languageA, options.languageB);
        setPartial(partial);
        void flushCompletedSentences().then(() => {
          const rest = bidirectionalPartial(bidirectionalRef.current, options.languageA, options.languageB);
          const tooLong =
            (rest.source.length >= BIDIRECTIONAL_MAX_CHARS || rest.translation.length >= BIDIRECTIONAL_MAX_CHARS) &&
            rest.translation.length >= 8;
          if (tooLong) {
            void flushBuffersRef.current("silence");
            return;
          }
          scheduleFlush();
        });
        return;
      }
      buffersRef.current.output += delta;
      buffersRef.current.direction = "fixed";
      setPartial({
        source: buffersRef.current.input,
        translation: buffersRef.current.output,
      });
      if (shouldFlushPhrase(buffersRef.current)) {
        void flushBuffers("silence");
        return;
      }
      scheduleFlush();
    },
    [flushBuffers, flushCompletedSentences, options.languageA, options.languageB, options.mode, scheduleFlush],
  );

  const clearSegmentTimer = useCallback(() => {
    if (segmentTimerRef.current !== null) {
      window.clearTimeout(segmentTimerRef.current);
      segmentTimerRef.current = null;
    }
  }, []);

  const stopRecorder = useCallback(() => {
    recorderAliveRef.current = false;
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
  }, [clearSegmentTimer]);

  const enqueueSttBlob = useCallback(
    (blob: Blob) => {
      if (!blob.size || blob.size < 200) {
        return;
      }
      const mime = mimeRef.current;
      sendQueueRef.current = sendQueueRef.current.then(async () => {
        const body = new FormData();
        // Content-Type limpo (sem codecs=) — Deepgram rejeita menos pedaços.
        const cleanMime = (blob.type || mime || "audio/webm").split(";")[0]?.trim() || "audio/webm";
        const named = new Blob([blob], { type: cleanMime });
        body.append("audio", named, `chunk.${cleanMime.includes("mp4") ? "mp4" : "webm"}`);
        body.append("languageA", options.languageA);
        body.append("languageB", options.languageB);
        body.append("translate", options.translationEnabled ? "1" : "0");
        const response = await fetch(`/api/meetings/${options.meetingId}/live/stt`, {
          method: "POST",
          body,
        });
        const data = (await response.json()) as {
          text?: string;
          translatedText?: string;
          language?: string;
          speakerLabel?: string;
          confidence?: number;
          error?: string;
          translationNote?: string | null;
        };
        if (!response.ok) {
          setError(data.error ?? "Falha na transcrição.");
          return;
        }
        if (data.translationNote) {
          setError(data.translationNote);
        } else {
          setError(null);
        }
        setPartial({ source: data.text ?? "", translation: data.translatedText ?? "" });
        pushChunkSegment({
          sourceText: data.text ?? "",
          translatedText: data.translatedText ?? "",
          language: data.language,
          speakerLabel: data.speakerLabel,
          confidence: data.confidence,
        });
      });
    },
    [
      options.languageA,
      options.languageB,
      options.meetingId,
      options.translationEnabled,
      pushChunkSegment,
    ],
  );

  const startRecorder = useCallback(
    (stream: MediaStream) => {
      stopRecorder();
      streamRef.current = stream;
      recorderAliveRef.current = true;
      mimeRef.current = pickRecorderMime();

      const startSegment = () => {
        if (!recorderAliveRef.current || !streamRef.current) {
          return;
        }
        const mime = mimeRef.current;
        let recorder: MediaRecorder;
        try {
          recorder = mime
            ? new MediaRecorder(streamRef.current, { mimeType: mime })
            : new MediaRecorder(streamRef.current);
        } catch {
          setError("Gravação de áudio indisponível neste navegador.");
          return;
        }
        recorderRef.current = recorder;
        recorder.ondataavailable = (event) => {
          if (event.data?.size) {
            enqueueSttBlob(event.data);
          }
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
          segmentTimerRef.current = window.setTimeout(() => startSegment(), 80);
        }, STT_SEGMENT_MS);
      };

      startSegment();
    },
    [clearSegmentTimer, enqueueSttBlob, stopRecorder],
  );

  const disconnect = useCallback(async () => {
    clearFlushTimer();
    stopRecorder();
    await flushBuffers("stop");
    sessionsRef.current.forEach((session) => session.close());
    sessionsRef.current = [];
    streamRef.current = null;
    engineRef.current = null;
    setStatus((current) => (current === "error" || current === "unavailable" ? current : "idle"));
  }, [clearFlushTimer, flushBuffers, stopRecorder]);

  const connect = useCallback(
    async (stream: MediaStream) => {
      if (connectingRef.current) {
        return;
      }

      if (sessionsRef.current.length > 0) {
        sessionsRef.current.forEach((session) => session.close());
        sessionsRef.current = [];
      }
      stopRecorder();
      streamRef.current = stream;

      connectingRef.current = true;
      setStatus("connecting");
      setError(null);
      buffersRef.current = emptyBuffers(options.mode);
      buffersRef.current.startedAt = Date.now();
      bidirectionalRef.current = emptyBidirectionalBuffers();
      bidirectionalRef.current.startedAt = Date.now();
      translationWaitRef.current = false;

      try {
        const pipeline = await fetchPipeline(options.meetingId, options.translationEnabled, options.languageB);
        engineRef.current = pipeline.engine;
        setProviderName(pipeline.transcriptionName);
        if (pipeline.translationNote) {
          setError(pipeline.translationNote);
        }

        if (pipeline.engine === "chunked-stt") {
          startRecorder(stream);
          setStatus("live");
          return;
        }

        if (!options.translationEnabled) {
          startRecorder(stream);
          setStatus("live");
          return;
        }

        const outB = toRealtimeOutputLanguage(options.languageB);
        const outA = toRealtimeOutputLanguage(options.languageA);
        if (!outB || (options.mode === "BIDIRECTIONAL" && !outA)) {
          setStatus("unavailable");
          setError("Um dos idiomas escolhidos não é saída suportada pelo gpt-realtime-translate.");
          return;
        }

        const sessions: LiveTranslationSession[] = [];
        const events = {
          onInputDelta: handleInputDelta,
          onOutputDelta: handleOutputDelta,
          onError: (message: string) => {
            setError(message);
            setStatus("error");
          },
        };

        const playAudio = playTranslationAudioRef.current;

        if (options.mode === "FIXED") {
          const secret = await fetchSecret(options.meetingId, outB);
          sessions.push(
            await connectTranslationSession({
              key: "fixed",
              secret,
              stream,
              events,
              remoteAudioMuted: !playAudio,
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
              remoteAudioMuted: !playAudio,
            }),
            await connectTranslationSession({
              key: "b_to_a",
              secret: secretBa,
              stream,
              events,
              remoteAudioMuted: !playAudio,
            }),
          );
        }

        sessionsRef.current = sessions;
        sessions.forEach((session) => {
          session.setTrackEnabled(!options.muted);
          session.setRemoteAudioMuted(!playTranslationAudioRef.current);
        });
        setStatus("live");
      } catch (cause) {
        const code =
          cause && typeof cause === "object" && "code" in cause
            ? String((cause as { code?: string }).code)
            : "";
        if (code === "OPENAI_NOT_CONFIGURED" || code === "PROVIDER_DISABLED") {
          setStatus("unavailable");
          setError(cause instanceof Error ? cause.message : "Provedor indisponível.");
        } else {
          setStatus("error");
          setError(cause instanceof Error ? cause.message : "Falha ao conectar o provedor.");
        }
        sessionsRef.current.forEach((session) => session.close());
        sessionsRef.current = [];
        stopRecorder();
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
      options.playTranslationAudio,
      options.translationEnabled,
      startRecorder,
      stopRecorder,
    ],
  );

  useEffect(() => {
    sessionsRef.current.forEach((session) => session.setTrackEnabled(!options.muted));
    const recorder = recorderRef.current;
    if (recorder && options.muted && recorder.state === "recording") {
      recorder.pause();
    } else if (recorder && !options.muted && recorder.state === "paused") {
      recorder.resume();
    }
  }, [options.muted]);

  useEffect(() => {
    playTranslationAudioRef.current = options.playTranslationAudio === true;
    const muted = options.playTranslationAudio !== true;
    sessionsRef.current.forEach((session) => session.setRemoteAudioMuted(muted));
  }, [options.playTranslationAudio]);

  useEffect(() => {
    return () => {
      clearFlushTimer();
      recorderRef.current?.stop();
      sessionsRef.current.forEach((session) => session.close());
      sessionsRef.current = [];
    };
  }, [clearFlushTimer]);

  const pauseRealtime = useCallback(async () => {
    sessionsRef.current.forEach((session) => session.setTrackEnabled(false));
    if (recorderRef.current?.state === "recording") {
      recorderRef.current.pause();
    }
    await flushBuffers("pause");
    setStatus((current) =>
      current === "unavailable" || current === "error" ? current : "paused",
    );
  }, [flushBuffers]);

  const resumeRealtime = useCallback(() => {
    sessionsRef.current.forEach((session) => session.setTrackEnabled(!options.muted));
    if (recorderRef.current?.state === "paused" && !options.muted) {
      recorderRef.current.resume();
    } else if (!recorderRef.current && engineRef.current === "chunked-stt" && streamRef.current) {
      startRecorder(streamRef.current);
    }
    setStatus((current) => {
      if (current === "unavailable" || current === "error") {
        return current;
      }
      return sessionsRef.current.length > 0 || Boolean(recorderRef.current) ? "live" : "idle";
    });
  }, [options.muted, startRecorder]);

  return {
    status,
    error,
    providerName,
    partial,
    segments,
    connect,
    pauseRealtime,
    resumeRealtime,
    disconnect,
  };
}

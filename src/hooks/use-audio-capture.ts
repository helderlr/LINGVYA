"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";

import { detectAudioCapabilities, type AudioCapabilities } from "@/lib/audio/capabilities";
import { AudioCaptureError, mapBrowserMediaError } from "@/lib/audio/errors";
import { pickPreferredAudioMimeType } from "@/lib/audio/mime";
import {
  createLocalAudioPart,
  revokeLocalAudioParts,
  type LocalAudioPart,
} from "@/lib/audio/parts";
import type { AudioSource } from "@/types/meeting";

const DEFAULT_PART_MS = 60_000;

let cachedCapabilities: AudioCapabilities | null = null;

function subscribeNever(): () => void {
  return () => undefined;
}

function getClientCapabilities(): AudioCapabilities {
  cachedCapabilities ??= detectAudioCapabilities();
  return cachedCapabilities;
}

export type CapturePhase =
  | "idle"
  | "requesting"
  | "recording"
  | "paused"
  | "stopping"
  | "stopped"
  | "error";

type UseAudioCaptureOptions = {
  source: AudioSource;
  recordingEnabled: boolean;
  partDurationMs?: number;
};

function stopTracks(stream: MediaStream | null | undefined) {
  stream?.getTracks().forEach((track) => {
    track.onended = null;
    track.stop();
  });
}

function createAudioContext(): AudioContext {
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  return new Ctx();
}

export function useAudioCapture(options: UseAudioCaptureOptions) {
  const partDurationMs = options.partDurationMs ?? DEFAULT_PART_MS;
  const capabilities = useSyncExternalStore(
    subscribeNever,
    getClientCapabilities,
    (): AudioCapabilities | null => null,
  );
  const [phase, setPhase] = useState<CapturePhase>("idle");
  const [error, setError] = useState<AudioCaptureError | null>(null);
  const [level, setLevel] = useState(0);
  const [muted, setMutedState] = useState(false);
  const [mimeType, setMimeType] = useState<string | null>(null);
  const [parts, setParts] = useState<LocalAudioPart[]>([]);
  const [micActive, setMicActive] = useState(false);
  const [sharedActive, setSharedActive] = useState(false);
  const [activeStream, setActiveStream] = useState<MediaStream | null>(null);
  const [warning, setWarning] = useState<string | null>(null);

  const micStreamRef = useRef<MediaStream | null>(null);
  const sharedStreamRef = useRef<MediaStream | null>(null);
  const mixedStreamRef = useRef<MediaStream | null>(null);
  const recorderStreamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const meterFrameRef = useRef<number | null>(null);
  const partIndexRef = useRef(0);
  const chunksRef = useRef<Blob[]>([]);
  const mimeTypeRef = useRef<string | null>(null);
  const mutedRef = useRef(false);
  const stoppingRef = useRef(false);

  const stopMeter = useCallback(() => {
    if (meterFrameRef.current !== null) {
      cancelAnimationFrame(meterFrameRef.current);
      meterFrameRef.current = null;
    }
    setLevel(0);
  }, []);

  const startMeter = useCallback(
    (stream: MediaStream) => {
      stopMeter();
      try {
        const context = audioContextRef.current ?? createAudioContext();
        audioContextRef.current = context;
        if (context.state === "suspended") {
          void context.resume();
        }
        const source = context.createMediaStreamSource(stream);
        const analyser = context.createAnalyser();
        analyser.fftSize = 256;
        source.connect(analyser);
        analyserRef.current = analyser;
        const data = new Uint8Array(analyser.frequencyBinCount);

        const tick = () => {
          analyser.getByteTimeDomainData(data);
          let sum = 0;
          for (let i = 0; i < data.length; i += 1) {
            const value = (data[i] ?? 128) - 128;
            sum += value * value;
          }
          const rms = Math.sqrt(sum / data.length) / 128;
          setLevel(mutedRef.current ? 0 : Math.min(1, rms * 3));
          meterFrameRef.current = requestAnimationFrame(tick);
        };
        meterFrameRef.current = requestAnimationFrame(tick);
      } catch {
        setWarning("O medidor de nível não pôde ser iniciado neste navegador.");
      }
    },
    [stopMeter],
  );

  const releaseResources = useCallback(() => {
    stopMeter();
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      try {
        recorderRef.current.stop();
      } catch {
        // ignore
      }
    }
    recorderRef.current = null;
    stopTracks(micStreamRef.current);
    stopTracks(sharedStreamRef.current);
    stopTracks(mixedStreamRef.current);
    stopTracks(recorderStreamRef.current);
    micStreamRef.current = null;
    sharedStreamRef.current = null;
    mixedStreamRef.current = null;
    recorderStreamRef.current = null;
    if (audioContextRef.current) {
      void audioContextRef.current.close().catch(() => undefined);
      audioContextRef.current = null;
    }
    analyserRef.current = null;
    setMicActive(false);
    setSharedActive(false);
    setActiveStream(null);
  }, [stopMeter]);

  const clearParts = useCallback(() => {
    setParts((current) => {
      revokeLocalAudioParts(current);
      return [];
    });
    partIndexRef.current = 0;
  }, []);

  const attachTrackEndedHandlers = useCallback(
    (stream: MediaStream) => {
      stream.getAudioTracks().forEach((track) => {
        track.onended = () => {
          if (stoppingRef.current) {
            return;
          }
          const ended = new AudioCaptureError(
            "A faixa de áudio foi encerrada. A gravação parou. Você pode tentar de novo.",
            "TRACK_ENDED",
            true,
          );
          setError(ended);
          setPhase("error");
          releaseResources();
        };
      });
    },
    [releaseResources],
  );

  const openMicrophone = useCallback(async () => {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
      video: false,
    });
    micStreamRef.current = stream;
    attachTrackEndedHandlers(stream);
    setMicActive(true);
    return stream;
  }, [attachTrackEndedHandlers]);

  const openSharedAudio = useCallback(async () => {
    const stream = await navigator.mediaDevices.getDisplayMedia({
      audio: true,
      video: true,
    });
    const audioTracks = stream.getAudioTracks();
    if (audioTracks.length === 0) {
      stopTracks(stream);
      throw new AudioCaptureError(
        "A superfície compartilhada não trouxe faixa de áudio. No celular use o microfone; no desktop, marque a opção de compartilhar áudio quando o navegador oferecer.",
        "SHARED_AUDIO_UNAVAILABLE",
        true,
      );
    }
    // Mantém vídeo parado visualmente, mas necessário em vários navegadores para liberar áudio.
    stream.getVideoTracks().forEach((track) => {
      track.enabled = false;
    });
    sharedStreamRef.current = stream;
    attachTrackEndedHandlers(stream);
    setSharedActive(true);
    return stream;
  }, [attachTrackEndedHandlers]);

  const buildRecordStream = useCallback(
    async (source: AudioSource): Promise<MediaStream> => {
      if (source === "microphone") {
        return openMicrophone();
      }

      if (source === "shared") {
        return openSharedAudio();
      }

      const [mic, shared] = await Promise.all([openMicrophone(), openSharedAudio()]);
      const context = createAudioContext();
      audioContextRef.current = context;
      const destination = context.createMediaStreamDestination();
      context.createMediaStreamSource(mic).connect(destination);
      context.createMediaStreamSource(shared).connect(destination);
      mixedStreamRef.current = destination.stream;
      attachTrackEndedHandlers(destination.stream);
      return destination.stream;
    },
    [attachTrackEndedHandlers, openMicrophone, openSharedAudio],
  );

  const commitChunksAsPart = useCallback(() => {
    if (chunksRef.current.length === 0) {
      return;
    }
    const type = mimeTypeRef.current ?? chunksRef.current[0]?.type ?? "audio/webm";
    const blob = new Blob(chunksRef.current, { type });
    chunksRef.current = [];
    if (blob.size === 0) {
      return;
    }
    const part = createLocalAudioPart({
      index: partIndexRef.current,
      blob,
      mimeType: type,
    });
    partIndexRef.current += 1;
    setParts((current) => [...current, part]);
  }, []);

  const startRecorder = useCallback(
    (stream: MediaStream) => {
      const preferred = pickPreferredAudioMimeType();
      const recorder = preferred
        ? new MediaRecorder(stream, { mimeType: preferred })
        : new MediaRecorder(stream);
      const activeMime = recorder.mimeType || preferred || "audio/webm";
      mimeTypeRef.current = activeMime;
      setMimeType(activeMime);
      chunksRef.current = [];

      recorder.ondataavailable = (event) => {
        if (event.data.size === 0) {
          return;
        }
        chunksRef.current.push(event.data);
        // No timeslice, cada evento já é uma parte completa.
        if (!stoppingRef.current) {
          commitChunksAsPart();
        }
      };

      recorder.onerror = () => {
        const failed = new AudioCaptureError(
          "A gravação falhou no MediaRecorder.",
          "RECORDER_FAILED",
          true,
        );
        setError(failed);
        setPhase("error");
        releaseResources();
      };

      recorderRef.current = recorder;
      recorder.start(partDurationMs);
    },
    [commitChunksAsPart, partDurationMs, releaseResources],
  );

  const start = useCallback(async () => {
    setError(null);
    setWarning(null);
    stoppingRef.current = false;

    const caps = capabilities ?? detectAudioCapabilities();

    if (!caps.secureContext && location.hostname !== "localhost") {
      const insecure = new AudioCaptureError(
        "A captura de áudio exige um contexto seguro (HTTPS).",
        "INSECURE_CONTEXT",
        false,
      );
      setError(insecure);
      setPhase("error");
      throw insecure;
    }

    if (!caps.getUserMedia || !caps.mediaRecorder) {
      const unsupported = new AudioCaptureError(
        "Este navegador não oferece as APIs necessárias para gravar áudio.",
        "UNSUPPORTED",
        false,
      );
      setError(unsupported);
      setPhase("error");
      throw unsupported;
    }

    if (options.source !== "microphone" && !caps.getDisplayMedia) {
      const unsupported = new AudioCaptureError(
        "Compartilhamento de áudio/tela não está disponível neste navegador. Use o microfone.",
        "UNSUPPORTED",
        true,
      );
      setError(unsupported);
      setPhase("error");
      throw unsupported;
    }

    if (options.source === "mixed" && !caps.canMix) {
      const unsupported = new AudioCaptureError(
        "A mixagem de microfone e áudio compartilhado não está disponível aqui.",
        "UNSUPPORTED",
        true,
      );
      setError(unsupported);
      setPhase("error");
      throw unsupported;
    }

    setPhase("requesting");

    try {
      const stream = await buildRecordStream(options.source);
      recorderStreamRef.current = stream;
      stream.getAudioTracks().forEach((track) => {
        track.enabled = !mutedRef.current;
      });

      if (options.recordingEnabled) {
        startRecorder(stream);
      }

      startMeter(stream);
      setActiveStream(stream);
      setPhase("recording");
      setWarning(
        "Se você trocar de aplicativo, bloquear a tela ou suspender a aba, a captura pode parar — sobretudo no iPhone.",
      );
      return stream;
    } catch (cause) {
      releaseResources();
      const mapped = mapBrowserMediaError(cause);
      setError(mapped);
      setPhase("error");
      throw mapped;
    }
  }, [
    buildRecordStream,
    capabilities,
    options.recordingEnabled,
    options.source,
    releaseResources,
    startMeter,
    startRecorder,
  ]);

  const pause = useCallback(() => {
    const recorder = recorderRef.current;
    if (recorder && recorder.state === "recording" && typeof recorder.pause === "function") {
      recorder.pause();
      setPhase("paused");
      stopMeter();
      return;
    }
    if (recorder && recorder.state === "recording") {
      recorder.stop();
      setPhase("paused");
      stopMeter();
    }
  }, [stopMeter]);

  const resume = useCallback(() => {
    const recorder = recorderRef.current;
    if (recorder && recorder.state === "paused" && typeof recorder.resume === "function") {
      recorder.resume();
      if (recorderStreamRef.current) {
        startMeter(recorderStreamRef.current);
      }
      setPhase("recording");
      return;
    }

    if (phase === "paused" && recorderStreamRef.current && options.recordingEnabled) {
      startRecorder(recorderStreamRef.current);
      startMeter(recorderStreamRef.current);
      setPhase("recording");
    }
  }, [options.recordingEnabled, phase, startMeter, startRecorder]);

  const stop = useCallback(async () => {
    stoppingRef.current = true;
    setPhase("stopping");
    const recorder = recorderRef.current;

    await new Promise<void>((resolve) => {
      if (!recorder || recorder.state === "inactive") {
        resolve();
        return;
      }
      recorder.addEventListener("stop", () => resolve(), { once: true });
      try {
        if (recorder.state === "paused" && typeof recorder.resume === "function") {
          recorder.resume();
        }
        if (recorder.state === "recording" || recorder.state === "paused") {
          try {
            recorder.requestData();
          } catch {
            // requestData só é válido em "recording" em alguns navegadores
          }
          recorder.stop();
        } else {
          resolve();
        }
      } catch {
        resolve();
      }
    });

    commitChunksAsPart();
    releaseResources();
    setPhase("stopped");
  }, [commitChunksAsPart, releaseResources]);

  const setMuted = useCallback((next: boolean) => {
    mutedRef.current = next;
    setMutedState(next);
    const streams = [
      micStreamRef.current,
      sharedStreamRef.current,
      mixedStreamRef.current,
      recorderStreamRef.current,
    ];
    for (const stream of streams) {
      stream?.getAudioTracks().forEach((track) => {
        track.enabled = !next;
      });
    }
    if (next) {
      setLevel(0);
    }
  }, []);

  useEffect(() => {
    return () => {
      stoppingRef.current = true;
      releaseResources();
      setParts((current) => {
        revokeLocalAudioParts(current);
        return [];
      });
    };
  }, [releaseResources]);

  return {
    capabilities,
    phase,
    error,
    warning,
    level,
    muted,
    mimeType,
    parts,
    micActive,
    sharedActive,
    activeStream,
    start,
    pause,
    resume,
    stop,
    setMuted,
    clearParts,
  };
}

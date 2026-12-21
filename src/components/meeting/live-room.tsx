"use client";

import { ArrowLeftRight, ArrowRight, Mic, MicOff, Square } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { LevelMeter } from "@/components/meeting/level-meter";
import { LocalPartsPlayer } from "@/components/meeting/local-parts-player";
import { TranscriptSegmentCard } from "@/components/meeting/transcript-segment";
import { UploadQueueStatus } from "@/components/meeting/upload-queue-status";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useRegisterListenStream } from "@/hooks/listen-stream-context";
import { useWakeLock } from "@/hooks/use-wake-lock";
import { useSpeechPlayback } from "@/hooks/use-speech-playback";
import { useSpeechPrefs } from "@/hooks/use-speech-prefs";
import { useTranslationVoicePref } from "@/hooks/use-translation-voice-pref";
import { useAudioCapture } from "@/hooks/use-audio-capture";
import { useAudioUploadQueue } from "@/hooks/use-audio-upload-queue";
import { roomStateFromCapture, useLiveRoomUi } from "@/hooks/use-live-room-ui";
import { useRealtimeTranslation } from "@/hooks/use-realtime-translation";
import { AUDIO_SOURCE_LABELS, roomStateLabel } from "@/lib/labels";
import { formatClock } from "@/lib/format";
import { languageLabel } from "@/lib/mocks/catalog";
import type { AudioSource, TranslationMode } from "@/types/meeting";

const ROOM_TO_DB_STATUS = {
  preparing: "PREPARING",
  awaiting_permission: "AWAITING_PERMISSION",
  connecting: "CONNECTING",
  recording: "RECORDING",
  paused: "PAUSED",
  reconnecting: "RECONNECTING",
  finishing: "FINISHING",
  completed: "COMPLETED",
  recoverable_failure: "RECOVERABLE_FAILURE",
  fatal_failure: "FATAL_FAILURE",
} as const;

export function LiveRoom({
  meetingId,
  title,
  mode,
  languageA,
  languageB,
  audioSource,
  recordingEnabled,
  translationEnabled,
  partDurationMs = 60_000,
}: {
  meetingId: string;
  title: string;
  mode: TranslationMode;
  languageA: string;
  languageB: string;
  audioSource: AudioSource;
  recordingEnabled: boolean;
  translationEnabled: boolean;
  partDurationMs?: number;
}) {
  const { playTranslationAudio, setPlayTranslationAudio } = useTranslationVoicePref();
  const speechPrefs = useSpeechPrefs();
  const tts = useSpeechPlayback();
  const setTtsEnabled = tts.setEnabled;
  const setTtsRate = tts.setRate;
  const setTtsVoice = tts.setVoicePref;
  const speak = tts.speak;
  const stopTts = tts.stop;
  const capture = useAudioCapture({
    source: audioSource,
    recordingEnabled,
    partDurationMs,
  });
  const ui = useLiveRoomUi(capture.phase);
  const realtime = useRealtimeTranslation({
    meetingId,
    mode,
    languageA,
    languageB,
    translationEnabled,
    muted: capture.muted || capture.phase === "paused",
    playTranslationAudio,
  });
  const uploads = useAudioUploadQueue({
    meetingId,
    enabled: recordingEnabled && meetingId !== "demo",
  });
  useRegisterListenStream(meetingId !== "demo" ? capture.activeStream : null);
  useWakeLock(capture.phase === "recording" || capture.phase === "paused");
  const enqueueLocalPart = uploads.enqueueLocalPart;
  const resumePending = uploads.resumePending;
  const roomState = roomStateFromCapture(capture.phase, capture.error?.recoverable);
  const [busy, setBusy] = useState(false);
  const lastSynced = useRef<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      resumePending();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [resumePending]);

  useEffect(() => {
    for (const part of capture.parts) {
      void enqueueLocalPart(part);
    }
  }, [capture.parts, enqueueLocalPart]);

  useEffect(() => {
    if (meetingId === "demo") {
      return;
    }

    const status = ROOM_TO_DB_STATUS[roomState];
    const syncKey = `${status}:${ui.elapsed}`;
    if (lastSynced.current === syncKey) {
      return;
    }

    const shouldPersistDuration =
      roomState === "paused" ||
      roomState === "completed" ||
      roomState === "finishing" ||
      roomState === "fatal_failure" ||
      roomState === "recoverable_failure";

    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      void fetch(`/api/meetings/${meetingId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status,
          ...(shouldPersistDuration ? { durationSeconds: ui.elapsed } : {}),
        }),
        signal: controller.signal,
      })
        .then((response) => {
          if (response.ok) {
            lastSynced.current = syncKey;
          }
        })
        .catch(() => undefined);
    }, 400);

    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [meetingId, roomState, ui.elapsed]);

  useEffect(() => {
    if (ui.scrollLocked) {
      return;
    }
    endRef.current?.scrollIntoView({ block: "end" });
  }, [realtime.segments.length, realtime.partial.source, realtime.partial.translation, ui.scrollLocked]);

  useEffect(() => {
    setTtsEnabled(speechPrefs.realtimeSpeech);
    setTtsRate(speechPrefs.speakingRate);
    setTtsVoice(speechPrefs.voicePref);
  }, [
    speechPrefs.realtimeSpeech,
    speechPrefs.speakingRate,
    speechPrefs.voicePref,
    setTtsEnabled,
    setTtsRate,
    setTtsVoice,
  ]);

  const latestSpoken = realtime.partial.translation || realtime.segments.at(-1)?.translatedText || "";
  const latestLang = realtime.segments.at(-1)?.targetLanguage ?? languageB;
  useEffect(() => {
    if (speechPrefs.realtimeSpeech && latestSpoken.length > 8) {
      speak(latestSpoken, latestLang);
    }
  }, [latestSpoken, latestLang, speechPrefs.realtimeSpeech, speak]);

  async function startCapture() {
    setBusy(true);
    try {
      const stream = await capture.start();
      if (stream) {
        await realtime.connect(stream);
      }
    } catch {
      // erro já está em capture.error
    } finally {
      setBusy(false);
    }
  }

  async function stopCapture() {
    setBusy(true);
    try {
      stopTts();
      await realtime.disconnect();
      await capture.stop();
    } finally {
      setBusy(false);
    }
  }

  async function pauseCapture() {
    capture.pause();
    await realtime.pauseRealtime();
  }

  function resumeCapture() {
    capture.resume();
    realtime.resumeRealtime();
  }

  async function restartCapture() {
    capture.clearParts();
    ui.resetElapsed();
    await startCapture();
  }

  const left = languageA;
  const right = languageB;
  const realtimeLabel =
    realtime.status === "live"
      ? "Realtime ao vivo"
      : realtime.status === "connecting"
        ? "Conectando Realtime…"
        : realtime.status === "paused"
          ? "Realtime pausado"
          : realtime.status === "unavailable"
            ? "Realtime indisponível"
            : realtime.status === "error"
              ? "Falha no Realtime"
              : translationEnabled
                ? "Realtime aguardando captura"
                : "Tradução desligada";

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="flex items-center gap-3 border-b border-border px-4 py-3">
        <Button asChild variant="ghost" size="sm">
          <Link href="/historico">Sair da sala</Link>
        </Button>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">{title}</p>
          <p className="truncate text-xs text-muted-foreground">
            {mode === "BIDIRECTIONAL" ? "Bidirecional" : "Idiomas fixos"} ·{" "}
            {languageLabel(left)} {mode === "BIDIRECTIONAL" ? "⇄" : "→"} {languageLabel(right)}
          </p>
        </div>
        <Badge variant={roomState === "recording" ? "default" : "secondary"}>
          {roomStateLabel(roomState)}
        </Badge>
        <span className="font-mono text-sm tabular-nums" aria-live="polite">
          {formatClock(ui.elapsed)}
        </span>
      </header>

      <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 px-4 py-4">
        {translationEnabled ? (
          <div className="flex items-center justify-between gap-4 rounded-2xl border border-border bg-card px-4 py-3">
            <div>
              <Label htmlFor="play-translation-audio">Voz da tradução (OpenAI)</Label>
              <p className="text-xs text-muted-foreground">
                Mesma opção de Configurações do app. Legendas e microfone continuam.
              </p>
            </div>
            <Switch
              id="play-translation-audio"
              checked={playTranslationAudio}
              onCheckedChange={setPlayTranslationAudio}
            />
          </div>
        ) : null}
        <p
          role="status"
          className="rounded-2xl border border-border bg-card px-4 py-3 text-sm leading-6 text-muted-foreground"
        >
          Captura local + Realtime + upload Spaces (URL pré-assinada). Segmentos finais e metadados de
          áudio vão ao PostgreSQL. Detalhes em `docs/realtime.md` e `docs/spaces.md`.
        </p>

        <div className="grid gap-4 rounded-2xl border border-border bg-card p-4 sm:grid-cols-2">
          <dl className="grid grid-cols-2 gap-2 text-sm">
            <div>
              <dt className="text-muted-foreground">Fonte escolhida</dt>
              <dd>{AUDIO_SOURCE_LABELS[audioSource]}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Gravação</dt>
              <dd>
                {!recordingEnabled
                  ? "Desligada nas opções"
                  : capture.phase === "recording"
                    ? "Ativa"
                    : capture.phase === "paused"
                      ? "Pausada"
                      : capture.parts.length > 0
                        ? "Partes locais prontas"
                        : "Parada"}
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Microfone</dt>
              <dd>
                {capture.muted
                  ? "Silenciado"
                  : capture.micActive
                    ? "Ativo"
                    : "Aguardando"}
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Tradução</dt>
              <dd>{realtimeLabel}</dd>
            </div>
            <div className="col-span-2">
              <dt className="text-muted-foreground">MIME local</dt>
              <dd className="truncate">{capture.mimeType ?? "Será detectado ao gravar"}</dd>
            </div>
          </dl>
          <LevelMeter
            level={capture.level}
            active={capture.phase === "recording" && !capture.muted}
          />
        </div>

        {mode === "BIDIRECTIONAL" ? (
          <p className="text-xs leading-5 text-muted-foreground">
            Bidirecional: duas saídas de tradução (A⇄B) via Realtime. Se a direção da fala ficar
            incerta, a UI marca o trecho e usa fallback nos segmentos finais — não há detecção
            perfeita nativa com microfone misturado.
          </p>
        ) : null}

        {capture.warning ? (
          <p role="status" className="rounded-2xl bg-warning/20 px-4 py-3 text-sm leading-6">
            {capture.warning}
          </p>
        ) : null}

        {capture.error ? (
          <p role="alert" className="rounded-2xl bg-destructive/10 px-4 py-3 text-sm leading-6">
            {capture.error.message}
          </p>
        ) : null}

        {realtime.providerName ? (
          <p className="text-sm text-muted-foreground">Provedor: {realtime.providerName}</p>
        ) : null}

        {realtime.error ? (
          <p role="alert" className="rounded-2xl bg-destructive/10 px-4 py-3 text-sm leading-6">
            {realtime.error}
          </p>
        ) : null}

        {roomState === "awaiting_permission" ? (
          <p role="status" className="rounded-2xl bg-muted px-4 py-3 text-sm">
            O navegador deve pedir permissão agora. A captura só começa depois do seu toque e da
            autorização.
          </p>
        ) : null}

        <section className="space-y-3 rounded-2xl border border-border p-4">
          <h2 className="text-sm font-semibold">Partes locais</h2>
          <LocalPartsPlayer
            parts={capture.parts}
            mimeType={capture.mimeType}
            onClear={capture.clearParts}
          />
        </section>

        <UploadQueueStatus
          items={uploads.items}
          confirmed={uploads.confirmed}
          pending={uploads.pending}
          failed={uploads.failed}
          spacesAvailable={uploads.spacesAvailable}
          warning={uploads.queueWarning}
          onRetry={() => void uploads.retryFailed()}
        />

        <div className="flex flex-wrap gap-2">
          {(["both", "original", "translation"] as const).map((option) => (
            <Button
              key={option}
              type="button"
              size="sm"
              variant={ui.view === option ? "default" : "outline"}
              onClick={() => ui.setView(option)}
            >
              {option === "both" ? "Ambos" : option === "original" ? "Original" : "Tradução"}
            </Button>
          ))}
          <Button
            type="button"
            size="sm"
            variant={ui.scrollLocked ? "secondary" : "outline"}
            onClick={() => ui.setScrollLocked((locked) => !locked)}
          >
            {ui.scrollLocked ? "Rolagem travada" : "Rolagem livre"}
          </Button>
        </div>

        <label className="flex items-center gap-3 text-sm">
          <span className="text-muted-foreground">Tamanho do texto</span>
          <input
            type="range"
            min={15}
            max={24}
            value={ui.fontSize}
            aria-valuemin={15}
            aria-valuemax={24}
            aria-valuenow={ui.fontSize}
            aria-label="Tamanho do texto da transcrição"
            onChange={(event) => ui.setFontSize(Number(event.target.value))}
            className="h-2 flex-1 accent-primary"
          />
          <span className="w-10 tabular-nums">{ui.fontSize}</span>
        </label>

        <div className="flex flex-1 flex-col gap-3" style={{ fontSize: ui.fontSize }}>
          {realtime.segments.length === 0 &&
          !realtime.partial.source &&
          !realtime.partial.translation ? (
            <p className="rounded-2xl border border-dashed border-border px-4 py-10 text-center text-sm text-muted-foreground">
              Os trechos originais e traduzidos aparecem aqui quando o Realtime estiver ao vivo.
            </p>
          ) : null}

          {realtime.segments.map((segment) => (
            <TranscriptSegmentCard
              key={segment.id}
              segment={segment}
              view={ui.view}
              speakerName={ui.speakers[segment.speakerLabel] ?? segment.speakerLabel}
            />
          ))}

          {realtime.partial.source || realtime.partial.translation ? (
            <TranscriptSegmentCard
              segment={{
                id: "partial",
                sequence: sequencePreview(realtime.segments.length),
                speakerLabel: "Locutor 1",
                sourceLanguage: languageA,
                targetLanguage: languageB,
                sourceText: realtime.partial.source || "…",
                translatedText: realtime.partial.translation,
                confidence: null,
                uncertain: false,
                partial: true,
                startLabel: "ao vivo",
              }}
              view={ui.view}
              speakerName={ui.speakers["Locutor 1"] ?? "Locutor 1"}
            />
          ) : null}
          <div ref={endRef} />
        </div>

        <fieldset className="rounded-2xl border border-border p-4">
          <legend className="px-1 text-sm font-medium">Rótulos de locutor (manual)</legend>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {Object.entries(ui.speakers).map(([label, name]) => (
              <label key={label} className="space-y-1 text-sm">
                <span className="text-muted-foreground">{label}</span>
                <input
                  value={name}
                  onChange={(event) => ui.renameSpeaker(label, event.target.value)}
                  className="h-11 w-full rounded-xl border border-input bg-card px-3"
                />
              </label>
            ))}
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            Identificação de locutores é manual nesta V1 (o provedor Realtime não entrega
            diarização automática confiável). Renomeie os rótulos acima; a voz sozinha não
            identifica uma pessoa.
          </p>
        </fieldset>
      </div>

      <footer className="sticky bottom-0 border-t border-border bg-background/95 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur">
        <div className="mx-auto flex max-w-3xl items-center gap-3">
          <div className="hidden min-w-0 flex-1 items-center gap-2 text-sm sm:flex">
            <span className="truncate">{languageLabel(left)}</span>
            {mode === "BIDIRECTIONAL" ? (
              <ArrowLeftRight className="size-4 shrink-0" aria-hidden="true" />
            ) : (
              <ArrowRight className="size-4 shrink-0" aria-hidden="true" />
            )}
            <span className="truncate">{languageLabel(right)}</span>
          </div>
          <div className="flex flex-1 items-center justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-pressed={capture.muted}
              aria-label={capture.muted ? "Reativar microfone" : "Silenciar microfone"}
              disabled={capture.phase !== "recording" && capture.phase !== "paused"}
              onClick={() => capture.setMuted(!capture.muted)}
            >
              {capture.muted ? <MicOff /> : <Mic />}
            </Button>
            {capture.phase === "recording" ? (
              <Button
                type="button"
                variant="secondary"
                disabled={busy}
                onClick={() => void pauseCapture()}
              >
                Pausar
              </Button>
            ) : null}
            {capture.phase === "paused" ? (
              <Button type="button" disabled={busy} onClick={resumeCapture}>
                Retomar
              </Button>
            ) : null}
            {capture.phase === "idle" || capture.phase === "error" || capture.phase === "stopped" ? (
              <Button type="button" size="lg" disabled={busy} onClick={() => void startCapture()}>
                {busy ? "Abrindo…" : capture.phase === "stopped" ? "Gravar de novo" : "Iniciar captura"}
              </Button>
            ) : null}
            {capture.phase === "recording" ||
            capture.phase === "paused" ||
            capture.phase === "stopping" ? (
              <Button
                type="button"
                variant="destructive"
                disabled={busy || capture.phase === "stopping"}
                onClick={() => void stopCapture()}
              >
                <Square />
                {capture.phase === "stopping" ? "Encerrando…" : "Encerrar"}
              </Button>
            ) : null}
            {capture.phase === "error" ? (
              <Button
                type="button"
                variant="outline"
                disabled={busy}
                onClick={() => void restartCapture()}
              >
                Tentar de novo
              </Button>
            ) : null}
          </div>
        </div>
      </footer>
    </div>
  );
}

function sequencePreview(count: number): number {
  return count;
}

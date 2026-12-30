"use client";

import { ArrowLeftRight, Menu, Mic, Plus, Share2, Volume2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import {
  ConversationSettingsSheet,
  type ConversationSettings,
} from "@/components/meeting/conversation-settings-sheet";
import { LanguagePickerSheet } from "@/components/meeting/language-picker-sheet";
import { conversationLanguage } from "@/lib/ai/conversation-languages";
import { useRegisterListenStream } from "@/hooks/listen-stream-context";
import { useWakeLock } from "@/hooks/use-wake-lock";
import { useRoomSettings } from "@/hooks/use-room-settings";
import { useAudioCapture } from "@/hooks/use-audio-capture";
import { useAudioUploadQueue } from "@/hooks/use-audio-upload-queue";
import { roomStateFromCapture, useLiveRoomUi } from "@/hooks/use-live-room-ui";
import { useRealtimeTranslation } from "@/hooks/use-realtime-translation";
import { useSpeechPlayback } from "@/hooks/use-speech-playback";
import { cn } from "@/lib/utils";
import type { AudioSource, TranscriptSegment, TranscriptView } from "@/types/meeting";

const SESSION_CAP_SECONDS = 60 * 60;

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

type PickerSide = "a" | "b" | null;

export function BidirectionalLiveStudio({
  meetingId,
  title,
  languageA: initialA,
  languageB: initialB,
  audioSource: initialSource,
  recordingEnabled,
}: {
  meetingId: string;
  title: string;
  languageA: string;
  languageB: string;
  audioSource: AudioSource;
  recordingEnabled: boolean;
}) {
  const [languageA, setLanguageA] = useState(initialA);
  const [languageB, setLanguageB] = useState(initialB);
  const [picker, setPicker] = useState<PickerSide>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [view, setView] = useState<TranscriptView>("both");
  const [settings, setSettings] = useState<ConversationSettings>({
    audioSource: initialSource === "shared" || initialSource === "mixed" ? "microphone" : initialSource,
    floatingSubtitles: false,
    showSpeechButton: true,
    realtimeSpeech: false,
    playTranslationAudio: true,
    speakingRate: 1,
    voicePref: "auto",
    splitScreen: false,
  });
  const [busy, setBusy] = useState(false);
  const [permissionHint, setPermissionHint] = useState(false);
  const [shareNote, setShareNote] = useState<string | null>(null);
  // Vozes e microfone: definidos pelo admin para este utilizador.
  const roomSettings = useRoomSettings();
  // Enquanto a definição do admin não chega, a voz fica muda para não tocar se estiver desligada.
  const playTranslationAudio = roomSettings.ready && roomSettings.translationVoice;
  const speechPrefs = {
    realtimeSpeech: roomSettings.speechEnabled,
    speakingRate: roomSettings.speechRate,
    voicePref: roomSettings.speechVoice,
  };
  const tts = useSpeechPlayback();
  const capture = useAudioCapture({
    source: settings.audioSource,
    recordingEnabled,
    partDurationMs: 60_000,
  });
  const ui = useLiveRoomUi(capture.phase);
  const realtime = useRealtimeTranslation({
    meetingId,
    mode: "BIDIRECTIONAL",
    languageA,
    languageB,
    translationEnabled: true,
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
  const lastSynced = useRef<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const live = capture.phase === "recording" || capture.phase === "paused";
  const langA = conversationLanguage(languageA);
  const langB = conversationLanguage(languageB);

  const setTtsEnabled = tts.setEnabled;
  const setTtsRate = tts.setRate;
  const setTtsVoice = tts.setVoicePref;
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
    const list = listRef.current;
    if (!list) {
      return;
    }
    const follow = () => {
      list.scrollTop = list.scrollHeight;
    };
    follow();
    const frame = window.requestAnimationFrame(follow);
    return () => window.cancelAnimationFrame(frame);
  }, [realtime.segments.length, realtime.partial.source, realtime.partial.translation, view]);

  const latestSpoken = realtime.partial.translation || realtime.segments.at(-1)?.translatedText || "";
  const latestLang = realtime.segments.at(-1)?.targetLanguage ?? languageB;
  const speak = tts.speak;
  useEffect(() => {
    if (speechPrefs.realtimeSpeech && latestSpoken.length > 8) {
      speak(latestSpoken, latestLang);
    }
  }, [latestSpoken, latestLang, speechPrefs.realtimeSpeech, speak]);

  async function startCapture() {
    setPermissionHint(true);
    setBusy(true);
    try {
      const stream = await capture.start();
      if (stream) {
        await realtime.connect(stream);
      }
    } catch {
      // capture.error
    } finally {
      setBusy(false);
    }
  }

  async function stopCapture() {
    setBusy(true);
    try {
      tts.stop();
      await realtime.disconnect();
      await capture.stop();
      if (meetingId !== "demo") {
        await fetch(`/api/meetings/${meetingId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status: "COMPLETED" }),
        }).catch(() => undefined);
      }
    } finally {
      setBusy(false);
    }
  }

  const stopCaptureRef = useRef(stopCapture);
  useEffect(() => {
    stopCaptureRef.current = stopCapture;
  });

  useEffect(() => {
    if (ui.elapsed < SESSION_CAP_SECONDS || capture.phase !== "recording") {
      return;
    }
    void stopCaptureRef.current();
  }, [capture.phase, ui.elapsed]);

  async function toggleLive() {
    if (capture.phase === "recording") {
      await stopCapture();
      return;
    }
    if (capture.phase === "paused") {
      capture.resume();
      realtime.resumeRealtime();
      return;
    }
    await startCapture();
  }

  function swapLanguages() {
    if (live) {
      return;
    }
    setLanguageA(languageB);
    setLanguageB(languageA);
  }

  const waitingIndex = realtime.segments.findIndex((segment) => !segment.translatedText.trim());
  const liveTranslation = realtime.partial.translation;
  const partialTranslation =
    waitingIndex >= 0 ? "" : liveTranslation;
  const latestTranslation = liveTranslation || realtime.segments.at(-1)?.translatedText;

  function bubblesText() {
    const lines = realtime.segments.map((segment, index) => {
      const translation =
        segment.translatedText.trim() ||
        (index === waitingIndex ? liveTranslation : "");
      return [`#${index + 1}`, segment.sourceText, translation].filter(Boolean).join("\n");
    });
    if (realtime.partial.source || partialTranslation) {
      lines.push(
        [`#${realtime.segments.length + 1}`, realtime.partial.source, partialTranslation]
          .filter(Boolean)
          .join("\n"),
      );
    }
    return lines.join("\n\n").trim();
  }

  async function shareBubbles() {
    const text = bubblesText();
    if (!text) {
      setShareNote("Ainda não há balões para compartilhar.");
      return;
    }
    setShareNote(null);
    let url = "";
    if (meetingId !== "demo") {
      try {
        const response = await fetch(`/api/meetings/${meetingId}/share-links`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ artifactType: "TRANSCRIPT", expiresInHours: 72 }),
        });
        const data = (await response.json()) as { path?: string; error?: string };
        if (response.ok && data.path) {
          url = `${window.location.origin}${data.path}`;
        }
      } catch {
        url = "";
      }
    }
    const payload = url ? `${text}\n\n${url}` : text;
    try {
      if (navigator.share) {
        await navigator.share({ title: title || "Tradução bidirecional", text: payload, url: url || undefined });
        setShareNote(url ? "Balões compartilhados com link privado." : "Balões compartilhados.");
        return;
      }
    } catch (cause) {
      if (cause instanceof DOMException && cause.name === "AbortError") {
        return;
      }
    }
    try {
      await navigator.clipboard.writeText(payload);
      setShareNote(url ? "Texto e link copiados." : "Texto dos balões copiado.");
    } catch {
      setShareNote(url || "Não foi possível compartilhar agora.");
    }
  }

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-[#f4f4f6] text-zinc-900">
      <header className="flex items-center gap-2 border-b border-zinc-200 bg-white px-2 pb-2 pt-[max(0.5rem,env(safe-area-inset-top))]">
        <Link href="/historico" className="rounded-full p-2" aria-label="Menu / sair">
          <Menu className="size-5" />
        </Link>
        <h1 className="flex-1 truncate text-center text-sm font-semibold">{title || "Nova conversa"}</h1>
        <button type="button" className="rounded-full p-2" aria-label="Compartilhar balões" onClick={() => void shareBubbles()}>
          <Share2 className="size-5" />
        </button>
        <button type="button" className="rounded-full p-2" aria-label="Configurações" onClick={() => setSettingsOpen(true)}>
          <Plus className="size-5" />
        </button>
      </header>

      <div className="space-y-2 bg-white px-3 py-2">
        <div className="flex flex-wrap gap-2">
          <span className="inline-flex items-center gap-1 rounded-full bg-sky-600 px-3 py-1.5 text-xs font-medium text-white">
            <Mic className="size-3.5" />
            Microfone
          </span>
          <button
            type="button"
            onClick={() => setSettings((current) => ({ ...current, floatingSubtitles: !current.floatingSubtitles }))}
            className={cn(
              "inline-flex items-center rounded-full px-3 py-1.5 text-xs font-medium",
              settings.floatingSubtitles ? "bg-sky-100 text-sky-800" : "bg-zinc-100 text-zinc-600",
            )}
          >
            Legendas flutuantes
          </button>
        </div>
        <p className="text-xs text-zinc-500">
          Transcreve e traduz a partir do microfone
          {realtime.providerName ? ` · ${realtime.providerName}` : ""}.
        </p>
        <div className="flex gap-4 border-b border-zinc-200 text-sm">
          {(["both", "original", "translation"] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setView(tab)}
              className={cn(
                "border-b-2 px-1 py-2",
                view === tab ? "border-sky-600 font-medium text-sky-700" : "border-transparent text-zinc-500",
              )}
            >
              {tab === "both" ? "Ambos" : tab === "original" ? "Transcrição" : "Tradução"}
            </button>
          ))}
        </div>
      </div>

      {permissionHint && capture.phase === "requesting" ? (
        <p className="mx-3 mt-3 rounded-2xl bg-zinc-800 px-4 py-3 text-sm text-white">
          O iPhone (Safari) ou Android (Chrome) vai pedir: permitir o LINGVYA gravar áudio. Escolha{" "}
          <strong>Permitir</strong> / <strong>Ao usar o app</strong>.
        </p>
      ) : null}

      {capture.error ? (
        <p role="alert" className="mx-3 mt-3 rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-800">
          {capture.error.message}
        </p>
      ) : null}
      {realtime.error ? (
        <p role="alert" className="mx-3 mt-3 rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-800">
          {realtime.error}
        </p>
      ) : null}
      {shareNote ? (
        <p role="status" className="mx-3 mt-3 rounded-2xl bg-sky-50 px-4 py-3 text-sm text-sky-900">
          {shareNote}
        </p>
      ) : null}

      <div ref={listRef} className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-3 py-4 pb-36">
        <div className="flex justify-center">
          <span className="rounded-full bg-sky-100 px-3 py-1 text-xs font-medium text-sky-800">Conversa nos dois sentidos</span>
        </div>

        {realtime.segments.length === 0 && !realtime.partial.source ? (
          <p className="px-4 py-16 text-center text-sm text-zinc-500">
            Toque no microfone, aponte o celular para quem fala e a transcrição aparece na tela, com tradução.
          </p>
        ) : null}

        {settings.splitScreen ? (
          <div className="grid grid-cols-2 gap-2">
            <BubbleColumn
              segments={realtime.segments}
              partial={{ source: realtime.partial.source, translation: partialTranslation }}
              waitingIndex={waitingIndex}
              liveTranslation={liveTranslation}
              side="original"
              showSpeech={settings.showSpeechButton}
              onSpeak={(text, lang) => tts.speakForced(text, lang)}
            />
            <BubbleColumn
              segments={realtime.segments}
              partial={{ source: realtime.partial.source, translation: partialTranslation }}
              waitingIndex={waitingIndex}
              liveTranslation={liveTranslation}
              side="translation"
              showSpeech={settings.showSpeechButton}
              onSpeak={(text, lang) => tts.speakForced(text, lang)}
            />
          </div>
        ) : (
          <>
            {realtime.segments.map((segment, index) => (
              <ConversationPair
                key={segment.id}
                segment={{
                  ...segment,
                  translatedText:
                    segment.translatedText.trim() ||
                    (index === waitingIndex ? liveTranslation : ""),
                }}
                view={view}
                showSpeech={settings.showSpeechButton}
                onSpeak={(text, lang) => tts.speakForced(text, lang)}
              />
            ))}
            {realtime.partial.source || partialTranslation ? (
              <ConversationPair
                segment={{
                  id: "partial",
                  sequence: realtime.segments.length,
                  speakerLabel: "Locutor 1",
                  sourceLanguage: languageA,
                  targetLanguage: languageB,
                  sourceText: realtime.partial.source || "…",
                  translatedText: partialTranslation,
                  confidence: null,
                  uncertain: false,
                  partial: true,
                  startLabel: "ao vivo",
                }}
                view={view}
                showSpeech={settings.showSpeechButton}
                onSpeak={(text, lang) => tts.speakForced(text, lang)}
              />
            ) : null}
          </>
        )}
        <div ref={endRef} />
      </div>

      {settings.floatingSubtitles && latestTranslation ? (
        <div className="pointer-events-none fixed inset-x-4 bottom-28 z-20 rounded-2xl bg-black/80 px-4 py-3 text-center text-sm text-white">
          {latestTranslation}
        </div>
      ) : null}

      <footer className="fixed inset-x-0 bottom-0 z-30 border-t border-zinc-200 bg-white px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3">
        <div className="mx-auto flex max-w-lg items-center gap-2">
          <div className="flex min-w-0 flex-1 items-center gap-1 rounded-full bg-zinc-100 px-2 py-2">
            <button
              type="button"
              disabled={live}
              onClick={() => setPicker("a")}
              className="flex min-w-0 flex-1 items-center gap-1 truncate px-2 text-left text-sm"
            >
              <span aria-hidden="true">{langA.flag}</span>
              <span className="truncate">{langA.short}</span>
            </button>
            <button
              type="button"
              disabled={live}
              onClick={swapLanguages}
              className="rounded-full p-1 text-sky-700"
              aria-label="Inverter idiomas (bidirecional)"
            >
              <ArrowLeftRight className="size-4" />
            </button>
            <button
              type="button"
              disabled={live}
              onClick={() => setPicker("b")}
              className="flex min-w-0 flex-1 items-center gap-1 truncate px-2 text-right text-sm"
            >
              <span className="truncate">{langB.short}</span>
              <span aria-hidden="true">{langB.flag}</span>
            </button>
          </div>
          <button
            type="button"
            disabled={busy || capture.phase === "stopping"}
            onClick={() => void toggleLive()}
            aria-pressed={capture.phase === "recording"}
            aria-label={capture.phase === "recording" ? "Parar microfone" : "Iniciar microfone"}
            className={cn(
              "flex size-14 shrink-0 items-center justify-center rounded-full text-white shadow-md",
              capture.phase === "recording" ? "bg-sky-700 ring-4 ring-sky-200" : "bg-sky-600",
            )}
          >
            <Mic className="size-6" />
          </button>
        </div>
      </footer>

      <LanguagePickerSheet
        open={picker === "a"}
        title="Idioma A"
        selected={languageA}
        exclude={languageB}
        onSelect={setLanguageA}
        onClose={() => setPicker(null)}
      />
      <LanguagePickerSheet
        open={picker === "b"}
        title="Idioma B"
        selected={languageB}
        exclude={languageA}
        onSelect={setLanguageB}
        onClose={() => setPicker(null)}
      />
      <ConversationSettingsSheet
        open={settingsOpen}
        value={settings}
        ttsSupported={tts.supported}
        onChange={setSettings}
        onClose={() => setSettingsOpen(false)}
      />
    </div>
  );
}

function ConversationPair({
  segment,
  view,
  showSpeech,
  onSpeak,
}: {
  segment: TranscriptSegment;
  view: TranscriptView;
  showSpeech: boolean;
  onSpeak: (text: string, lang: string) => void;
}) {
  return (
    <div className="space-y-2">
      {view !== "translation" ? (
        <Bubble
          text={segment.sourceText}
          tone="source"
          showSpeech={showSpeech}
          onSpeak={() => onSpeak(segment.sourceText, segment.sourceLanguage)}
        />
      ) : null}
      {view !== "original" && segment.translatedText ? (
        <Bubble
          text={segment.translatedText}
          tone="target"
          showSpeech={showSpeech}
          onSpeak={() => onSpeak(segment.translatedText, segment.targetLanguage)}
        />
      ) : null}
    </div>
  );
}

function BubbleColumn({
  segments,
  partial,
  waitingIndex,
  liveTranslation,
  side,
  showSpeech,
  onSpeak,
}: {
  segments: TranscriptSegment[];
  partial: { source: string; translation: string };
  waitingIndex: number;
  liveTranslation: string;
  side: "original" | "translation";
  showSpeech: boolean;
  onSpeak: (text: string, lang: string) => void;
}) {
  return (
    <div className="space-y-2">
      {segments.map((segment, index) => {
        const translatedText =
          segment.translatedText.trim() || (index === waitingIndex ? liveTranslation : "");
        return (
          <Bubble
            key={`${side}-${segment.id}`}
            text={side === "original" ? segment.sourceText : translatedText}
            tone={side === "original" ? "source" : "target"}
            showSpeech={showSpeech}
            onSpeak={() =>
              onSpeak(
                side === "original" ? segment.sourceText : translatedText,
                side === "original" ? segment.sourceLanguage : segment.targetLanguage,
              )
            }
          />
        );
      })}
      {(side === "original" ? partial.source : partial.translation) ? (
        <Bubble
          text={side === "original" ? partial.source : partial.translation}
          tone={side === "original" ? "source" : "target"}
          showSpeech={false}
          onSpeak={() => undefined}
        />
      ) : null}
    </div>
  );
}

function Bubble({
  text,
  tone,
  showSpeech,
  onSpeak,
}: {
  text: string;
  tone: "source" | "target";
  showSpeech: boolean;
  onSpeak: () => void;
}) {
  if (!text) {
    return null;
  }
  return (
    <div className={cn("flex items-end gap-1", tone === "target" ? "justify-start" : "justify-start")}>
      <p
        className={cn(
          "max-w-[92%] rounded-2xl px-3 py-2 text-sm leading-6",
          tone === "source" ? "bg-white text-zinc-900 shadow-sm" : "bg-sky-500 text-white",
        )}
      >
        {text}
      </p>
      {showSpeech ? (
        <button type="button" className="p-1 text-zinc-400" aria-label="Ouvir" onClick={onSpeak}>
          <Volume2 className="size-4" />
        </button>
      ) : null}
    </div>
  );
}

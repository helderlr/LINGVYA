"use client";

import { Check, MessageSquare, Mic, X } from "lucide-react";

import type { SpeechVoicePref } from "@/hooks/use-speech-playback";
import { cn } from "@/lib/utils";
import type { AudioSource } from "@/types/meeting";

export type ConversationSettings = {
  audioSource: AudioSource;
  floatingSubtitles: boolean;
  showSpeechButton: boolean;
  realtimeSpeech: boolean;
  /** Voz traduzida da OpenAI (WebRTC). Independente do TTS do browser. */
  playTranslationAudio: boolean;
  speakingRate: number;
  voicePref: SpeechVoicePref;
  splitScreen: boolean;
};

export function ConversationSettingsSheet({
  open,
  value,
  ttsSupported,
  onChange,
  onClose,
}: {
  open: boolean;
  value: ConversationSettings;
  ttsSupported: boolean;
  onChange: (next: ConversationSettings) => void;
  onClose: () => void;
}) {
  if (!open) {
    return null;
  }

  function set<K extends keyof ConversationSettings>(key: K, next: ConversationSettings[K]) {
    onChange({ ...value, [key]: next });
  }

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-[#1c1630] text-white">
      <header className="sticky top-0 flex items-center bg-[#1c1630] px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
        <h2 className="flex-1 text-center text-lg font-semibold">Configurações</h2>
        <button type="button" onClick={onClose} className="absolute right-3 rounded-full p-2" aria-label="Fechar">
          <X className="size-5" />
        </button>
      </header>

      <div className="space-y-6 px-4 pb-10">
        <section>
          <p className="mb-2 text-xs font-medium uppercase tracking-wide text-white/50">Modo</p>
          <div className="overflow-hidden rounded-2xl bg-white/8">
            <button
              type="button"
              onClick={() => set("audioSource", "microphone")}
              className="flex min-h-14 w-full items-center gap-3 border-b border-white/10 px-4"
            >
              <Mic className="size-5 text-sky-300" />
              <span className="flex-1 text-left">Microfone no app</span>
              {value.audioSource === "microphone" ? <Check className="size-5 text-sky-300" /> : null}
            </button>
            <label className="flex min-h-14 items-center gap-3 px-4">
              <MessageSquare className="size-5 text-sky-300" />
              <span className="flex-1">Legendas flutuantes</span>
              <Toggle checked={value.floatingSubtitles} onChange={(checked) => set("floatingSubtitles", checked)} />
            </label>
          </div>
          <p className="mt-2 text-xs leading-5 text-white/45">
            No iPhone e no Android o microfone só funciona depois da permissão do sistema (Safari/Chrome).
            Não há captura do áudio interno de Zoom/Meet no celular.
          </p>
        </section>

        <section>
          <p className="mb-2 text-xs font-medium uppercase tracking-wide text-white/50">Fala</p>
          <div className="space-y-1 overflow-hidden rounded-2xl bg-white/8">
            <label className="flex min-h-16 items-start gap-3 px-4 py-3">
              <span className="flex-1">
                <span className="block">Mostrar botão de áudio</span>
                <span className="text-xs text-white/45">Ícone de alto-falante ao lado de cada trecho.</span>
              </span>
              <Toggle checked={value.showSpeechButton} onChange={(checked) => set("showSpeechButton", checked)} />
            </label>
            <label className="flex min-h-16 items-start gap-3 border-t border-white/10 px-4 py-3">
              <span className="flex-1">
                <span className="block">Fala em tempo real</span>
                <span className="text-xs text-white/45">
                  Lê a tradução em voz alta. Use fones no celular. Depende das vozes do iOS/Android.
                </span>
              </span>
              <Toggle
                checked={value.realtimeSpeech && ttsSupported}
                onChange={(checked) => set("realtimeSpeech", checked && ttsSupported)}
              />
            </label>
            <label className="flex min-h-16 items-start gap-3 border-t border-white/10 px-4 py-3">
              <span className="flex-1">
                <span className="block">Áudio da tradução (OpenAI)</span>
                <span className="text-xs text-white/45">
                  Silencia a voz automática da sessão Realtime. Não afecta legendas nem o microfone.
                </span>
              </span>
              <Toggle
                checked={value.playTranslationAudio}
                onChange={(checked) => set("playTranslationAudio", checked)}
              />
            </label>
            <div className="border-t border-white/10 px-4 py-4">
              <div className="mb-2 flex justify-between text-sm">
                <span>Velocidade da fala</span>
                <span className="tabular-nums">{value.speakingRate.toFixed(1)}x</span>
              </div>
              <input
                type="range"
                min={0.7}
                max={1.8}
                step={0.1}
                value={value.speakingRate}
                onChange={(event) => set("speakingRate", Number(event.target.value))}
                className="h-2 w-full accent-sky-400"
              />
            </div>
          </div>
        </section>

        <section>
          <p className="mb-2 text-xs font-medium uppercase tracking-wide text-white/50">Visualização</p>
          <label className="flex min-h-16 items-start gap-3 rounded-2xl bg-white/8 px-4 py-3">
            <span className="flex-1">
              <span className="block">Tela dividida</span>
              <span className="text-xs text-white/45">Original e tradução em colunas (melhor no tablet/desktop).</span>
            </span>
            <Toggle checked={value.splitScreen} onChange={(checked) => set("splitScreen", checked)} />
          </label>
        </section>
      </div>
    </div>
  );
}

function Toggle({ checked, onChange }: { checked: boolean; onChange: (value: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={cn(
        "relative h-7 w-12 shrink-0 rounded-full transition",
        checked ? "bg-sky-400" : "bg-white/20",
      )}
    >
      <span
        className={cn(
          "absolute top-0.5 size-6 rounded-full bg-white transition",
          checked ? "left-5.5" : "left-0.5",
        )}
        style={{ left: checked ? "1.35rem" : "0.15rem" }}
      />
    </button>
  );
}

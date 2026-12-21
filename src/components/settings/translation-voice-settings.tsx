"use client";

import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useSpeechPrefs } from "@/hooks/use-speech-prefs";
import { useTranslationVoicePref } from "@/hooks/use-translation-voice-pref";
import type { SpeechVoicePref } from "@/hooks/use-speech-playback";

const VOICE_OPTIONS: Array<{ value: SpeechVoicePref; label: string }> = [
  { value: "auto", label: "Automática" },
  { value: "female", label: "Feminina" },
  { value: "male", label: "Masculina" },
];

export function TranslationVoiceSettings() {
  const { playTranslationAudio, setPlayTranslationAudio } = useTranslationVoicePref();
  const speech = useSpeechPrefs();
  const ttsSupported = typeof window !== "undefined" && "speechSynthesis" in window;

  return (
    <section className="space-y-5 rounded-2xl border border-border bg-card p-5">
      <div className="space-y-3">
        <h2 className="text-base font-semibold">Voz da tradução (OpenAI)</h2>
        <p className="text-sm leading-6 text-muted-foreground">
          Voz automática da sessão Realtime. Vale para a sala de idiomas fixos e para a bidirecional, neste
          aparelho. Desligada, legendas, microfone e gravação continuam iguais.
        </p>
        <div className="flex items-center justify-between gap-4">
          <Label htmlFor="translation-voice">Ouvir a voz da tradução</Label>
          <Switch
            id="translation-voice"
            checked={playTranslationAudio}
            onCheckedChange={setPlayTranslationAudio}
          />
        </div>
      </div>

      <div className="space-y-3 border-t border-border pt-5">
        <h2 className="text-base font-semibold">Leitura por voz do browser</h2>
        <p className="text-sm leading-6 text-muted-foreground">
          Lê a tradução em voz alta com as vozes do iPhone/Android («Fala em tempo real»). Funciona nas duas
          salas. Use fones para evitar eco. É independente da voz da OpenAI acima.
        </p>
        <div className="flex items-center justify-between gap-4">
          <Label htmlFor="browser-tts">Fala em tempo real</Label>
          <Switch
            id="browser-tts"
            checked={speech.realtimeSpeech && ttsSupported}
            disabled={!ttsSupported}
            onCheckedChange={(checked) => speech.update({ realtimeSpeech: checked })}
          />
        </div>
        {!ttsSupported ? (
          <p className="text-xs text-muted-foreground">Este browser não suporta leitura por voz.</p>
        ) : null}
        <div>
          <div className="mb-2 flex justify-between text-sm">
            <Label htmlFor="browser-tts-rate">Velocidade da fala</Label>
            <span className="tabular-nums">{speech.speakingRate.toFixed(1)}x</span>
          </div>
          <input
            id="browser-tts-rate"
            type="range"
            min={0.7}
            max={1.8}
            step={0.1}
            value={speech.speakingRate}
            onChange={(event) => speech.update({ speakingRate: Number(event.target.value) })}
            className="h-2 w-full accent-primary"
          />
        </div>
        <div className="flex items-center justify-between gap-4">
          <Label htmlFor="browser-tts-voice">Voz</Label>
          <select
            id="browser-tts-voice"
            value={speech.voicePref}
            onChange={(event) => speech.update({ voicePref: event.target.value as SpeechVoicePref })}
            className="h-10 rounded-xl border border-border bg-background px-3 text-sm"
          >
            {VOICE_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
      </div>
    </section>
  );
}

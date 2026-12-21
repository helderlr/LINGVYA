"use client";

import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useTranslationVoicePref } from "@/hooks/use-translation-voice-pref";

export function TranslationVoiceSettings() {
  const { playTranslationAudio, setPlayTranslationAudio } = useTranslationVoicePref();

  return (
    <section className="space-y-3 rounded-2xl border border-border bg-card p-5">
      <h2 className="text-base font-semibold">Voz da tradução</h2>
      <p className="text-sm leading-6 text-muted-foreground">
        Vale para a sala de idiomas fixos e para a bidirecional, neste aparelho. Desligado, a voz traduzida
        da OpenAI fica em silêncio; legendas, microfone e gravação continuam iguais. A leitura por voz do
        browser («Fala em tempo real») é outro controlo, na sala bidirecional.
      </p>
      <div className="flex items-center justify-between gap-4">
        <Label htmlFor="translation-voice">Ouvir a voz da tradução (OpenAI)</Label>
        <Switch
          id="translation-voice"
          checked={playTranslationAudio}
          onCheckedChange={setPlayTranslationAudio}
        />
      </div>
    </section>
  );
}

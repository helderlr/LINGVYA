"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Switch } from "@/components/ui/switch";
import { AUDIO_SOURCE_LABELS } from "@/lib/labels";
import { LANGUAGE_LIST_NOTICE, MOCK_LANGUAGES } from "@/lib/mocks/catalog";
import { AUDIO_SOURCES, type AudioSource, type TranslationMode } from "@/types/meeting";
import { cn } from "@/lib/utils";

export function NewMeetingForm() {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [mode, setMode] = useState<TranslationMode>("FIXED");
  const [languageA, setLanguageA] = useState("pt-BR");
  const [languageB, setLanguageB] = useState("en-US");
  const [source, setSource] = useState<AudioSource>("microphone");
  const [recordAudio, setRecordAudio] = useState(true);
  const [translate, setTranslate] = useState(true);
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function createMeeting(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (languageA === languageB) {
      setError("Escolha dois idiomas diferentes.");
      return;
    }

    if (!consent) {
      setError("Confirme o aviso aos participantes.");
      return;
    }

    setPending(true);
    setError("");

    try {
      const response = await fetch("/api/meetings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim() || undefined,
          mode,
          languageA,
          languageB,
          audioSource: source,
          recordingEnabled: recordAudio,
          translationEnabled: translate,
          consentAccepted: true,
        }),
      });
      const data = (await response.json()) as {
        error?: string;
        meeting?: { id: string };
      };

      if (!response.ok || !data.meeting) {
        setError(data.error ?? "Não foi possível criar a reunião.");
        return;
      }

      const params = new URLSearchParams({
        mode,
        from: languageA,
        to: languageB,
        title: title.trim() || "Reunião sem título",
        source,
        record: recordAudio ? "1" : "0",
        translate: translate ? "1" : "0",
      });

      router.push(`/reunioes/${data.meeting.id}/ao-vivo?${params.toString()}`);
      router.refresh();
    } catch {
      setError("Falha de rede. Tente novamente.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={createMeeting} className="space-y-6" noValidate>
      <p
        role="status"
        className="rounded-2xl border border-border bg-card px-4 py-3 text-sm leading-6 text-muted-foreground"
      >
        A reunião é salva na sua conta. Na sala: captura, Realtime (se `OPENAI_API_KEY`) e upload
        Spaces (se `S3_*` estiver no servidor).
      </p>

      <div className="space-y-2">
        <Label htmlFor="title">Título</Label>
        <Input
          id="title"
          value={title}
          maxLength={120}
          placeholder="Opcional. Um título pode ser sugerido depois."
          onChange={(event) => setTitle(event.target.value)}
          disabled={pending}
        />
      </div>

      <fieldset className="space-y-3">
        <legend className="text-sm font-medium">Modo de tradução</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          <ModeCard
            selected={mode === "FIXED"}
            title="Idiomas fixos"
            description="A fala segue sempre da origem para o destino."
            onSelect={() => setMode("FIXED")}
          />
          <ModeCard
            selected={mode === "BIDIRECTIONAL"}
            title="Bidirecional"
            description="Sala ao vivo A⇄B: microfone, tela e leitura em voz alta."
            onSelect={() => setMode("BIDIRECTIONAL")}
          />
        </div>
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="language-a">{mode === "FIXED" ? "Idioma de origem" : "Idioma A"}</Label>
          <NativeSelect
            id="language-a"
            value={languageA}
            onChange={(event) => setLanguageA(event.target.value)}
            disabled={pending}
          >
            {MOCK_LANGUAGES.map((language) => (
              <option key={language.code} value={language.code}>
                {language.label}
              </option>
            ))}
          </NativeSelect>
        </div>
        <div className="space-y-2">
          <Label htmlFor="language-b">{mode === "FIXED" ? "Idioma de destino" : "Idioma B"}</Label>
          <NativeSelect
            id="language-b"
            value={languageB}
            onChange={(event) => setLanguageB(event.target.value)}
            disabled={pending}
          >
            {MOCK_LANGUAGES.map((language) => (
              <option key={language.code} value={language.code}>
                {language.label}
              </option>
            ))}
          </NativeSelect>
        </div>
      </div>
      <p className="text-sm text-muted-foreground">{LANGUAGE_LIST_NOTICE}</p>
      {mode === "FIXED" ? (
        <Button
          type="button"
          variant="outline"
          disabled={pending}
          onClick={() => {
            setLanguageA(languageB);
            setLanguageB(languageA);
          }}
        >
          Trocar origem e destino
        </Button>
      ) : null}

      <fieldset className="space-y-3">
        <legend className="text-sm font-medium">Fonte de áudio</legend>
        <div className="grid gap-2">
          {AUDIO_SOURCES.map((option) => (
            <label
              key={option}
              className={cn(
                "flex cursor-pointer items-start gap-3 rounded-2xl border px-4 py-3",
                source === option ? "border-primary bg-accent" : "border-border bg-card",
              )}
            >
              <input
                type="radio"
                name="audio-source"
                value={option}
                checked={source === option}
                onChange={() => setSource(option)}
                className="mt-1"
                disabled={pending}
              />
              <span>
                <span className="block text-sm font-medium">{AUDIO_SOURCE_LABELS[option]}</span>
                <span className="block text-sm text-muted-foreground">
                  {option === "microphone"
                    ? "Fonte principal no celular."
                    : "No computador, depende do navegador e da escolha de compartilhar o áudio."}
                </span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className="space-y-4 rounded-2xl border border-border bg-card p-4">
        <ToggleRow
          id="record-audio"
          label="Gravar áudio"
          description="Se estiver ligada, a sala grava partes locais com MediaRecorder."
          checked={recordAudio}
          onCheckedChange={setRecordAudio}
        />
        <ToggleRow
          id="translate"
          label="Tradução simultânea"
          description="A preferência é salva. O provedor de tradução ainda não está ligado."
          checked={translate}
          onCheckedChange={setTranslate}
        />
        <ToggleRow
          id="speakers"
          label="Identificar locutores"
          description="A identificação automática depende do provedor e não está ligada."
          checked={false}
          disabled
          onCheckedChange={() => undefined}
        />
      </div>

      <label className="flex items-start gap-3 text-sm leading-6">
        <input
          type="checkbox"
          checked={consent}
          onChange={(event) => setConsent(event.target.checked)}
          className="mt-1 size-4"
          disabled={pending}
        />
        <span>
          Vou avisar as pessoas participantes de que a conversa pode ser transcrita e gravada.
        </span>
      </label>

      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}

      <Button type="submit" size="lg" className="w-full sm:w-auto" disabled={pending}>
        {pending ? "Criando reunião…" : "Abrir sala"}
      </Button>
    </form>
  );
}

function ModeCard({
  selected,
  title,
  description,
  onSelect,
}: {
  selected: boolean;
  title: string;
  description: string;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onSelect}
      className={cn(
        "rounded-2xl border p-4 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        selected ? "border-primary bg-accent" : "border-border bg-card",
      )}
    >
      <span className="block font-medium">{title}</span>
      <span className="mt-1 block text-sm text-muted-foreground">{description}</span>
    </button>
  );
}

function ToggleRow({
  id,
  label,
  description,
  checked,
  disabled = false,
  onCheckedChange,
}: {
  id: string;
  label: string;
  description: string;
  checked: boolean;
  disabled?: boolean;
  onCheckedChange: (checked: boolean) => void;
}) {
  return (
    <div className="flex items-start justify-between gap-4">
      <div>
        <Label htmlFor={id}>{label}</Label>
        <p className="mt-1 text-sm text-muted-foreground">{description}</p>
      </div>
      <Switch
        id={id}
        checked={checked}
        disabled={disabled}
        onCheckedChange={onCheckedChange}
        aria-label={label}
      />
    </div>
  );
}

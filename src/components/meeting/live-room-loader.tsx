"use client";

import { useParams, useSearchParams } from "next/navigation";

import { BidirectionalLiveStudio } from "@/components/meeting/bidirectional-live-studio";
import { LiveRoom } from "@/components/meeting/live-room";
import { AUDIO_SOURCES, type AudioSource, type TranslationMode } from "@/types/meeting";

function readMode(value: string | null, fallback: TranslationMode): TranslationMode {
  if (value === "FIXED" || value === "BIDIRECTIONAL") {
    return value;
  }
  return fallback;
}

function readSource(value: string | null): AudioSource {
  if (value && (AUDIO_SOURCES as readonly string[]).includes(value)) {
    return value as AudioSource;
  }
  return "microphone";
}

export function LiveRoomLoader() {
  const params = useParams<{ id: string }>();
  const search = useSearchParams();
  const meetingId = params.id;
  const mode = readMode(search.get("mode"), "FIXED");
  const languageA = search.get("from") ?? "pt-BR";
  const languageB = search.get("to") ?? "en-US";
  const title = search.get("title") ?? "Reunião sem título";
  const audioSource = readSource(search.get("source"));
  const recordingEnabled = search.get("record") !== "0";
  const translationEnabled = search.get("translate") !== "0";
  const partMsRaw = Number(search.get("partMs"));
  const partDurationMs =
    Number.isFinite(partMsRaw) && partMsRaw >= 3000 ? Math.min(partMsRaw, 120_000) : 60_000;

  if (mode === "BIDIRECTIONAL") {
    return (
      <BidirectionalLiveStudio
        meetingId={meetingId}
        title={title}
        languageA={languageA}
        languageB={languageB}
        audioSource={audioSource}
        recordingEnabled={recordingEnabled}
      />
    );
  }

  return (
    <LiveRoom
      meetingId={meetingId}
      title={title}
      mode={mode}
      languageA={languageA}
      languageB={languageB}
      audioSource={audioSource}
      recordingEnabled={recordingEnabled}
      translationEnabled={translationEnabled}
      partDurationMs={partDurationMs}
    />
  );
}

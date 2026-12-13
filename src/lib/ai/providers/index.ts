import { DeepgramProvider } from "@/lib/ai/providers/deepgram";
import { GoogleSpeechProvider } from "@/lib/ai/providers/google-speech";
import { MoonshineProvider } from "@/lib/ai/providers/moonshine";
import { OpenAIAudioProvider } from "@/lib/ai/providers/openai-audio";
import { OpenAIRealtimeProvider } from "@/lib/ai/providers/openai-realtime";
import type { AiProviderAdapter, FeatureName } from "@/lib/ai/providers/types";
import { WhisperProvider } from "@/lib/ai/providers/whisper";

export const AI_ADAPTERS: AiProviderAdapter[] = [
  OpenAIRealtimeProvider,
  OpenAIAudioProvider,
  WhisperProvider,
  GoogleSpeechProvider,
  DeepgramProvider,
  MoonshineProvider,
];

export function adapterByCode(code: string): AiProviderAdapter | undefined {
  return AI_ADAPTERS.find((item) => item.code === code);
}

export const FEATURE_LABELS: Record<FeatureName, string> = {
  TRANSCRIPTION: "Transcrição",
  TRANSLATION: "Tradução",
  REALTIME_AUDIO: "Áudio em tempo real",
  LANGUAGE_ID: "Identificação de idioma",
  SPEAKER_ID: "Identificação de locutores",
};

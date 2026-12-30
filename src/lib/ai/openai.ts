import { createHash } from "node:crypto";

import { getApiKeyForProvider } from "@/lib/ai/providers/manager";
import { getEnv } from "@/lib/env";

const OPENAI_BASE = "https://api.openai.com/v1";

export function getOpenAiApiKey(): string | null {
  const key = process.env.OPENAI_API_KEY?.trim();
  return key ? key : null;
}

export async function resolveOpenAiApiKey(): Promise<string | null> {
  return (
    (await getApiKeyForProvider("openai-realtime")) ||
    (await getApiKeyForProvider("openai-audio")) ||
    (await getApiKeyForProvider("whisper"))
  );
}

export function requireOpenAiApiKey(): string {
  const key = getOpenAiApiKey();
  if (!key) {
    throw new Error("OPENAI_API_KEY não configurada no servidor.");
  }
  getEnv();
  return key;
}

export async function requireResolvedOpenAiApiKey(): Promise<string> {
  const key = await resolveOpenAiApiKey();
  if (!key) {
    throw new Error("OPENAI_NOT_CONFIGURED");
  }
  getEnv();
  return key;
}

export function safetyIdentifierForUser(userId: string): string {
  return createHash("sha256").update(`lingvya:${userId}`).digest("hex").slice(0, 64);
}

export type TranslationClientSecretResponse = {
  value: string;
  expires_at: number;
  session: {
    id: string;
    type?: string;
    model?: string;
    audio?: unknown;
  };
};

export async function createTranslationClientSecret(input: {
  userId: string;
  outputLanguage: string;
  includeInputTranscription?: boolean;
}): Promise<TranslationClientSecretResponse> {
  const apiKey = await resolveOpenAiApiKey();
  if (!apiKey) {
    throw new Error("Chave OpenAI ausente (admin do provedor ou OPENAI_API_KEY).");
  }
  getEnv();

  const audio: {
    input?: { transcription: { model: string } };
    output: { language: string };
  } = {
    output: { language: input.outputLanguage },
  };

  if (input.includeInputTranscription !== false) {
    audio.input = {
      transcription: {
        model: "gpt-realtime-whisper",
      },
    };
  }

  const body = {
    expires_after: {
      anchor: "created_at",
      seconds: 600,
    },
    session: {
      model: "gpt-realtime-translate",
      audio,
    },
  };

  const response = await fetch(`${OPENAI_BASE}/realtime/translations/client_secrets`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      "OpenAI-Safety-Identifier": safetyIdentifierForUser(input.userId),
    },
    body: JSON.stringify(body),
  });

  const payload = (await response.json()) as TranslationClientSecretResponse & {
    error?: { message?: string };
  };

  if (!response.ok) {
    throw new Error(payload.error?.message ?? "Falha ao criar segredo efêmero de tradução.");
  }

  if (!payload.value) {
    throw new Error("Resposta de client_secrets sem valor efêmero.");
  }

  return payload;
}

export const TRANSLATION_CALLS_URL = `${OPENAI_BASE}/realtime/translations/calls`;

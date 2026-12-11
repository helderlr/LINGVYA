import { getOpenAiApiKey, requireOpenAiApiKey, safetyIdentifierForUser } from "@/lib/ai/openai";

const OPENAI_BASE = "https://api.openai.com/v1";

export function getPostMeetingModel(): string {
  return process.env.OPENAI_POST_MEETING_MODEL?.trim() || "gpt-4o-mini";
}

export async function createStructuredChatCompletion<T>(input: {
  userId: string;
  system: string;
  user: string;
  schemaName: string;
  schema: Record<string, unknown>;
  model?: string;
}): Promise<{ data: T; model: string; usage?: { promptTokens?: number; completionTokens?: number } }> {
  if (!getOpenAiApiKey()) {
    throw new Error("OPENAI_NOT_CONFIGURED");
  }
  const apiKey = requireOpenAiApiKey();
  const model = input.model ?? getPostMeetingModel();

  const response = await fetch(`${OPENAI_BASE}/chat/completions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      "OpenAI-Safety-Identifier": safetyIdentifierForUser(input.userId),
    },
    body: JSON.stringify({
      model,
      temperature: 0.2,
      messages: [
        { role: "system", content: input.system },
        { role: "user", content: input.user },
      ],
      response_format: {
        type: "json_schema",
        json_schema: {
          name: input.schemaName,
          strict: true,
          schema: input.schema,
        },
      },
    }),
  });

  const payload = (await response.json()) as {
    error?: { message?: string };
    model?: string;
    choices?: Array<{ message?: { content?: string | null } }>;
    usage?: { prompt_tokens?: number; completion_tokens?: number };
  };

  if (!response.ok) {
    throw new Error(payload.error?.message ?? "Falha na chamada de IA pós-reunião.");
  }

  const content = payload.choices?.[0]?.message?.content;
  if (!content) {
    throw new Error("Resposta da IA sem conteúdo JSON.");
  }

  return {
    data: JSON.parse(content) as T,
    model: payload.model ?? model,
    usage: {
      promptTokens: payload.usage?.prompt_tokens,
      completionTokens: payload.usage?.completion_tokens,
    },
  };
}

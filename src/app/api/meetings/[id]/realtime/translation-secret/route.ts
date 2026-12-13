import { AuthRequiredError, requireUser } from "@/lib/auth/session";
import { createTranslationClientSecret, resolveOpenAiApiKey } from "@/lib/ai/openai";
import { assertRealtimeOutputLanguage } from "@/lib/ai/languages";
import { getApiKeyForProvider } from "@/lib/ai/providers/manager";
import { jsonError, jsonOk } from "@/lib/http";
import { getMeetingForUser, MeetingError } from "@/lib/meetings/service";
import { shouldInterruptUser } from "@/lib/schedules/engine";
import { z } from "zod";

type RouteContext = { params: Promise<{ id: string }> };

const bodySchema = z.object({
  outputLanguage: z.string().min(2).max(16),
  direction: z.enum(["fixed", "a_to_b", "b_to_a"]).optional(),
});

export async function POST(request: Request, context: RouteContext) {
  try {
    if (!(await resolveOpenAiApiKey())) {
      return jsonError(
        "Chave OpenAI ausente (guarde em Administração ou OPENAI_API_KEY). A captura local continua disponível.",
        503,
        "OPENAI_NOT_CONFIGURED",
      );
    }

    const user = await requireUser();
    const realtimeKey = await getApiKeyForProvider("openai-realtime");
    if (!realtimeKey) {
      return jsonError("Provedor OpenAI Realtime sem credencial ou inativo.", 503, "PROVIDER_DISABLED");
    }
    const halt = await shouldInterruptUser(user.id);
    if (halt.interrupt) {
      return jsonError(
        `${halt.reason ?? "Limite de agendamento atingido."} A gravação já capturada permanece guardada.`,
        429,
        "SCHEDULE_BUDGET",
      );
    }
    const { id } = await context.params;
    const meeting = await getMeetingForUser(user.id, id);

    if (!meeting.translationEnabled) {
      return jsonError("Tradução desligada nesta reunião.", 400, "TRANSLATION_DISABLED");
    }

    const parsed = bodySchema.safeParse(await request.json());
    if (!parsed.success) {
      return jsonError(parsed.error.issues[0]?.message ?? "Pedido inválido.", 400, "VALIDATION");
    }

    const outputLanguage = assertRealtimeOutputLanguage(parsed.data.outputLanguage);
    const secret = await createTranslationClientSecret({
      userId: user.id,
      outputLanguage,
      includeInputTranscription: true,
    });

    return jsonOk({
      clientSecret: secret.value,
      expiresAt: secret.expires_at,
      sessionId: secret.session.id,
      model: secret.session.model ?? "gpt-realtime-translate",
      outputLanguage,
      meetingId: meeting.id,
      callsUrl: "https://api.openai.com/v1/realtime/translations/calls",
    });
  } catch (error) {
    if (error instanceof AuthRequiredError) {
      return jsonError(error.message, 401, "UNAUTHORIZED");
    }
    if (error instanceof MeetingError) {
      return jsonError(error.message, error.code === "NOT_FOUND" ? 404 : 400, error.code);
    }
    if (error instanceof Error && error.message.includes("não está entre os idiomas")) {
      return jsonError(error.message, 400, "UNSUPPORTED_LANGUAGE");
    }
    console.error("translation-secret failed");
    return jsonError(
      error instanceof Error ? error.message : "Falha ao criar credencial efêmera.",
      502,
      "OPENAI_ERROR",
    );
  }
}

import { AuthRequiredError, requireUser } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { jsonError, jsonOk } from "@/lib/http";

/** Definições das salas (microfone e vozes) definidas pelo admin para este utilizador. */
export async function GET() {
  try {
    const user = await requireUser();
    const row = await prisma.user.findUnique({
      where: { id: user.id },
      select: {
        adminMicMode: true,
        adminTranslationVoice: true,
        adminSpeechEnabled: true,
        adminSpeechRate: true,
        adminSpeechVoice: true,
      },
    });
    const voice = row?.adminSpeechVoice;
    return jsonOk({
      micMode: row?.adminMicMode === "ambient" ? "ambient" : "voice",
      translationVoice: row?.adminTranslationVoice ?? true,
      speechEnabled: row?.adminSpeechEnabled ?? false,
      speechRate: row?.adminSpeechRate ?? 1,
      speechVoice: voice === "male" || voice === "female" ? voice : "auto",
    });
  } catch (error) {
    if (error instanceof AuthRequiredError) {
      return jsonError(error.message, 401, "UNAUTHORIZED");
    }
    throw error;
  }
}

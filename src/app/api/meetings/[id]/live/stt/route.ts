import { AuthRequiredError, requireUser } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { jsonError, jsonOk } from "@/lib/http";
import { getMeetingForUser, MeetingError } from "@/lib/meetings/service";
import { resolveLivePipeline } from "@/lib/ai/providers/pipeline";
import { runAudioTranslation, runTranscription } from "@/lib/ai/providers/run-stt";
import { shouldInterruptUser } from "@/lib/schedules/engine";
import { recordUsageEvent } from "@/lib/usage/service";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: RouteContext) {
  try {
    const user = await requireUser();
    const halt = await shouldInterruptUser(user.id);
    if (halt.interrupt) {
      return jsonError(
        `${halt.reason ?? "Limite atingido."} Os dados já capturados permanecem guardados.`,
        429,
        "SCHEDULE_BUDGET",
      );
    }
    const { id } = await context.params;
    const meeting = await getMeetingForUser(user.id, id);
    const form = await request.formData();
    const file = form.get("audio");
    if (!(file instanceof File) || file.size < 64) {
      return jsonError("Áudio ausente.", 400);
    }
    const languageA = String(form.get("languageA") ?? "pt-BR");
    const languageB = String(form.get("languageB") ?? "en-US");
    const translate = String(form.get("translate") ?? "1") !== "0" && meeting.translationEnabled;

    const pipeline = await resolveLivePipeline({
      translationEnabled: translate,
      targetLanguage: languageB,
    });
    const buffer = Buffer.from(await file.arrayBuffer());
    const mimeType = file.type || "audio/webm";
    const config = await prisma.aiProviderConfig.findUnique({
      where: { code: pipeline.transcriptionCode },
    });

    const stt = await runTranscription(pipeline.transcriptionCode, {
      audio: buffer,
      mimeType,
      fileName: file.name || "chunk.webm",
      languageHint: languageA,
      alternativeLanguage: languageB,
      detectLanguage: pipeline.detectLanguage,
      diarize: pipeline.diarize,
      model: config?.model,
      targetLanguage: languageB,
    });

    let translatedText = stt.translatedText ?? "";
    if (pipeline.translateAudio && !translatedText) {
      const translated = await runAudioTranslation(pipeline.translationCode ?? "whisper", {
        audio: buffer,
        mimeType,
        fileName: file.name || "chunk.webm",
        model: "whisper-1",
      });
      translatedText = translated.translatedText || translated.text;
    }

    const seconds = stt.durationSeconds ?? Math.max(1, file.size / 16000);
    await recordUsageEvent({
      userId: user.id,
      meetingId: meeting.id,
      eventType: "live.stt",
      quantity: seconds,
      unit: "SECONDS",
      provider: pipeline.transcriptionCode,
      model: config?.model,
    });

    return jsonOk({
      text: stt.text,
      translatedText,
      language: stt.language ?? languageA,
      confidence: stt.confidence,
      speakerLabel: stt.speakerLabel,
      provider: pipeline.transcriptionName,
      translationNote: pipeline.translationNote,
    });
  } catch (error) {
    if (error instanceof AuthRequiredError) {
      return jsonError(error.message, 401, "UNAUTHORIZED");
    }
    if (error instanceof MeetingError) {
      return jsonError(error.message, error.code === "NOT_FOUND" ? 404 : 400, error.code);
    }
    return jsonError(error instanceof Error ? error.message : "Falha na transcrição.", 502, "STT_ERROR");
  }
}

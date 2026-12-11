import { prisma } from "@/lib/db";
import { getMeetingForUser, MeetingError } from "@/lib/meetings/service";
import {
  upsertSegmentSchema,
  type UpsertSegmentInput,
} from "@/lib/validation/segments";

export async function upsertFinalSegment(
  userId: string,
  meetingId: string,
  raw: UpsertSegmentInput,
) {
  const parsed = upsertSegmentSchema.safeParse(raw);
  if (!parsed.success) {
    throw new MeetingError(parsed.error.issues[0]?.message ?? "Segmento inválido.", "VALIDATION");
  }

  await getMeetingForUser(userId, meetingId);

  if (!parsed.data.isFinal) {
    throw new MeetingError("Somente segmentos finais são persistidos.", "VALIDATION");
  }

  return prisma.transcriptSegment.upsert({
    where: {
      meetingId_sequence: {
        meetingId,
        sequence: parsed.data.sequence,
      },
    },
    create: {
      meetingId,
      sequence: parsed.data.sequence,
      sourceText: parsed.data.sourceText,
      translatedText: parsed.data.translatedText,
      sourceLanguage: parsed.data.sourceLanguage,
      targetLanguage: parsed.data.targetLanguage,
      languageDetectionConfidence: parsed.data.languageDetectionConfidence ?? null,
      speakerLabel: parsed.data.speakerLabel ?? null,
      startMs: parsed.data.startMs ?? null,
      endMs: parsed.data.endMs ?? null,
      isFinal: true,
    },
    update: {
      sourceText: parsed.data.sourceText,
      translatedText: parsed.data.translatedText,
      sourceLanguage: parsed.data.sourceLanguage,
      targetLanguage: parsed.data.targetLanguage,
      languageDetectionConfidence: parsed.data.languageDetectionConfidence ?? null,
      speakerLabel: parsed.data.speakerLabel ?? null,
      startMs: parsed.data.startMs ?? null,
      endMs: parsed.data.endMs ?? null,
      isFinal: true,
    },
  });
}

export async function listFinalSegments(userId: string, meetingId: string) {
  await getMeetingForUser(userId, meetingId);
  return prisma.transcriptSegment.findMany({
    where: { meetingId, isFinal: true },
    orderBy: { sequence: "asc" },
  });
}

import type { Meeting, MeetingStatus } from "@prisma/client";

import { prisma } from "@/lib/db";
import {
  listStatusToDb,
  mapMeetingToListItem,
  toDbAudioSource,
  toDbMode,
  type MeetingListItem,
} from "@/lib/meetings/mappers";
import {
  createMeetingSchema,
  listMeetingsQuerySchema,
  updateMeetingSchema,
  type CreateMeetingInput,
  type UpdateMeetingInput,
} from "@/lib/validation/meeting";

export class MeetingError extends Error {
  constructor(
    message: string,
    readonly code: "VALIDATION" | "NOT_FOUND" | "FORBIDDEN" | "LIMIT_EXCEEDED",
  ) {
    super(message);
    this.name = "MeetingError";
  }
}

function languagesForMode(input: CreateMeetingInput) {
  if (input.mode === "FIXED") {
    return {
      sourceLanguage: input.languageA,
      targetLanguage: input.languageB,
      languageA: input.languageA,
      languageB: input.languageB,
    };
  }

  return {
    sourceLanguage: null,
    targetLanguage: null,
    languageA: input.languageA,
    languageB: input.languageB,
  };
}

export async function createMeeting(userId: string, raw: CreateMeetingInput): Promise<Meeting> {
  const parsed = createMeetingSchema.safeParse(raw);
  if (!parsed.success) {
    throw new MeetingError(parsed.error.issues[0]?.message ?? "Dados inválidos.", "VALIDATION");
  }

  try {
    const { assertCanCreateMeeting } = await import("@/lib/usage/service");
    await assertCanCreateMeeting(userId);
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "LIMIT_EXCEEDED") {
      throw new MeetingError(
        error instanceof Error ? error.message : "Limite de uso atingido.",
        "LIMIT_EXCEEDED",
      );
    }
    throw error;
  }

  const langs = languagesForMode(parsed.data);
  const title = parsed.data.title?.trim() || "Reunião sem título";

  return prisma.meeting.create({
    data: {
      userId,
      title,
      sourceMode: toDbMode(parsed.data.mode),
      ...langs,
      audioSource: toDbAudioSource(parsed.data.audioSource),
      recordingEnabled: parsed.data.recordingEnabled,
      translationEnabled: parsed.data.translationEnabled,
      consentAcceptedAt: new Date(),
      status: "PREPARING",
      transcriptionStatus: "IDLE",
      translationStatus: parsed.data.translationEnabled ? "IDLE" : "SKIPPED",
    },
  });
}

export async function listMeetings(
  userId: string,
  query: unknown = {},
): Promise<MeetingListItem[]> {
  const parsed = listMeetingsQuerySchema.safeParse(query);
  if (!parsed.success) {
    throw new MeetingError(parsed.error.issues[0]?.message ?? "Filtro inválido.", "VALIDATION");
  }

  const limit = parsed.data.limit ?? 50;
  const fromDate = parsed.data.from ? new Date(parsed.data.from) : null;
  const toDate = parsed.data.to ? new Date(parsed.data.to) : null;

  const meetings = await prisma.meeting.findMany({
    where: {
      userId,
      ...(parsed.data.mode ? { sourceMode: toDbMode(parsed.data.mode) } : {}),
      ...(parsed.data.status ? { status: { in: listStatusToDb(parsed.data.status) } } : {}),
      ...(parsed.data.language
        ? {
            OR: [
              { languageA: parsed.data.language },
              { languageB: parsed.data.language },
              { sourceLanguage: parsed.data.language },
              { targetLanguage: parsed.data.language },
            ],
          }
        : {}),
      ...(fromDate || toDate
        ? {
            OR: [
              {
                startedAt: {
                  ...(fromDate ? { gte: fromDate } : {}),
                  ...(toDate ? { lte: toDate } : {}),
                },
              },
              {
                AND: [
                  { startedAt: null },
                  {
                    createdAt: {
                      ...(fromDate ? { gte: fromDate } : {}),
                      ...(toDate ? { lte: toDate } : {}),
                    },
                  },
                ],
              },
            ],
          }
        : {}),
      ...(parsed.data.q
        ? {
            OR: [
              {
                title: {
                  contains: parsed.data.q,
                  mode: "insensitive",
                },
              },
              {
                segments: {
                  some: {
                    OR: [
                      { sourceText: { contains: parsed.data.q, mode: "insensitive" } },
                      { translatedText: { contains: parsed.data.q, mode: "insensitive" } },
                    ],
                  },
                },
              },
            ],
          }
        : {}),
    },
    include: {
      summaries: { select: { id: true }, take: 1 },
      minutes: { select: { id: true }, take: 1 },
    },
    orderBy: [{ startedAt: "desc" }, { createdAt: "desc" }],
    take: limit,
  });

  return meetings.map((meeting) =>
    mapMeetingToListItem(meeting, {
      hasSummary: meeting.summaries.length > 0,
      hasMinutes: meeting.minutes.length > 0,
    }),
  );
}

export async function getMeetingForUser(userId: string, meetingId: string): Promise<Meeting> {
  const meeting = await prisma.meeting.findUnique({ where: { id: meetingId } });
  if (!meeting || meeting.userId !== userId) {
    throw new MeetingError("Reunião não encontrada.", "NOT_FOUND");
  }
  return meeting;
}

export async function updateMeetingForUser(
  userId: string,
  meetingId: string,
  raw: UpdateMeetingInput,
): Promise<Meeting> {
  const parsed = updateMeetingSchema.safeParse(raw);
  if (!parsed.success) {
    throw new MeetingError(parsed.error.issues[0]?.message ?? "Dados inválidos.", "VALIDATION");
  }

  await getMeetingForUser(userId, meetingId);

  const data: {
    title?: string;
    status?: MeetingStatus;
    durationSeconds?: number;
    startedAt?: Date;
    endedAt?: Date;
  } = {};

  if (parsed.data.title !== undefined) {
    data.title = parsed.data.title;
  }

  if (parsed.data.durationSeconds !== undefined) {
    data.durationSeconds = parsed.data.durationSeconds;
  }

  if (parsed.data.status !== undefined) {
    data.status = parsed.data.status;
    if (parsed.data.status === "RECORDING") {
      data.startedAt = new Date();
    }
    if (parsed.data.status === "COMPLETED" || parsed.data.status === "FATAL_FAILURE") {
      data.endedAt = new Date();
    }
  }

  const meeting = await prisma.meeting.update({
    where: { id: meetingId },
    data,
  });

  if (
    parsed.data.status === "COMPLETED" ||
    parsed.data.status === "FINISHING" ||
    parsed.data.status === "FATAL_FAILURE"
  ) {
    const { markMeetingAudioIncompleteOnFinish } = await import("@/lib/audio/service");
    await markMeetingAudioIncompleteOnFinish(userId, meetingId);
  }

  if (parsed.data.status === "COMPLETED" && meeting.durationSeconds > 0) {
    const already = await prisma.usageEvent.findFirst({
      where: { meetingId, eventType: "captured_seconds" },
      select: { id: true },
    });
    if (!already) {
      const { recordMeetingCapturedSeconds } = await import("@/lib/usage/service");
      await recordMeetingCapturedSeconds(userId, meetingId, meeting.durationSeconds);
    }
  }

  return meeting;
}

export async function deleteMeetingForUser(userId: string, meetingId: string): Promise<void> {
  await getMeetingForUser(userId, meetingId);
  const { deleteMeetingAudioObjects } = await import("@/lib/audio/service");
  await deleteMeetingAudioObjects(userId, meetingId);
  await prisma.meeting.delete({ where: { id: meetingId } });
}

export async function meetingStatsForUser(userId: string): Promise<{
  count: number;
  durationSeconds: number;
}> {
  const [count, aggregate] = await Promise.all([
    prisma.meeting.count({ where: { userId } }),
    prisma.meeting.aggregate({
      where: { userId },
      _sum: { durationSeconds: true },
    }),
  ]);

  return {
    count,
    durationSeconds: aggregate._sum.durationSeconds ?? 0,
  };
}

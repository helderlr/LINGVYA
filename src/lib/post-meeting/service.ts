import type { MeetingMinutes, MeetingSummary, MinutesStatus } from "@prisma/client";
import { Prisma } from "@prisma/client";

import { createStructuredChatCompletion, getPostMeetingModel } from "@/lib/ai/chat";
import { resolveOpenAiApiKey } from "@/lib/ai/openai";
import { prisma } from "@/lib/db";
import { formatDuration, formatMeetingDate } from "@/lib/format";
import { getMeetingForUser, MeetingError } from "@/lib/meetings/service";
import {
  buildMinutesUserPrompt,
  buildSummaryUserPrompt,
  POST_MEETING_SYSTEM,
} from "@/lib/post-meeting/prompts";
import { renderMinutesText, renderSummaryText, renderTranscriptText } from "@/lib/post-meeting/render";
import {
  minutesJsonSchema,
  minutesPayloadSchema,
  NOT_IDENTIFIED,
  saveMinutesBodySchema,
  summaryJsonSchema,
  summaryPayloadSchema,
  type MinutesPayload,
  type SummaryPayload,
} from "@/lib/validation/post-meeting";

export class PostMeetingError extends Error {
  constructor(
    message: string,
    readonly code:
      | "VALIDATION"
      | "NOT_FOUND"
      | "TRANSCRIPT_EMPTY"
      | "OPENAI_NOT_CONFIGURED"
      | "MODEL_INVALID"
      | "PROVIDER",
  ) {
    super(message);
    this.name = "PostMeetingError";
  }
}

function asStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.filter((item): item is string => typeof item === "string");
}

export function serializeSummary(row: MeetingSummary) {
  const payload: SummaryPayload = {
    executiveSummary: row.summaryText,
    topics: asStringArray(row.topics),
    decisions: asStringArray(row.decisions),
    actionItems: asStringArray(row.actionItems),
    openQuestions: asStringArray(row.openQuestions),
    risks: asStringArray(row.risks),
  };
  return {
    id: row.id,
    meetingId: row.meetingId,
    version: row.version,
    provider: row.provider,
    model: row.model,
    createdAt: row.createdAt.toISOString(),
    payload,
    text: renderSummaryText(payload),
  };
}

export function serializeMinutes(row: MeetingMinutes) {
  const parsed = minutesPayloadSchema.safeParse(row.content);
  const payload = parsed.success
    ? parsed.data
    : ({
        title: "Ata",
        dateLabel: "",
        timeLabel: "",
        durationLabel: "",
        participants: [NOT_IDENTIFIED],
        objective: "",
        agenda: [],
        topics: [],
        decisions: [],
        actionItems: [],
        openItems: [],
        closing: "",
        aiAssisted: true as const,
        needsHumanReview: true as const,
      } satisfies MinutesPayload);

  return {
    id: row.id,
    meetingId: row.meetingId,
    version: row.version,
    status: row.status,
    provider: row.provider,
    model: row.model,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    payload,
    renderedText: row.renderedText || renderMinutesText(payload),
  };
}

async function loadFinalTranscript(meetingId: string) {
  const segments = await prisma.transcriptSegment.findMany({
    where: { meetingId, isFinal: true },
    orderBy: { sequence: "asc" },
  });
  if (segments.length === 0) {
    throw new PostMeetingError(
      "Não há segmentos finais para gerar resumo/ata. Conclua a captura com Realtime antes.",
      "TRANSCRIPT_EMPTY",
    );
  }
  return {
    segments,
    text: renderTranscriptText(segments),
  };
}

async function nextSummaryVersion(meetingId: string): Promise<number> {
  const latest = await prisma.meetingSummary.findFirst({
    where: { meetingId },
    orderBy: { version: "desc" },
    select: { version: true },
  });
  return (latest?.version ?? 0) + 1;
}

async function nextMinutesVersion(meetingId: string): Promise<number> {
  const latest = await prisma.meetingMinutes.findFirst({
    where: { meetingId },
    orderBy: { version: "desc" },
    select: { version: true },
  });
  return (latest?.version ?? 0) + 1;
}

async function recordAiUsage(input: {
  userId: string;
  meetingId: string;
  model: string;
  promptTokens?: number;
  completionTokens?: number;
  kind: "summary" | "minutes";
}) {
  const quantity = (input.promptTokens ?? 0) + (input.completionTokens ?? 0);
  if (quantity <= 0) {
    return;
  }
  await prisma.usageEvent.create({
    data: {
      userId: input.userId,
      meetingId: input.meetingId,
      eventType: `ai_${input.kind}`,
      quantity: new Prisma.Decimal(quantity),
      unit: "TOKENS",
      provider: "openai",
      model: input.model,
      metadata: {
        promptTokens: input.promptTokens ?? null,
        completionTokens: input.completionTokens ?? null,
      },
    },
  });
}

function normalizeSummary(raw: SummaryPayload): SummaryPayload {
  const parsed = summaryPayloadSchema.safeParse(raw);
  if (!parsed.success) {
    throw new PostMeetingError(
      parsed.error.issues[0]?.message ?? "Resumo da IA inválido.",
      "MODEL_INVALID",
    );
  }
  return {
    ...parsed.data,
    topics: parsed.data.topics.filter(Boolean),
    decisions: parsed.data.decisions.filter(Boolean),
    actionItems: parsed.data.actionItems.filter(Boolean),
    openQuestions: parsed.data.openQuestions.filter(Boolean),
    risks: parsed.data.risks.filter(Boolean),
  };
}

function normalizeMinutes(raw: MinutesPayload, meetingTitle: string): MinutesPayload {
  const forced: MinutesPayload = {
    ...raw,
    title: raw.title?.trim() || meetingTitle,
    aiAssisted: true,
    needsHumanReview: true,
    participants:
      raw.participants?.map((p) => p.trim()).filter(Boolean).length > 0
        ? raw.participants.map((p) => p.trim()).filter(Boolean)
        : [NOT_IDENTIFIED],
  };
  const parsed = minutesPayloadSchema.safeParse(forced);
  if (!parsed.success) {
    throw new PostMeetingError(
      parsed.error.issues[0]?.message ?? "Ata da IA inválida.",
      "MODEL_INVALID",
    );
  }
  return parsed.data;
}

export async function getLatestSummary(userId: string, meetingId: string) {
  await getMeetingForUser(userId, meetingId);
  const row = await prisma.meetingSummary.findFirst({
    where: { meetingId },
    orderBy: { version: "desc" },
  });
  return row ? serializeSummary(row) : null;
}

export async function getLatestMinutes(userId: string, meetingId: string) {
  await getMeetingForUser(userId, meetingId);
  const row = await prisma.meetingMinutes.findFirst({
    where: { meetingId },
    orderBy: { version: "desc" },
  });
  return row ? serializeMinutes(row) : null;
}

export async function listMinutesVersions(userId: string, meetingId: string) {
  await getMeetingForUser(userId, meetingId);
  const rows = await prisma.meetingMinutes.findMany({
    where: { meetingId },
    orderBy: { version: "desc" },
    select: { id: true, version: true, status: true, createdAt: true, provider: true },
  });
  return rows.map((row) => ({
    id: row.id,
    version: row.version,
    status: row.status,
    createdAt: row.createdAt.toISOString(),
    provider: row.provider,
  }));
}

export async function generateSummary(userId: string, meetingId: string) {
  if (!(await resolveOpenAiApiKey())) {
    throw new PostMeetingError(
      "A chave da OpenAI não está configurada nos provedores. Não é possível gerar o resumo.",
      "OPENAI_NOT_CONFIGURED",
    );
  }

  const meeting = await getMeetingForUser(userId, meetingId);
  const { text } = await loadFinalTranscript(meetingId);

  let modelResult: Awaited<ReturnType<typeof createStructuredChatCompletion<SummaryPayload>>>;
  try {
    modelResult = await createStructuredChatCompletion<SummaryPayload>({
      userId,
      system: POST_MEETING_SYSTEM,
      user: buildSummaryUserPrompt({ title: meeting.title, transcript: text }),
      schemaName: "meeting_summary",
      schema: summaryJsonSchema as unknown as Record<string, unknown>,
    });
  } catch (error) {
    if (error instanceof Error && error.message === "OPENAI_NOT_CONFIGURED") {
      throw new PostMeetingError(
        "A chave da OpenAI não está configurada nos provedores. Não é possível gerar o resumo.",
        "OPENAI_NOT_CONFIGURED",
      );
    }
    throw new PostMeetingError(
      error instanceof Error ? error.message : "Falha ao gerar resumo.",
      "PROVIDER",
    );
  }

  const payload = normalizeSummary(modelResult.data);
  const version = await nextSummaryVersion(meetingId);
  const row = await prisma.meetingSummary.create({
    data: {
      meetingId,
      version,
      summaryText: payload.executiveSummary,
      topics: payload.topics,
      decisions: payload.decisions,
      actionItems: payload.actionItems,
      openQuestions: payload.openQuestions,
      risks: payload.risks,
      provider: "openai",
      model: modelResult.model || getPostMeetingModel(),
    },
  });

  await recordAiUsage({
    userId,
    meetingId,
    model: row.model ?? getPostMeetingModel(),
    promptTokens: modelResult.usage?.promptTokens,
    completionTokens: modelResult.usage?.completionTokens,
    kind: "summary",
  });

  return serializeSummary(row);
}

export async function generateMinutes(userId: string, meetingId: string) {
  if (!(await resolveOpenAiApiKey())) {
    throw new PostMeetingError(
      "A chave da OpenAI não está configurada nos provedores. Não é possível gerar a ata.",
      "OPENAI_NOT_CONFIGURED",
    );
  }

  const meeting = await getMeetingForUser(userId, meetingId);
  const { text } = await loadFinalTranscript(meetingId);
  const startedAt = meeting.startedAt ?? meeting.createdAt;

  let modelResult: Awaited<ReturnType<typeof createStructuredChatCompletion<MinutesPayload>>>;
  try {
    modelResult = await createStructuredChatCompletion<MinutesPayload>({
      userId,
      system: POST_MEETING_SYSTEM,
      user: buildMinutesUserPrompt({
        title: meeting.title,
        startedAt: startedAt.toISOString(),
        durationSeconds: meeting.durationSeconds,
        transcript: text,
      }),
      schemaName: "meeting_minutes",
      schema: minutesJsonSchema as unknown as Record<string, unknown>,
    });
  } catch (error) {
    if (error instanceof Error && error.message === "OPENAI_NOT_CONFIGURED") {
      throw new PostMeetingError(
        "A chave da OpenAI não está configurada nos provedores. Não é possível gerar a ata.",
        "OPENAI_NOT_CONFIGURED",
      );
    }
    throw new PostMeetingError(
      error instanceof Error ? error.message : "Falha ao gerar ata.",
      "PROVIDER",
    );
  }

  const withMeta: MinutesPayload = {
    ...modelResult.data,
    dateLabel: modelResult.data.dateLabel || formatMeetingDate(startedAt.toISOString()),
    durationLabel:
      modelResult.data.durationLabel || formatDuration(meeting.durationSeconds),
    aiAssisted: true,
    needsHumanReview: true,
  };
  const payload = normalizeMinutes(withMeta, meeting.title);
  const renderedText = renderMinutesText(payload);
  const version = await nextMinutesVersion(meetingId);

  const row = await prisma.meetingMinutes.create({
    data: {
      meetingId,
      version,
      content: payload,
      renderedText,
      status: "DRAFT",
      provider: "openai",
      model: modelResult.model || getPostMeetingModel(),
    },
  });

  await recordAiUsage({
    userId,
    meetingId,
    model: row.model ?? getPostMeetingModel(),
    promptTokens: modelResult.usage?.promptTokens,
    completionTokens: modelResult.usage?.completionTokens,
    kind: "minutes",
  });

  return serializeMinutes(row);
}

export async function saveMinutesVersion(
  userId: string,
  meetingId: string,
  raw: unknown,
) {
  const meeting = await getMeetingForUser(userId, meetingId);
  const parsed = saveMinutesBodySchema.safeParse(raw);
  if (!parsed.success) {
    throw new PostMeetingError(
      parsed.error.issues[0]?.message ?? "Ata inválida.",
      "VALIDATION",
    );
  }

  const payload = normalizeMinutes(parsed.data.content, meeting.title);
  const renderedText = parsed.data.renderedText?.trim() || renderMinutesText(payload);
  const status: MinutesStatus = parsed.data.status ?? "DRAFT";
  const version = await nextMinutesVersion(meetingId);

  const row = await prisma.meetingMinutes.create({
    data: {
      meetingId,
      version,
      content: payload,
      renderedText,
      status,
      provider: "user",
      model: null,
    },
  });

  return serializeMinutes(row);
}

export async function buildMeetingExportBundle(userId: string, meetingId: string) {
  const meeting = await getMeetingForUser(userId, meetingId);
  const [segments, summary, minutes] = await Promise.all([
    prisma.transcriptSegment.findMany({
      where: { meetingId, isFinal: true },
      orderBy: { sequence: "asc" },
    }),
    getLatestSummary(userId, meetingId),
    getLatestMinutes(userId, meetingId),
  ]);

  const transcriptText = renderTranscriptText(segments);

  return {
    meeting: {
      id: meeting.id,
      title: meeting.title,
      status: meeting.status,
      startedAt: (meeting.startedAt ?? meeting.createdAt).toISOString(),
      durationSeconds: meeting.durationSeconds,
      languageA: meeting.languageA,
      languageB: meeting.languageB,
      sourceMode: meeting.sourceMode,
    },
    transcriptText,
    summary,
    minutes,
    json: {
      meeting: {
        id: meeting.id,
        title: meeting.title,
        status: meeting.status,
        startedAt: (meeting.startedAt ?? meeting.createdAt).toISOString(),
        durationSeconds: meeting.durationSeconds,
        languages: {
          a: meeting.languageA,
          b: meeting.languageB,
          mode: meeting.sourceMode,
        },
      },
      segments: segments.map((segment) => ({
        sequence: segment.sequence,
        speakerLabel: segment.speakerLabel,
        sourceLanguage: segment.sourceLanguage,
        targetLanguage: segment.targetLanguage,
        sourceText: segment.sourceText,
        translatedText: segment.translatedText,
      })),
      summary: summary?.payload ?? null,
      minutes: minutes?.payload ?? null,
      exportNote:
        "Conteúdo pode incluir assistência de IA. PDF/DOCX entram em etapa posterior.",
    },
  };
}

export { MeetingError };

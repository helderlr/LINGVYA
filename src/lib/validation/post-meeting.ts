import { z } from "zod";

export const NOT_IDENTIFIED = "Não identificado na transcrição";

const nonEmpty = z.string().trim().min(1).max(8_000);
const maybeBlank = z.string().trim().max(8_000);

export const summaryPayloadSchema = z.object({
  executiveSummary: nonEmpty,
  topics: z.array(maybeBlank).max(40),
  decisions: z.array(maybeBlank).max(40),
  actionItems: z.array(maybeBlank).max(40),
  openQuestions: z.array(maybeBlank).max(40),
  risks: z.array(maybeBlank).max(40),
});

export const minutesActionItemSchema = z.object({
  task: nonEmpty,
  owner: z.string().trim().max(200).nullable(),
  due: z.string().trim().max(200).nullable(),
  status: z.string().trim().max(120),
});

export const minutesTopicSchema = z.object({
  title: nonEmpty,
  summary: maybeBlank,
});

export const minutesDecisionSchema = z.object({
  text: nonEmpty,
  explicitInTranscript: z.boolean(),
});

export const minutesPayloadSchema = z.object({
  title: nonEmpty,
  dateLabel: maybeBlank,
  timeLabel: maybeBlank,
  durationLabel: maybeBlank,
  participants: z.array(z.string().trim().max(200)).max(40),
  objective: maybeBlank,
  agenda: z.array(maybeBlank).max(40),
  topics: z.array(minutesTopicSchema).max(40),
  decisions: z.array(minutesDecisionSchema).max(40),
  actionItems: z.array(minutesActionItemSchema).max(40),
  openItems: z.array(maybeBlank).max(40),
  closing: maybeBlank,
  aiAssisted: z.literal(true),
  needsHumanReview: z.literal(true),
});

export const saveMinutesBodySchema = z.object({
  content: minutesPayloadSchema,
  status: z.enum(["DRAFT", "REVIEWED"]).optional(),
  renderedText: z.string().trim().max(100_000).optional(),
});

export type SummaryPayload = z.infer<typeof summaryPayloadSchema>;
export type MinutesPayload = z.infer<typeof minutesPayloadSchema>;

/** JSON Schema strict para OpenAI (todos required, additionalProperties false). */
export const summaryJsonSchema = {
  type: "object",
  additionalProperties: false,
  required: [
    "executiveSummary",
    "topics",
    "decisions",
    "actionItems",
    "openQuestions",
    "risks",
  ],
  properties: {
    executiveSummary: { type: "string" },
    topics: { type: "array", items: { type: "string" } },
    decisions: { type: "array", items: { type: "string" } },
    actionItems: { type: "array", items: { type: "string" } },
    openQuestions: { type: "array", items: { type: "string" } },
    risks: { type: "array", items: { type: "string" } },
  },
} as const;

export const minutesJsonSchema = {
  type: "object",
  additionalProperties: false,
  required: [
    "title",
    "dateLabel",
    "timeLabel",
    "durationLabel",
    "participants",
    "objective",
    "agenda",
    "topics",
    "decisions",
    "actionItems",
    "openItems",
    "closing",
    "aiAssisted",
    "needsHumanReview",
  ],
  properties: {
    title: { type: "string" },
    dateLabel: { type: "string" },
    timeLabel: { type: "string" },
    durationLabel: { type: "string" },
    participants: { type: "array", items: { type: "string" } },
    objective: { type: "string" },
    agenda: { type: "array", items: { type: "string" } },
    topics: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["title", "summary"],
        properties: {
          title: { type: "string" },
          summary: { type: "string" },
        },
      },
    },
    decisions: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["text", "explicitInTranscript"],
        properties: {
          text: { type: "string" },
          explicitInTranscript: { type: "boolean" },
        },
      },
    },
    actionItems: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["task", "owner", "due", "status"],
        properties: {
          task: { type: "string" },
          owner: { type: ["string", "null"] },
          due: { type: ["string", "null"] },
          status: { type: "string" },
        },
      },
    },
    openItems: { type: "array", items: { type: "string" } },
    closing: { type: "string" },
    aiAssisted: { type: "boolean", enum: [true] },
    needsHumanReview: { type: "boolean", enum: [true] },
  },
} as const;

import { z } from "zod";

export const upsertSegmentSchema = z.object({
  sequence: z.number().int().min(0).max(1_000_000),
  sourceText: z.string().min(1).max(20_000),
  translatedText: z.string().max(20_000).default(""),
  sourceLanguage: z.string().min(2).max(16),
  targetLanguage: z.string().min(2).max(16),
  languageDetectionConfidence: z.number().min(0).max(1).nullable().optional(),
  speakerLabel: z.string().max(80).nullable().optional(),
  startMs: z.number().int().min(0).nullable().optional(),
  endMs: z.number().int().min(0).nullable().optional(),
  isFinal: z.boolean().default(true),
  uncertain: z.boolean().optional(),
});

export type UpsertSegmentInput = z.infer<typeof upsertSegmentSchema>;

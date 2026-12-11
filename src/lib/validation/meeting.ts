import { z } from "zod";

import { AUDIO_SOURCES, TRANSLATION_MODES } from "@/types/meeting";

const languageCode = z.string().trim().min(2).max(16);

export const createMeetingSchema = z
  .object({
    title: z.string().trim().max(120).optional(),
    mode: z.enum(TRANSLATION_MODES),
    languageA: languageCode,
    languageB: languageCode,
    audioSource: z.enum(AUDIO_SOURCES),
    recordingEnabled: z.boolean(),
    translationEnabled: z.boolean(),
    consentAccepted: z.boolean().refine((value) => value === true, {
      message: "Confirme o aviso aos participantes.",
    }),
  })
  .superRefine((value, ctx) => {
    if (value.languageA === value.languageB) {
      ctx.addIssue({
        code: "custom",
        message: "Escolha dois idiomas diferentes.",
        path: ["languageB"],
      });
    }
  });

export const updateMeetingSchema = z
  .object({
    title: z.string().trim().min(1).max(120).optional(),
    status: z
      .enum([
        "PREPARING",
        "AWAITING_PERMISSION",
        "CONNECTING",
        "RECORDING",
        "PAUSED",
        "RECONNECTING",
        "FINISHING",
        "COMPLETED",
        "RECOVERABLE_FAILURE",
        "FATAL_FAILURE",
      ])
      .optional(),
    durationSeconds: z.number().int().min(0).max(60 * 60 * 12).optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: "Informe ao menos um campo para atualizar.",
  });

const optionalDateInput = z
  .string()
  .trim()
  .max(40)
  .refine((value) => !Number.isNaN(Date.parse(value)), "Data inválida.")
  .optional();

export const listMeetingsQuerySchema = z.object({
  q: z.string().trim().max(120).optional(),
  status: z.enum(["recording", "paused", "completed", "failed"]).optional(),
  mode: z.enum(TRANSLATION_MODES).optional(),
  language: languageCode.optional(),
  from: optionalDateInput,
  to: optionalDateInput,
  limit: z.coerce.number().int().min(1).max(100).optional(),
});

export type CreateMeetingInput = z.infer<typeof createMeetingSchema>;
export type UpdateMeetingInput = z.infer<typeof updateMeetingSchema>;

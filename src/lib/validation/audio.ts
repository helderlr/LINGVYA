import { z } from "zod";

export const MAX_AUDIO_PART_BYTES = 40 * 1024 * 1024;

const ALLOWED_MIME_BASES = new Set([
  "audio/webm",
  "audio/mp4",
  "audio/ogg",
  "audio/aac",
  "audio/mpeg",
  "audio/mp3",
  "audio/x-m4a",
]);

export function normalizeAudioMimeType(mimeType: string): string {
  return mimeType.split(";")[0]?.trim().toLowerCase() ?? "";
}

export function isAllowedAudioMimeType(mimeType: string): boolean {
  return ALLOWED_MIME_BASES.has(normalizeAudioMimeType(mimeType));
}

export const uploadUrlBodySchema = z.object({
  partNumber: z.number().int().min(0).max(10_000),
  clientPartId: z.string().min(8).max(80),
  mimeType: z
    .string()
    .min(3)
    .max(120)
    .refine(isAllowedAudioMimeType, "MIME de áudio não permitido."),
  sizeBytes: z.number().int().positive().max(MAX_AUDIO_PART_BYTES),
  durationMs: z.number().int().positive().max(30 * 60_000).nullable().optional(),
  checksum: z
    .string()
    .regex(/^[a-f0-9]{64}$/i, "Checksum SHA-256 inválido.")
    .optional(),
});

export const confirmUploadBodySchema = z.object({
  audioFileId: z.string().cuid(),
  sizeBytes: z.number().int().positive().max(MAX_AUDIO_PART_BYTES),
  checksum: z
    .string()
    .regex(/^[a-f0-9]{64}$/i, "Checksum SHA-256 inválido.")
    .optional(),
});

export type UploadUrlBody = z.infer<typeof uploadUrlBodySchema>;
export type ConfirmUploadBody = z.infer<typeof confirmUploadBodySchema>;

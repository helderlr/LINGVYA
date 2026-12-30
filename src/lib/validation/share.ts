import { z } from "zod";

export const createShareLinkSchema = z.object({
  artifactType: z.enum(["MINUTES", "SUMMARY", "TRANSCRIPT"]),
  expiresInHours: z.number().int().min(1).max(24 * 30).optional().default(72),
});

export type CreateShareLinkInput = z.infer<typeof createShareLinkSchema>;

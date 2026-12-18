import { z } from "zod";

import { appendListenChunk, AudioListenError } from "@/lib/audio/listen-service";
import { AuthRequiredError, requireUser } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { jsonError, jsonOk } from "@/lib/http";

type Ctx = { params: Promise<{ id: string }> };

const schema = z.object({
  sequence: z.number().int().nonnegative(),
  mimeType: z.string().min(3).max(120),
  payloadBase64: z.string().min(1).max(200_000),
});

export async function POST(request: Request, context: Ctx) {
  try {
    const user = await requireUser();
    const { id } = await context.params;
    const meeting = await prisma.meeting.findFirst({
      where: { id, userId: user.id },
      select: { id: true },
    });
    if (!meeting) {
      return jsonError("Reunião não encontrada.", 404);
    }
    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      return jsonError(parsed.error.issues[0]?.message ?? "Chunk inválido.", 400);
    }
    const result = await appendListenChunk({
      meetingId: id,
      userId: user.id,
      sequence: parsed.data.sequence,
      mimeType: parsed.data.mimeType,
      payloadBase64: parsed.data.payloadBase64,
    });
    return jsonOk(result);
  } catch (error) {
    if (error instanceof AuthRequiredError) {
      return jsonError(error.message, 401, "UNAUTHORIZED");
    }
    if (error instanceof AudioListenError) {
      return jsonError(error.message, error.status);
    }
    throw error;
  }
}

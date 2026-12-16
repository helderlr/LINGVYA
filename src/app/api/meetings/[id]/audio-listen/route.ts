import {
  acceptListenSession,
  AudioListenError,
  blockListenSession,
  getMeetingListenState,
} from "@/lib/audio/listen-service";
import { AuthRequiredError, requireUser } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { jsonError, jsonOk } from "@/lib/http";

type Ctx = { params: Promise<{ id: string }> };

async function assertOwnedMeeting(meetingId: string, userId: string) {
  return prisma.meeting.findFirst({
    where: { id: meetingId, userId },
    select: { id: true },
  });
}

export async function GET(_request: Request, context: Ctx) {
  try {
    const user = await requireUser();
    const { id } = await context.params;
    if (!(await assertOwnedMeeting(id, user.id))) {
      return jsonError("Reunião não encontrada.", 404);
    }
    const state = await getMeetingListenState(id, user.id);
    return jsonOk(state);
  } catch (error) {
    if (error instanceof AuthRequiredError) {
      return jsonError(error.message, 401, "UNAUTHORIZED");
    }
    throw error;
  }
}

export async function POST(request: Request, context: Ctx) {
  try {
    const user = await requireUser();
    const { id } = await context.params;
    if (!(await assertOwnedMeeting(id, user.id))) {
      return jsonError("Reunião não encontrada.", 404);
    }
    const body = (await request.json().catch(() => ({}))) as { action?: string };
    if (body.action === "accept") {
      const session = await acceptListenSession(id, user.id);
      return jsonOk({ session });
    }
    if (body.action === "block") {
      const result = await blockListenSession(id, user.id);
      return jsonOk(result);
    }
    return jsonError("Ação inválida. Use accept ou block.", 400);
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

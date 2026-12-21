import {
  AudioListenError,
  blockListenSession,
  getUserListenState,
  markAudioListenNoticeSeen,
} from "@/lib/audio/listen-service";
import { AuthRequiredError, requireUser } from "@/lib/auth/session";
import { jsonError, jsonOk } from "@/lib/http";

export async function GET() {
  try {
    const user = await requireUser();
    const state = await getUserListenState(user.id);
    return jsonOk(state);
  } catch (error) {
    if (error instanceof AuthRequiredError) {
      return jsonError(error.message, 401, "UNAUTHORIZED");
    }
    throw error;
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    const body = (await request.json().catch(() => ({}))) as { action?: string };
    if (body.action === "block") {
      const result = await blockListenSession(null, user.id);
      await markAudioListenNoticeSeen(user.id);
      return jsonOk(result);
    }
    if (body.action === "ack-notice") {
      await markAudioListenNoticeSeen(user.id);
      return jsonOk({ noticeSeen: true });
    }
    return jsonError("Ação inválida. Use block ou ack-notice.", 400);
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

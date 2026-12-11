import { AuthRequiredError, requireUser } from "@/lib/auth/session";
import { AudioServiceError, reconcileMeetingAudio } from "@/lib/audio/service";
import { jsonError, jsonOk } from "@/lib/http";
import { MeetingError } from "@/lib/meetings/service";
import { consumeRateLimit } from "@/lib/rate-limit";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(_request: Request, context: RouteContext) {
  try {
    const user = await requireUser();
    const { id } = await context.params;
    const limited = consumeRateLimit(`audio-reconcile:${user.id}`, 10, 60_000);
    if (!limited.allowed) {
      return jsonError("Muitas reconciliações. Tente mais tarde.", 429, "RATE_LIMIT");
    }

    const result = await reconcileMeetingAudio(user.id, id);
    return jsonOk(result);
  } catch (error) {
    if (error instanceof AuthRequiredError) {
      return jsonError(error.message, 401, "UNAUTHORIZED");
    }
    if (error instanceof MeetingError) {
      return jsonError(error.message, error.code === "NOT_FOUND" ? 404 : 400, error.code);
    }
    if (error instanceof AudioServiceError) {
      const status = error.code === "SPACES_NOT_CONFIGURED" ? 503 : 400;
      return jsonError(error.message, status, error.code);
    }
    console.error("audio reconcile failed");
    return jsonError("Não foi possível reconciliar o áudio.", 500);
  }
}
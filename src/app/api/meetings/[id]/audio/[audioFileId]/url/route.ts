import { AuthRequiredError, requireUser } from "@/lib/auth/session";
import { AudioServiceError, getPlaybackUrl } from "@/lib/audio/service";
import { jsonError, jsonOk } from "@/lib/http";
import { MeetingError } from "@/lib/meetings/service";
import { consumeRateLimit } from "@/lib/rate-limit";

type RouteContext = { params: Promise<{ id: string; audioFileId: string }> };

export async function GET(_request: Request, context: RouteContext) {
  try {
    const user = await requireUser();
    const { id, audioFileId } = await context.params;
    const limited = consumeRateLimit(`audio-play:${user.id}`, 120, 60_000);
    if (!limited.allowed) {
      return jsonError("Muitas solicitações de reprodução.", 429, "RATE_LIMIT");
    }

    const result = await getPlaybackUrl(user.id, id, audioFileId);
    return jsonOk(result);
  } catch (error) {
    if (error instanceof AuthRequiredError) {
      return jsonError(error.message, 401, "UNAUTHORIZED");
    }
    if (error instanceof MeetingError) {
      return jsonError(error.message, error.code === "NOT_FOUND" ? 404 : 400, error.code);
    }
    if (error instanceof AudioServiceError) {
      const status =
        error.code === "SPACES_NOT_CONFIGURED"
          ? 503
          : error.code === "NOT_FOUND"
            ? 404
            : 400;
      return jsonError(error.message, status, error.code);
    }
    return jsonError("Não foi possível assinar a reprodução.", 500);
  }
}

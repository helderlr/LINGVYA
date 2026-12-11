import { AuthRequiredError, requireUser } from "@/lib/auth/session";
import { AudioServiceError, confirmAudioUpload } from "@/lib/audio/service";
import { jsonError, jsonOk } from "@/lib/http";
import { MeetingError } from "@/lib/meetings/service";
import { consumeRateLimit } from "@/lib/rate-limit";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: RouteContext) {
  try {
    const user = await requireUser();
    const { id } = await context.params;
    const limited = consumeRateLimit(`audio-confirm:${user.id}`, 60, 60_000);
    if (!limited.allowed) {
      return jsonError("Muitas confirmações de upload. Tente em instantes.", 429, "RATE_LIMIT");
    }

    const body = await request.json();
    const result = await confirmAudioUpload(user.id, id, body);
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
          : error.code === "OBJECT_MISSING" || error.code === "SIZE_MISMATCH"
            ? 409
            : error.code === "NOT_FOUND"
              ? 404
              : 400;
      return jsonError(error.message, status, error.code);
    }
    console.error("audio confirm failed");
    return jsonError("Não foi possível confirmar o upload.", 500);
  }
}

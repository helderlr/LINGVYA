import { AuthRequiredError, requireUser } from "@/lib/auth/session";
import { AudioServiceError, createUploadUrl } from "@/lib/audio/service";
import { clientIp, jsonError, jsonOk } from "@/lib/http";
import { MeetingError } from "@/lib/meetings/service";
import { consumeRateLimit } from "@/lib/rate-limit";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: RouteContext) {
  try {
    const user = await requireUser();
    const { id } = await context.params;
    const limited = consumeRateLimit(`audio-upload-url:${user.id}`, 60, 60_000);
    if (!limited.allowed) {
      return jsonError("Muitas solicitações de upload. Tente em instantes.", 429, "RATE_LIMIT");
    }

    const body = await request.json();
    const result = await createUploadUrl(user.id, id, body);
    void clientIp(request);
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
            : error.code === "RECORDING_DISABLED"
              ? 400
              : 400;
      return jsonError(error.message, status, error.code);
    }
    console.error("upload-url failed");
    return jsonError("Não foi possível gerar URL de upload.", 500);
  }
}

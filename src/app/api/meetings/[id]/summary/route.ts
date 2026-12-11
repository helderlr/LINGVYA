import { AuthRequiredError, requireUser } from "@/lib/auth/session";
import { jsonError, jsonOk } from "@/lib/http";
import { MeetingError } from "@/lib/meetings/service";
import { generateSummary, getLatestSummary, PostMeetingError } from "@/lib/post-meeting/service";
import { consumeRateLimit } from "@/lib/rate-limit";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: RouteContext) {
  try {
    const user = await requireUser();
    const { id } = await context.params;
    const summary = await getLatestSummary(user.id, id);
    return jsonOk({ summary });
  } catch (error) {
    if (error instanceof AuthRequiredError) {
      return jsonError(error.message, 401, "UNAUTHORIZED");
    }
    if (error instanceof MeetingError) {
      return jsonError(error.message, error.code === "NOT_FOUND" ? 404 : 400, error.code);
    }
    return jsonError("Não foi possível carregar o resumo.", 500);
  }
}

export async function POST(_request: Request, context: RouteContext) {
  try {
    const user = await requireUser();
    const { id } = await context.params;
    const limited = consumeRateLimit(`summary:${user.id}`, 10, 60_000);
    if (!limited.allowed) {
      return jsonError("Muitas gerações de resumo. Aguarde um minuto.", 429, "RATE_LIMIT");
    }
    const summary = await generateSummary(user.id, id);
    return jsonOk({ summary }, { status: 201 });
  } catch (error) {
    if (error instanceof AuthRequiredError) {
      return jsonError(error.message, 401, "UNAUTHORIZED");
    }
    if (error instanceof MeetingError) {
      return jsonError(error.message, error.code === "NOT_FOUND" ? 404 : 400, error.code);
    }
    if (error instanceof PostMeetingError) {
      const status =
        error.code === "OPENAI_NOT_CONFIGURED"
          ? 503
          : error.code === "TRANSCRIPT_EMPTY"
            ? 400
            : error.code === "MODEL_INVALID"
              ? 502
              : 400;
      return jsonError(error.message, status, error.code);
    }
    console.error("generate summary failed");
    return jsonError("Não foi possível gerar o resumo.", 500);
  }
}

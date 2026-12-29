import { requireAdminApi } from "@/lib/admin/guard";
import { getAdminMeetingOwnerId } from "@/lib/admin/meeting-access";
import { jsonError, jsonOk } from "@/lib/http";
import { MeetingError } from "@/lib/meetings/service";
import { generateSummary, getLatestSummary, PostMeetingError } from "@/lib/post-meeting/service";
import { consumeRateLimit } from "@/lib/rate-limit";

type RouteContext = { params: Promise<{ id: string }> };

function postMeetingStatus(error: PostMeetingError) {
  if (error.code === "OPENAI_NOT_CONFIGURED") return 503;
  if (error.code === "TRANSCRIPT_EMPTY") return 400;
  if (error.code === "MODEL_INVALID") return 502;
  return 400;
}

export async function GET(_request: Request, context: RouteContext) {
  const denied = await requireAdminApi();
  if (denied !== true) return denied;
  try {
    const { id } = await context.params;
    const userId = await getAdminMeetingOwnerId(id);
    const summary = await getLatestSummary(userId, id);
    return jsonOk({ summary });
  } catch (error) {
    if (error instanceof MeetingError) {
      return jsonError(error.message, error.code === "NOT_FOUND" ? 404 : 400, error.code);
    }
    return jsonError("Não foi possível carregar o resumo.", 500);
  }
}

export async function POST(_request: Request, context: RouteContext) {
  const denied = await requireAdminApi();
  if (denied !== true) return denied;
  try {
    const { id } = await context.params;
    const limited = consumeRateLimit(`admin-summary:${id}`, 10, 60_000);
    if (!limited.allowed) {
      return jsonError("Muitas gerações de resumo. Aguarde um minuto.", 429, "RATE_LIMIT");
    }
    const userId = await getAdminMeetingOwnerId(id);
    const summary = await generateSummary(userId, id);
    return jsonOk({ summary }, { status: 201 });
  } catch (error) {
    if (error instanceof MeetingError) {
      return jsonError(error.message, error.code === "NOT_FOUND" ? 404 : 400, error.code);
    }
    if (error instanceof PostMeetingError) {
      return jsonError(error.message, postMeetingStatus(error), error.code);
    }
    console.error("admin generate summary failed");
    return jsonError("Não foi possível gerar o resumo.", 500);
  }
}

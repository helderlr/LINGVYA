import { AuthRequiredError, requireUser } from "@/lib/auth/session";
import { resolveLivePipeline } from "@/lib/ai/providers/pipeline";
import { jsonError, jsonOk } from "@/lib/http";
import { getMeetingForUser, MeetingError } from "@/lib/meetings/service";
import { shouldInterruptUser } from "@/lib/schedules/engine";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(request: Request, context: RouteContext) {
  try {
    const user = await requireUser();
    const halt = await shouldInterruptUser(user.id);
    if (halt.interrupt) {
      return jsonError(
        `${halt.reason ?? "Limite de agendamento atingido."} A gravação já capturada permanece guardada.`,
        429,
        "SCHEDULE_BUDGET",
      );
    }
    const { id } = await context.params;
    const meeting = await getMeetingForUser(user.id, id);
    const url = new URL(request.url);
    const translate = url.searchParams.get("translate") !== "0" && meeting.translationEnabled;
    const pipeline = await resolveLivePipeline({
      translationEnabled: translate,
      targetLanguage: url.searchParams.get("to") ?? undefined,
    });
    return jsonOk({
      ...pipeline,
      meetingId: meeting.id,
    });
  } catch (error) {
    if (error instanceof AuthRequiredError) {
      return jsonError(error.message, 401, "UNAUTHORIZED");
    }
    if (error instanceof MeetingError) {
      return jsonError(error.message, error.code === "NOT_FOUND" ? 404 : 400, error.code);
    }
    return jsonError(error instanceof Error ? error.message : "Falha ao resolver provedor.", 500);
  }
}

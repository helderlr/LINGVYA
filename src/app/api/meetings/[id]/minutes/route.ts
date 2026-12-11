import { AuthRequiredError, requireUser } from "@/lib/auth/session";
import { jsonError, jsonOk } from "@/lib/http";
import { MeetingError } from "@/lib/meetings/service";
import {
  generateMinutes,
  getLatestMinutes,
  listMinutesVersions,
  PostMeetingError,
  saveMinutesVersion,
} from "@/lib/post-meeting/service";
import { consumeRateLimit } from "@/lib/rate-limit";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(request: Request, context: RouteContext) {
  try {
    const user = await requireUser();
    const { id } = await context.params;
    const url = new URL(request.url);
    if (url.searchParams.get("versions") === "1") {
      const versions = await listMinutesVersions(user.id, id);
      return jsonOk({ versions });
    }
    const minutes = await getLatestMinutes(user.id, id);
    return jsonOk({ minutes });
  } catch (error) {
    if (error instanceof AuthRequiredError) {
      return jsonError(error.message, 401, "UNAUTHORIZED");
    }
    if (error instanceof MeetingError) {
      return jsonError(error.message, error.code === "NOT_FOUND" ? 404 : 400, error.code);
    }
    return jsonError("Não foi possível carregar a ata.", 500);
  }
}

export async function POST(_request: Request, context: RouteContext) {
  try {
    const user = await requireUser();
    const { id } = await context.params;
    const limited = consumeRateLimit(`minutes:${user.id}`, 10, 60_000);
    if (!limited.allowed) {
      return jsonError("Muitas gerações de ata. Aguarde um minuto.", 429, "RATE_LIMIT");
    }
    const minutes = await generateMinutes(user.id, id);
    return jsonOk({ minutes }, { status: 201 });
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
    console.error("generate minutes failed");
    return jsonError("Não foi possível gerar a ata.", 500);
  }
}

export async function PATCH(request: Request, context: RouteContext) {
  try {
    const user = await requireUser();
    const { id } = await context.params;
    const body = await request.json();
    const minutes = await saveMinutesVersion(user.id, id, body);
    return jsonOk({ minutes }, { status: 201 });
  } catch (error) {
    if (error instanceof AuthRequiredError) {
      return jsonError(error.message, 401, "UNAUTHORIZED");
    }
    if (error instanceof MeetingError) {
      return jsonError(error.message, error.code === "NOT_FOUND" ? 404 : 400, error.code);
    }
    if (error instanceof PostMeetingError) {
      return jsonError(error.message, 400, error.code);
    }
    console.error("save minutes failed");
    return jsonError("Não foi possível salvar a ata.", 500);
  }
}

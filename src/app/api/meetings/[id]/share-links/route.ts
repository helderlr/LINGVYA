import { AuthRequiredError, requireUser } from "@/lib/auth/session";
import { jsonError, jsonOk } from "@/lib/http";
import { MeetingError } from "@/lib/meetings/service";
import { createShareLink, listShareLinks, ShareError } from "@/lib/share/service";
import { consumeRateLimit } from "@/lib/rate-limit";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: RouteContext) {
  try {
    const user = await requireUser();
    const { id } = await context.params;
    const links = await listShareLinks(user.id, id);
    return jsonOk({ links });
  } catch (error) {
    if (error instanceof AuthRequiredError) {
      return jsonError(error.message, 401, "UNAUTHORIZED");
    }
    if (error instanceof MeetingError) {
      return jsonError(error.message, error.code === "NOT_FOUND" ? 404 : 400, error.code);
    }
    return jsonError("Não foi possível listar os links.", 500);
  }
}

export async function POST(request: Request, context: RouteContext) {
  try {
    const user = await requireUser();
    const { id } = await context.params;
    const limited = consumeRateLimit(`share-create:${user.id}`, 20, 60_000);
    if (!limited.allowed) {
      return jsonError("Muitos links. Aguarde um minuto.", 429, "RATE_LIMIT");
    }
    const body = await request.json();
    const result = await createShareLink(user.id, id, body);
    return jsonOk(result, { status: 201 });
  } catch (error) {
    if (error instanceof AuthRequiredError) {
      return jsonError(error.message, 401, "UNAUTHORIZED");
    }
    if (error instanceof MeetingError) {
      return jsonError(error.message, error.code === "NOT_FOUND" ? 404 : 400, error.code);
    }
    if (error instanceof ShareError) {
      const status =
        error.code === "LIMIT_EXCEEDED"
          ? 403
          : error.code === "ARTIFACT_MISSING"
            ? 400
            : 400;
      return jsonError(error.message, status, error.code);
    }
    console.error("create share link failed");
    return jsonError("Não foi possível criar o link.", 500);
  }
}

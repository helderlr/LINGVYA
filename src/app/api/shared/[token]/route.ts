import { jsonError, jsonOk } from "@/lib/http";
import { resolveSharedArtifact, ShareError } from "@/lib/share/service";
import { consumeRateLimit } from "@/lib/rate-limit";

type RouteContext = { params: Promise<{ token: string }> };

export async function GET(request: Request, context: RouteContext) {
  try {
    const { token } = await context.params;
    const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
    const limited = consumeRateLimit(`shared:${ip}`, 60, 60_000);
    if (!limited.allowed) {
      return jsonError("Muitas consultas a links compartilhados.", 429, "RATE_LIMIT");
    }

    const artifact = await resolveSharedArtifact(token);
    return jsonOk({ artifact });
  } catch (error) {
    if (error instanceof ShareError) {
      const status =
        error.code === "NOT_FOUND"
          ? 404
          : error.code === "EXPIRED" || error.code === "REVOKED"
            ? 410
            : 400;
      return jsonError(error.message, status, error.code);
    }
    return jsonError("Não foi possível abrir o conteúdo compartilhado.", 500);
  }
}

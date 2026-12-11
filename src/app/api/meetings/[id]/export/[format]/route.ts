import { AuthRequiredError, requireUser } from "@/lib/auth/session";
import { ExportError, exportMeetingDocument, type ExportArtifact, type ExportFormat } from "@/lib/export/service";
import { jsonError } from "@/lib/http";
import { MeetingError } from "@/lib/meetings/service";
import { UsageError } from "@/lib/usage/service";
import { consumeRateLimit } from "@/lib/rate-limit";

type RouteContext = { params: Promise<{ id: string; format: string }> };

export async function GET(request: Request, context: RouteContext) {
  try {
    const user = await requireUser();
    const { id, format: rawFormat } = await context.params;
    const limited = consumeRateLimit(`export-doc:${user.id}`, 20, 60_000);
    if (!limited.allowed) {
      return jsonError("Muitas exportações. Aguarde um minuto.", 429, "RATE_LIMIT");
    }

    const format = rawFormat.toLowerCase();
    if (format !== "pdf" && format !== "docx") {
      return jsonError("Formato inválido. Use pdf ou docx.", 400, "VALIDATION");
    }

    const url = new URL(request.url);
    const artifact = (url.searchParams.get("artifact") ?? "minutes") as ExportArtifact;
    if (!["transcript", "summary", "minutes"].includes(artifact)) {
      return jsonError("Artefato inválido.", 400, "VALIDATION");
    }

    const result = await exportMeetingDocument(
      user.id,
      id,
      artifact,
      format as ExportFormat,
    );

    return new Response(new Uint8Array(result.buffer), {
      status: 200,
      headers: {
        "Content-Type": result.contentType,
        "Content-Disposition": `attachment; filename="${result.filename}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    if (error instanceof AuthRequiredError) {
      return jsonError(error.message, 401, "UNAUTHORIZED");
    }
    if (error instanceof MeetingError) {
      return jsonError(error.message, error.code === "NOT_FOUND" ? 404 : 400, error.code);
    }
    if (error instanceof ExportError || error instanceof UsageError) {
      const status =
        error.code === "LIMIT_EXCEEDED" ? 403 : error.code === "EMPTY" ? 400 : 400;
      return jsonError(error.message, status, error.code);
    }
    console.error("document export failed");
    return jsonError("Não foi possível exportar o documento.", 500);
  }
}

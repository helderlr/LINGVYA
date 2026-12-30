import { requireAdminApi } from "@/lib/admin/guard";
import { getAdminMeetingOwnerId } from "@/lib/admin/meeting-access";
import { ExportError, exportMeetingDocument, type ExportArtifact, type ExportFormat } from "@/lib/export/service";
import { jsonError } from "@/lib/http";
import { MeetingError } from "@/lib/meetings/service";
import { consumeRateLimit } from "@/lib/rate-limit";
import { UsageError } from "@/lib/usage/service";

type RouteContext = { params: Promise<{ id: string; format: string }> };

export async function GET(request: Request, context: RouteContext) {
  const denied = await requireAdminApi();
  if (denied !== true) return denied;
  try {
    const { id, format: rawFormat } = await context.params;
    const limited = consumeRateLimit(`admin-export-doc:${id}`, 20, 60_000);
    if (!limited.allowed) {
      return jsonError("Muitas exportações. Aguarde um minuto.", 429, "RATE_LIMIT");
    }

    const format = rawFormat.toLowerCase();
    if (format !== "pdf" && format !== "docx") {
      return jsonError("Formato inválido. Use pdf ou docx.", 400, "VALIDATION");
    }

    const url = new URL(request.url);
    const artifact = (url.searchParams.get("artifact") ?? "transcript") as ExportArtifact;
    if (!["transcript", "summary", "minutes"].includes(artifact)) {
      return jsonError("Artefato inválido.", 400, "VALIDATION");
    }

    const userId = await getAdminMeetingOwnerId(id);
    const result = await exportMeetingDocument(userId, id, artifact, format as ExportFormat, {
      billUser: false,
    });
    return new Response(new Uint8Array(result.buffer), {
      status: 200,
      headers: {
        "Content-Type": result.contentType,
        "Content-Disposition": `attachment; filename="${result.filename}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    if (error instanceof MeetingError) {
      return jsonError(error.message, error.code === "NOT_FOUND" ? 404 : 400, error.code);
    }
    if (error instanceof ExportError || error instanceof UsageError) {
      const status = error.code === "LIMIT_EXCEEDED" ? 403 : 400;
      return jsonError(error.message, status, error.code);
    }
    console.error("admin document export failed");
    return jsonError("Não foi possível exportar o documento.", 500);
  }
}

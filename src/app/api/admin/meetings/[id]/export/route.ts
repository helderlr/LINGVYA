import { requireAdminApi } from "@/lib/admin/guard";
import { getAdminMeetingOwnerId } from "@/lib/admin/meeting-access";
import { jsonError, jsonOk } from "@/lib/http";
import { MeetingError } from "@/lib/meetings/service";
import { buildMeetingExportBundle } from "@/lib/post-meeting/service";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: RouteContext) {
  const denied = await requireAdminApi();
  if (denied !== true) return denied;
  try {
    const { id } = await context.params;
    const userId = await getAdminMeetingOwnerId(id);
    const bundle = await buildMeetingExportBundle(userId, id);
    return jsonOk(bundle);
  } catch (error) {
    if (error instanceof MeetingError) {
      return jsonError(error.message, error.code === "NOT_FOUND" ? 404 : 400, error.code);
    }
    return jsonError("Não foi possível montar a exportação.", 500);
  }
}

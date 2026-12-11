import { AuthRequiredError, requireUser } from "@/lib/auth/session";
import { AudioServiceError, listAudioFilesForMeeting } from "@/lib/audio/service";
import { jsonError, jsonOk } from "@/lib/http";
import { MeetingError } from "@/lib/meetings/service";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: RouteContext) {
  try {
    const user = await requireUser();
    const { id } = await context.params;
    const files = await listAudioFilesForMeeting(user.id, id);
    return jsonOk({ files });
  } catch (error) {
    if (error instanceof AuthRequiredError) {
      return jsonError(error.message, 401, "UNAUTHORIZED");
    }
    if (error instanceof MeetingError) {
      return jsonError(error.message, error.code === "NOT_FOUND" ? 404 : 400, error.code);
    }
    if (error instanceof AudioServiceError) {
      return jsonError(error.message, 400, error.code);
    }
    return jsonError("Não foi possível listar o áudio.", 500);
  }
}

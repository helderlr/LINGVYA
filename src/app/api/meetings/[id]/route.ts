import { AuthRequiredError, requireUser } from "@/lib/auth/session";
import { jsonError, jsonOk } from "@/lib/http";
import { mapMeetingToListItem } from "@/lib/meetings/mappers";
import {
  deleteMeetingForUser,
  getMeetingForUser,
  MeetingError,
  updateMeetingForUser,
} from "@/lib/meetings/service";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function GET(_request: Request, context: RouteContext) {
  try {
    const user = await requireUser();
    const { id } = await context.params;
    const meeting = await getMeetingForUser(user.id, id);
    return jsonOk({ meeting: mapMeetingToListItem(meeting) });
  } catch (error) {
    if (error instanceof AuthRequiredError) {
      return jsonError(error.message, 401, "UNAUTHORIZED");
    }
    if (error instanceof MeetingError) {
      return jsonError(error.message, error.code === "NOT_FOUND" ? 404 : 400, error.code);
    }
    console.error("get meeting failed");
    return jsonError("Não foi possível abrir a reunião.", 500);
  }
}

export async function PATCH(request: Request, context: RouteContext) {
  try {
    const user = await requireUser();
    const { id } = await context.params;
    const body = await request.json();
    const meeting = await updateMeetingForUser(user.id, id, body);
    return jsonOk({ meeting: mapMeetingToListItem(meeting) });
  } catch (error) {
    if (error instanceof AuthRequiredError) {
      return jsonError(error.message, 401, "UNAUTHORIZED");
    }
    if (error instanceof MeetingError) {
      return jsonError(error.message, error.code === "NOT_FOUND" ? 404 : 400, error.code);
    }
    console.error("update meeting failed");
    return jsonError("Não foi possível atualizar a reunião.", 500);
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  try {
    const user = await requireUser();
    const { id } = await context.params;
    await deleteMeetingForUser(user.id, id);
    return jsonOk({ ok: true });
  } catch (error) {
    if (error instanceof AuthRequiredError) {
      return jsonError(error.message, 401, "UNAUTHORIZED");
    }
    if (error instanceof MeetingError) {
      return jsonError(error.message, error.code === "NOT_FOUND" ? 404 : 400, error.code);
    }
    console.error("delete meeting failed");
    return jsonError("Não foi possível excluir a reunião.", 500);
  }
}

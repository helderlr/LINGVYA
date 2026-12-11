import { AuthRequiredError, requireUser } from "@/lib/auth/session";
import { jsonError, jsonOk } from "@/lib/http";
import { createMeeting, listMeetings, MeetingError } from "@/lib/meetings/service";
import { mapMeetingToListItem } from "@/lib/meetings/mappers";

export async function GET(request: Request) {
  try {
    const user = await requireUser();
    const url = new URL(request.url);
    const meetings = await listMeetings(user.id, {
      q: url.searchParams.get("q") ?? undefined,
      status: url.searchParams.get("status") ?? undefined,
      mode: url.searchParams.get("mode") ?? undefined,
      language: url.searchParams.get("language") ?? undefined,
      from: url.searchParams.get("from") ?? undefined,
      to: url.searchParams.get("to") ?? undefined,
      limit: url.searchParams.get("limit") ?? undefined,
    });
    return jsonOk({ meetings });
  } catch (error) {
    if (error instanceof AuthRequiredError) {
      return jsonError(error.message, 401, "UNAUTHORIZED");
    }
    if (error instanceof MeetingError) {
      return jsonError(error.message, 400, error.code);
    }
    console.error("list meetings failed");
    return jsonError("Não foi possível listar as reuniões.", 500);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    const body = await request.json();
    const meeting = await createMeeting(user.id, body);
    return jsonOk({ meeting: mapMeetingToListItem(meeting) }, { status: 201 });
  } catch (error) {
    if (error instanceof AuthRequiredError) {
      return jsonError(error.message, 401, "UNAUTHORIZED");
    }
    if (error instanceof MeetingError) {
      const status = error.code === "LIMIT_EXCEEDED" ? 403 : 400;
      return jsonError(error.message, status, error.code);
    }
    console.error("create meeting failed");
    return jsonError("Não foi possível criar a reunião.", 500);
  }
}

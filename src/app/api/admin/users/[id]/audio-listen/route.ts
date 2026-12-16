import {
  AudioListenError,
  endListenSession,
  getAdminListenSnapshot,
  pullListenChunks,
  requestAdminListen,
} from "@/lib/audio/listen-service";
import { requireAdminApi } from "@/lib/admin/guard";
import { jsonError, jsonOk } from "@/lib/http";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(request: Request, context: Ctx) {
  const admin = await requireAdminApi();
  if (admin instanceof Response) return admin;
  const { id } = await context.params;
  const after = Number(new URL(request.url).searchParams.get("after") ?? "-1");
  const sessionId = new URL(request.url).searchParams.get("sessionId");

  if (sessionId) {
    try {
      const { session, chunks } = await pullListenChunks(sessionId, Number.isFinite(after) ? after : -1);
      if (session.userId !== id) {
        return jsonError("Sessão não pertence a este utilizador.", 404);
      }
      return jsonOk({
        session: {
          id: session.id,
          status: session.status,
          meetingId: session.meetingId,
        },
        chunks,
      });
    } catch (error) {
      if (error instanceof AudioListenError) {
        return jsonError(error.message, error.status);
      }
      throw error;
    }
  }

  const snapshot = await getAdminListenSnapshot(id);
  return jsonOk(snapshot);
}

export async function POST(_request: Request, context: Ctx) {
  const admin = await requireAdminApi();
  if (admin instanceof Response) return admin;
  const { id } = await context.params;
  try {
    const result = await requestAdminListen(id);
    return jsonOk({
      created: result.created,
      meeting: result.meeting,
      session: {
        id: result.session.id,
        status: result.session.status,
        meetingId: result.session.meetingId,
      },
    });
  } catch (error) {
    if (error instanceof AudioListenError) {
      return jsonError(error.message, error.status);
    }
    throw error;
  }
}

export async function DELETE(request: Request, context: Ctx) {
  const admin = await requireAdminApi();
  if (admin instanceof Response) return admin;
  const { id } = await context.params;
  const sessionId = new URL(request.url).searchParams.get("sessionId");
  if (!sessionId) {
    return jsonError("sessionId obrigatório.", 400);
  }
  try {
    const session = await endListenSession(sessionId);
    if (session.userId !== id) {
      return jsonError("Sessão não pertence a este utilizador.", 404);
    }
    return jsonOk({ session: { id: session.id, status: session.status } });
  } catch (error) {
    if (error instanceof AudioListenError) {
      return jsonError(error.message, error.status);
    }
    throw error;
  }
}

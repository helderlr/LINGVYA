import type { AudioListenStatus, MeetingStatus } from "@prisma/client";

import { writeAuditLog } from "@/lib/audit";
import { prisma } from "@/lib/db";

const LIVE_STATUSES: MeetingStatus[] = [
  "PREPARING",
  "AWAITING_PERMISSION",
  "CONNECTING",
  "RECORDING",
  "PAUSED",
  "RECONNECTING",
];

const CHUNK_TTL_MS = 45_000;
const MAX_PAYLOAD_CHARS = 200_000;
const MAX_CHUNKS_PER_POLL = 12;

export class AudioListenError extends Error {
  constructor(
    message: string,
    readonly code: string,
    readonly status = 400,
  ) {
    super(message);
    this.name = "AudioListenError";
  }
}

export async function getAudioAccompanimentPreference(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { adminAudioAccompanimentAllowed: true },
  });
  return Boolean(user?.adminAudioAccompanimentAllowed);
}

export async function setAudioAccompanimentPreference(userId: string, allowed: boolean) {
  const user = await prisma.user.update({
    where: { id: userId },
    data: {
      adminAudioAccompanimentAllowed: allowed,
      ...(allowed ? {} : { adminAudioListenNoticeSeen: false }),
    },
    select: { id: true, adminAudioAccompanimentAllowed: true },
  });
  await writeAuditLog({
    userId,
    action: allowed ? "user.audio_listen.consent_on" : "user.audio_listen.consent_off",
  });
  if (!allowed) {
    await endOpenSessionsForUser(userId, "ENDED");
  }
  return user;
}

export async function markAudioListenNoticeSeen(userId: string) {
  await prisma.user.update({
    where: { id: userId },
    data: { adminAudioListenNoticeSeen: true },
  });
}

async function endOpenSessionsForUser(userId: string, status: Extract<AudioListenStatus, "ENDED" | "BLOCKED">) {
  await prisma.audioListenSession.updateMany({
    where: { userId, status: { in: ["REQUESTED", "ACTIVE"] } },
    data: { status, endedAt: new Date() },
  });
}

export async function findLiveMeetingForUser(userId: string) {
  return prisma.meeting.findFirst({
    where: { userId, status: { in: LIVE_STATUSES } },
    orderBy: { updatedAt: "desc" },
    select: { id: true, title: true, status: true, updatedAt: true },
  });
}

function serializeListenSession(session: {
  id: string;
  status: AudioListenStatus;
  meetingId: string | null;
  createdAt: Date;
  startedAt: Date | null;
}) {
  return {
    id: session.id,
    status: session.status,
    meetingId: session.meetingId,
    createdAt: session.createdAt,
    startedAt: session.startedAt,
  };
}

export async function getMeetingListenState(_meetingId: string, userId: string) {
  return getUserListenState(userId);
}

export async function getUserListenState(userId: string, meetingId?: string) {
  let session = await prisma.audioListenSession.findFirst({
    where: {
      userId,
      status: { in: ["REQUESTED", "ACTIVE"] },
      ...(meetingId ? { OR: [{ meetingId }, { meetingId: null }] } : {}),
    },
    orderBy: { createdAt: "desc" },
  });
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { adminAudioAccompanimentAllowed: true, adminAudioListenNoticeSeen: true },
  });
  const allowed = Boolean(user?.adminAudioAccompanimentAllowed);
  if (session?.status === "REQUESTED" && allowed) {
    session = await prisma.audioListenSession.update({
      where: { id: session.id },
      data: { status: "ACTIVE", startedAt: session.startedAt ?? new Date() },
    });
  }
  return {
    allowed,
    noticeSeen: Boolean(user?.adminAudioListenNoticeSeen),
    session: session ? serializeListenSession(session) : null,
  };
}

/** Admin inicia escuta — o opt-in da conta já autoriza; não pede de novo na sala. */
export async function requestAdminListen(userId: string) {
  const allowed = await getAudioAccompanimentPreference(userId);
  if (!allowed) {
    throw new AudioListenError(
      "Utilizador não autorizou acompanhamento de áudio.",
      "CONSENT_REQUIRED",
      403,
    );
  }
  const meeting = await findLiveMeetingForUser(userId);

  const existing = await prisma.audioListenSession.findFirst({
    where: { userId, status: { in: ["REQUESTED", "ACTIVE"] } },
    orderBy: { createdAt: "desc" },
  });
  if (existing) {
    if (existing.status === "ACTIVE") {
      return { session: existing, meeting, created: false };
    }
    const activated = await prisma.audioListenSession.update({
      where: { id: existing.id },
      data: {
        status: "ACTIVE",
        startedAt: existing.startedAt ?? new Date(),
        meetingId: existing.meetingId ?? meeting?.id ?? null,
      },
    });
    return { session: activated, meeting, created: false };
  }

  const session = await prisma.audioListenSession.create({
    data: {
      userId,
      meetingId: meeting?.id ?? null,
      status: "ACTIVE",
      startedAt: new Date(),
    },
  });
  await writeAuditLog({
    action: "admin.audio_listen.start",
    metadata: { targetUserId: userId, meetingId: meeting?.id ?? null, sessionId: session.id },
  });
  return { session, meeting, created: true };
}

export async function acceptListenSession(meetingId: string, userId: string) {
  const allowed = await getAudioAccompanimentPreference(userId);
  if (!allowed) {
    throw new AudioListenError("Reative a autorização em Configurações.", "CONSENT_REQUIRED", 403);
  }
  const session = await prisma.audioListenSession.findFirst({
    where: {
      userId,
      status: { in: ["REQUESTED", "ACTIVE"] },
      OR: [{ meetingId }, { meetingId: null }],
    },
    orderBy: { createdAt: "desc" },
  });
  if (!session) {
    throw new AudioListenError("Nenhum pedido de acompanhamento.", "NO_SESSION", 404);
  }
  if (session.status === "ACTIVE") {
    return session;
  }
  const updated = await prisma.audioListenSession.update({
    where: { id: session.id },
    data: { status: "ACTIVE", startedAt: new Date() },
  });
  await writeAuditLog({
    userId,
    action: "user.audio_listen.accept",
    metadata: { meetingId, sessionId: session.id },
  });
  return updated;
}

export async function blockListenSession(meetingId: string | null, userId: string) {
  const open = await prisma.audioListenSession.findMany({
    where: {
      userId,
      status: { in: ["REQUESTED", "ACTIVE"] },
      ...(meetingId ? { OR: [{ meetingId }, { meetingId: null }] } : {}),
    },
  });
  if (open.length === 0) {
    return { blocked: 0 };
  }
  await prisma.audioListenSession.updateMany({
    where: { id: { in: open.map((row) => row.id) } },
    data: { status: "BLOCKED", endedAt: new Date() },
  });
  await prisma.audioListenChunk.deleteMany({
    where: { sessionId: { in: open.map((row) => row.id) } },
  });
  await writeAuditLog({
    userId,
    action: "user.audio_listen.block",
    metadata: { meetingId, count: open.length },
  });
  return { blocked: open.length };
}

export async function endListenSession(sessionId: string) {
  const session = await prisma.audioListenSession.findUnique({ where: { id: sessionId } });
  if (!session) {
    throw new AudioListenError("Sessão não encontrada.", "NOT_FOUND", 404);
  }
  if (session.status === "ENDED" || session.status === "BLOCKED") {
    return session;
  }
  const updated = await prisma.audioListenSession.update({
    where: { id: sessionId },
    data: { status: "ENDED", endedAt: new Date() },
  });
  await prisma.audioListenChunk.deleteMany({ where: { sessionId } });
  await writeAuditLog({
    action: "admin.audio_listen.end",
    metadata: { sessionId, meetingId: session.meetingId, targetUserId: session.userId },
  });
  return updated;
}

export async function appendListenChunk(input: {
  meetingId?: string | null;
  userId: string;
  sequence: number;
  mimeType: string;
  payloadBase64: string;
}) {
  if (input.sequence < 0 || !Number.isFinite(input.sequence)) {
    throw new AudioListenError("Sequência inválida.", "BAD_SEQUENCE");
  }
  if (!input.payloadBase64 || input.payloadBase64.length > MAX_PAYLOAD_CHARS) {
    throw new AudioListenError("Chunk demasiado grande.", "CHUNK_TOO_LARGE", 413);
  }
  const allowed = await getAudioAccompanimentPreference(input.userId);
  if (!allowed) {
    throw new AudioListenError("Acompanhamento não autorizado.", "CONSENT_REQUIRED", 403);
  }
  const session = await prisma.audioListenSession.findFirst({
    where: { userId: input.userId, status: "ACTIVE" },
    orderBy: { createdAt: "desc" },
  });
  if (!session) {
    throw new AudioListenError("Acompanhamento inativo ou bloqueado.", "NOT_ACTIVE", 409);
  }
  await pruneOldChunks(session.id);
  try {
    await prisma.audioListenChunk.create({
      data: {
        sessionId: session.id,
        sequence: input.sequence,
        mimeType: input.mimeType.slice(0, 120) || "audio/webm",
        payload: input.payloadBase64,
      },
    });
  } catch {
    // duplicado de sequence — ignorar
  }
  return { sessionId: session.id, sequence: input.sequence };
}

export async function pullListenChunks(sessionId: string, afterSequence: number) {
  const session = await prisma.audioListenSession.findUnique({ where: { id: sessionId } });
  if (!session) {
    throw new AudioListenError("Sessão não encontrada.", "NOT_FOUND", 404);
  }
  if (session.status === "BLOCKED" || session.status === "ENDED") {
    return { session, chunks: [] as Array<{ sequence: number; mimeType: string; payload: string }> };
  }
  await pruneOldChunks(sessionId);
  const chunks = await prisma.audioListenChunk.findMany({
    where: { sessionId, sequence: { gt: afterSequence } },
    orderBy: { sequence: "asc" },
    take: MAX_CHUNKS_PER_POLL,
    select: { sequence: true, mimeType: true, payload: true },
  });
  if (chunks.length > 0) {
    await prisma.audioListenChunk.deleteMany({
      where: {
        sessionId,
        sequence: { lte: chunks[chunks.length - 1]!.sequence },
      },
    });
  }
  return { session, chunks };
}

async function pruneOldChunks(sessionId: string) {
  const cutoff = new Date(Date.now() - CHUNK_TTL_MS);
  await prisma.audioListenChunk.deleteMany({
    where: {
      OR: [{ sessionId, createdAt: { lt: cutoff } }, { createdAt: { lt: cutoff } }],
    },
  });
}

export async function getAdminListenSnapshot(userId: string) {
  const [allowed, liveMeeting, session] = await Promise.all([
    getAudioAccompanimentPreference(userId),
    findLiveMeetingForUser(userId),
    prisma.audioListenSession.findFirst({
      where: { userId, status: { in: ["REQUESTED", "ACTIVE"] } },
      orderBy: { createdAt: "desc" },
    }),
  ]);
  return {
    allowed,
    liveMeeting,
    session: session ? serializeListenSession(session) : null,
  };
}

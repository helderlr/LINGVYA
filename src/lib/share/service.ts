import type { ShareArtifactType } from "@prisma/client";

import { writeAuditLog } from "@/lib/audit";
import { createOpaqueToken, hashToken } from "@/lib/crypto/tokens";
import { prisma } from "@/lib/db";
import { getMeetingForUser, MeetingError } from "@/lib/meetings/service";
import {
  getLatestMinutes,
  getLatestSummary,
  serializeMinutes,
  serializeSummary,
} from "@/lib/post-meeting/service";
import { renderTranscriptText } from "@/lib/post-meeting/render";
import {
  assertCanCreateShareLink,
  recordUsageEvent,
} from "@/lib/usage/service";
import { createShareLinkSchema } from "@/lib/validation/share";

export class ShareError extends Error {
  constructor(
    message: string,
    readonly code:
      | "VALIDATION"
      | "NOT_FOUND"
      | "EXPIRED"
      | "REVOKED"
      | "LIMIT_EXCEEDED"
      | "ARTIFACT_MISSING",
  ) {
    super(message);
    this.name = "ShareError";
  }
}

function serializeLink(link: {
  id: string;
  meetingId: string;
  artifactType: ShareArtifactType;
  artifactId: string | null;
  artifactVersion: number | null;
  expiresAt: Date;
  revokedAt: Date | null;
  createdAt: Date;
}) {
  return {
    id: link.id,
    meetingId: link.meetingId,
    artifactType: link.artifactType,
    artifactId: link.artifactId,
    artifactVersion: link.artifactVersion,
    expiresAt: link.expiresAt.toISOString(),
    revokedAt: link.revokedAt?.toISOString() ?? null,
    createdAt: link.createdAt.toISOString(),
    active: !link.revokedAt && link.expiresAt.getTime() > Date.now(),
  };
}

export async function listShareLinks(userId: string, meetingId: string) {
  await getMeetingForUser(userId, meetingId);
  const links = await prisma.shareLink.findMany({
    where: { meetingId, createdByUserId: userId },
    orderBy: { createdAt: "desc" },
  });
  return links.map(serializeLink);
}

export async function createShareLink(userId: string, meetingId: string, raw: unknown) {
  try {
    await assertCanCreateShareLink(userId);
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "LIMIT_EXCEEDED") {
      throw new ShareError(
        error instanceof Error ? error.message : "Limite de links.",
        "LIMIT_EXCEEDED",
      );
    }
    throw error;
  }

  const parsed = createShareLinkSchema.safeParse(raw);
  if (!parsed.success) {
    throw new ShareError(parsed.error.issues[0]?.message ?? "Pedido inválido.", "VALIDATION");
  }

  const meeting = await getMeetingForUser(userId, meetingId);
  let artifactId: string | null = null;
  let artifactVersion: number | null = null;

  if (parsed.data.artifactType === "SUMMARY") {
    const summary = await getLatestSummary(userId, meetingId);
    if (!summary) {
      throw new ShareError("Gere um resumo antes de compartilhar.", "ARTIFACT_MISSING");
    }
    artifactId = summary.id;
    artifactVersion = summary.version;
  } else if (parsed.data.artifactType === "TRANSCRIPT") {
    const count = await prisma.transcriptSegment.count({
      where: { meetingId: meeting.id, isFinal: true },
    });
    if (count === 0) {
      throw new ShareError("Ainda não há balões salvos para compartilhar.", "ARTIFACT_MISSING");
    }
  } else {
    const minutes = await getLatestMinutes(userId, meetingId);
    if (!minutes) {
      throw new ShareError("Gere uma ata antes de compartilhar.", "ARTIFACT_MISSING");
    }
    artifactId = minutes.id;
    artifactVersion = minutes.version;
  }

  const token = createOpaqueToken(32);
  const expiresAt = new Date(Date.now() + parsed.data.expiresInHours * 60 * 60 * 1000);

  const link = await prisma.shareLink.create({
    data: {
      meetingId: meeting.id,
      artifactType: parsed.data.artifactType,
      artifactId,
      artifactVersion,
      tokenHash: hashToken(token),
      expiresAt,
      createdByUserId: userId,
    },
  });

  await recordUsageEvent({
    userId,
    meetingId,
    eventType: "share_link_create",
    quantity: 1,
    unit: "COUNT",
    metadata: {
      artifactType: parsed.data.artifactType,
      shareLinkId: link.id,
    },
  });
  await writeAuditLog({
    userId,
    meetingId,
    action: "share_link.create",
    metadata: {
      shareLinkId: link.id,
      artifactType: parsed.data.artifactType,
      artifactVersion,
      expiresAt: expiresAt.toISOString(),
    },
  });

  return {
    link: serializeLink(link),
    // token em claro só nesta resposta
    token,
    path: `/compartilhado/${token}`,
  };
}

export async function revokeShareLink(
  userId: string,
  meetingId: string,
  shareLinkId: string,
) {
  await getMeetingForUser(userId, meetingId);
  const link = await prisma.shareLink.findFirst({
    where: { id: shareLinkId, meetingId, createdByUserId: userId },
  });
  if (!link) {
    throw new ShareError("Link não encontrado.", "NOT_FOUND");
  }
  if (link.revokedAt) {
    return serializeLink(link);
  }

  const updated = await prisma.shareLink.update({
    where: { id: link.id },
    data: { revokedAt: new Date() },
  });

  await writeAuditLog({
    userId,
    meetingId,
    action: "share_link.revoke",
    metadata: { shareLinkId: link.id },
  });

  return serializeLink(updated);
}

export async function resolveSharedArtifact(token: string) {
  const link = await prisma.shareLink.findUnique({
    where: { tokenHash: hashToken(token) },
    include: {
      meeting: { select: { id: true, title: true, userId: true } },
    },
  });

  if (!link) {
    throw new ShareError("Link inválido.", "NOT_FOUND");
  }
  if (link.revokedAt) {
    throw new ShareError("Este link foi revogado.", "REVOKED");
  }
  if (link.expiresAt.getTime() <= Date.now()) {
    throw new ShareError("Este link expirou.", "EXPIRED");
  }

  await writeAuditLog({
    userId: null,
    meetingId: link.meetingId,
    action: "share_link.access",
    metadata: {
      shareLinkId: link.id,
      artifactType: link.artifactType,
      // sem token
    },
  });

  if (link.artifactType === "TRANSCRIPT") {
    const segments = await prisma.transcriptSegment.findMany({
      where: { meetingId: link.meetingId, isFinal: true },
      orderBy: { sequence: "asc" },
    });
    if (segments.length === 0) {
      throw new ShareError("Transcrição indisponível.", "ARTIFACT_MISSING");
    }
    return {
      meetingTitle: link.meeting.title,
      artifactType: "TRANSCRIPT" as const,
      expiresAt: link.expiresAt.toISOString(),
      summary: null,
      minutes: null,
      transcriptText: renderTranscriptText(segments),
      scopeNote:
        "Este link expõe os balões da transcrição e da tradução. O áudio não está incluído.",
    };
  }

  if (link.artifactType === "SUMMARY") {
    const row = link.artifactId
      ? await prisma.meetingSummary.findFirst({
          where: { id: link.artifactId, meetingId: link.meetingId },
        })
      : await prisma.meetingSummary.findFirst({
          where: { meetingId: link.meetingId },
          orderBy: { version: "desc" },
        });
    if (!row) {
      throw new ShareError("Resumo indisponível.", "ARTIFACT_MISSING");
    }
    return {
      meetingTitle: link.meeting.title,
      artifactType: "SUMMARY" as const,
      expiresAt: link.expiresAt.toISOString(),
      summary: serializeSummary(row),
      minutes: null,
      transcriptText: null,
      scopeNote:
        "Este link expõe somente o resumo selecionado. Áudio e transcrição completa não estão incluídos.",
    };
  }

  const row = link.artifactId
    ? await prisma.meetingMinutes.findFirst({
        where: { id: link.artifactId, meetingId: link.meetingId },
      })
    : await prisma.meetingMinutes.findFirst({
        where: { meetingId: link.meetingId },
        orderBy: { version: "desc" },
      });
  if (!row) {
    throw new ShareError("Ata indisponível.", "ARTIFACT_MISSING");
  }

  return {
    meetingTitle: link.meeting.title,
    artifactType: "MINUTES" as const,
    expiresAt: link.expiresAt.toISOString(),
    summary: null,
    minutes: serializeMinutes(row),
    transcriptText: null,
    scopeNote:
      "Este link expõe somente a ata selecionada. Áudio e transcrição completa não estão incluídos.",
  };
}

export { MeetingError };

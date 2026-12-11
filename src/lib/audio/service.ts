import type { AudioFile, AudioSyncStatus, UploadStatus } from "@prisma/client";

import { prisma } from "@/lib/db";
import { getMeetingForUser, MeetingError } from "@/lib/meetings/service";
import { buildAudioObjectKey, meetingAudioPrefix } from "@/lib/storage/keys";
import {
  createPresignedGetUrl,
  createPresignedPutUrl,
  deleteObject,
  deletePrefix,
  getSpacesConfig,
  headObject,
  listObjectKeys,
  SpacesError,
} from "@/lib/storage/spaces";
import {
  confirmUploadBodySchema,
  normalizeAudioMimeType,
  uploadUrlBodySchema,
  type ConfirmUploadBody,
  type UploadUrlBody,
} from "@/lib/validation/audio";

export class AudioServiceError extends Error {
  constructor(
    message: string,
    readonly code:
      | "VALIDATION"
      | "NOT_FOUND"
      | "SPACES_NOT_CONFIGURED"
      | "OBJECT_MISSING"
      | "SIZE_MISMATCH"
      | "RECORDING_DISABLED"
      | "PROVIDER",
  ) {
    super(message);
    this.name = "AudioServiceError";
  }
}

function mapSpacesError(error: unknown): never {
  if (error instanceof SpacesError) {
    if (error.code === "NOT_CONFIGURED") {
      throw new AudioServiceError(error.message, "SPACES_NOT_CONFIGURED");
    }
    if (error.code === "OBJECT_MISSING") {
      throw new AudioServiceError(error.message, "OBJECT_MISSING");
    }
    if (error.code === "SIZE_MISMATCH") {
      throw new AudioServiceError(error.message, "SIZE_MISMATCH");
    }
    throw new AudioServiceError(error.message, "PROVIDER");
  }
  throw error;
}

export function serializeAudioFile(file: AudioFile) {
  return {
    id: file.id,
    meetingId: file.meetingId,
    partNumber: file.partNumber,
    clientPartId: file.clientPartId,
    mimeType: file.mimeType,
    sizeBytes: Number(file.sizeBytes),
    durationMs: file.durationMs,
    checksum: file.checksum,
    uploadStatus: file.uploadStatus as UploadStatus,
    attemptCount: file.attemptCount,
    lastError: file.lastError,
    confirmedAt: file.confirmedAt?.toISOString() ?? null,
    createdAt: file.createdAt.toISOString(),
    // objectKey nunca vai ao browser
  };
}

async function refreshMeetingSyncStatus(meetingId: string): Promise<AudioSyncStatus> {
  const [pending, failed, confirmed] = await Promise.all([
    prisma.audioFile.count({
      where: { meetingId, uploadStatus: { in: ["PENDING", "UPLOADING"] } },
    }),
    prisma.audioFile.count({ where: { meetingId, uploadStatus: "FAILED" } }),
    prisma.audioFile.count({ where: { meetingId, uploadStatus: "CONFIRMED" } }),
  ]);

  let audioSyncStatus: AudioSyncStatus = "IDLE";
  if (pending > 0) {
    audioSyncStatus = "SYNCING";
  } else if (failed > 0) {
    audioSyncStatus = "INCOMPLETE";
  } else if (confirmed > 0) {
    audioSyncStatus = "COMPLETE";
  }

  await prisma.meeting.update({
    where: { id: meetingId },
    data: { audioSyncStatus },
  });

  return audioSyncStatus;
}

export async function listAudioFilesForMeeting(userId: string, meetingId: string) {
  await getMeetingForUser(userId, meetingId);
  const files = await prisma.audioFile.findMany({
    where: { meetingId },
    orderBy: { partNumber: "asc" },
  });
  return files.map(serializeAudioFile);
}

export async function createUploadUrl(userId: string, meetingId: string, raw: UploadUrlBody) {
  if (!getSpacesConfig()) {
    throw new AudioServiceError(
      "Spaces não configurado. A captura local continua; o upload fica pendente.",
      "SPACES_NOT_CONFIGURED",
    );
  }

  const parsed = uploadUrlBodySchema.safeParse(raw);
  if (!parsed.success) {
    throw new AudioServiceError(
      parsed.error.issues[0]?.message ?? "Pedido de upload inválido.",
      "VALIDATION",
    );
  }

  const meeting = await getMeetingForUser(userId, meetingId);
  if (!meeting.recordingEnabled) {
    throw new AudioServiceError("Gravação desligada nesta reunião.", "RECORDING_DISABLED");
  }

  const mimeType = normalizeAudioMimeType(parsed.data.mimeType);
  const objectKey = buildAudioObjectKey({
    userId,
    meetingId,
    partNumber: parsed.data.partNumber,
    clientPartId: parsed.data.clientPartId,
    mimeType,
  });

  const existing = await prisma.audioFile.findUnique({
    where: {
      meetingId_partNumber: {
        meetingId,
        partNumber: parsed.data.partNumber,
      },
    },
  });

  if (existing?.uploadStatus === "CONFIRMED") {
    throw new AudioServiceError("Esta parte já foi confirmada no Spaces.", "VALIDATION");
  }

  let audioFile: AudioFile;
  if (existing) {
    audioFile = await prisma.audioFile.update({
      where: { id: existing.id },
      data: {
        clientPartId: parsed.data.clientPartId,
        objectKey,
        mimeType,
        sizeBytes: BigInt(parsed.data.sizeBytes),
        durationMs: parsed.data.durationMs ?? null,
        checksum: parsed.data.checksum ?? null,
        uploadStatus: "UPLOADING",
        attemptCount: { increment: 1 },
        lastError: null,
      },
    });
  } else {
    audioFile = await prisma.audioFile.create({
      data: {
        meetingId,
        partNumber: parsed.data.partNumber,
        clientPartId: parsed.data.clientPartId,
        objectKey,
        mimeType,
        sizeBytes: BigInt(parsed.data.sizeBytes),
        durationMs: parsed.data.durationMs ?? null,
        checksum: parsed.data.checksum ?? null,
        uploadStatus: "UPLOADING",
        attemptCount: 1,
      },
    });
  }

  await refreshMeetingSyncStatus(meetingId);

  try {
    const signed = await createPresignedPutUrl({
      objectKey: audioFile.objectKey,
      mimeType,
    });
    return {
      audioFile: serializeAudioFile(audioFile),
      uploadUrl: signed.uploadUrl,
      expiresInSeconds: signed.expiresInSeconds,
      requiredHeaders: {
        "Content-Type": mimeType,
      },
    };
  } catch (error) {
    await prisma.audioFile.update({
      where: { id: audioFile.id },
      data: {
        uploadStatus: "FAILED",
        lastError: error instanceof Error ? error.message : "Falha ao assinar URL",
      },
    });
    await refreshMeetingSyncStatus(meetingId);
    mapSpacesError(error);
  }
}

export async function confirmAudioUpload(
  userId: string,
  meetingId: string,
  raw: ConfirmUploadBody,
) {
  const parsed = confirmUploadBodySchema.safeParse(raw);
  if (!parsed.success) {
    throw new AudioServiceError(
      parsed.error.issues[0]?.message ?? "Confirmação inválida.",
      "VALIDATION",
    );
  }

  await getMeetingForUser(userId, meetingId);

  const audioFile = await prisma.audioFile.findFirst({
    where: { id: parsed.data.audioFileId, meetingId },
  });
  if (!audioFile) {
    throw new AudioServiceError("Parte de áudio não encontrada.", "NOT_FOUND");
  }

  if (audioFile.uploadStatus === "CONFIRMED") {
    return {
      audioFile: serializeAudioFile(audioFile),
      audioSyncStatus: await refreshMeetingSyncStatus(meetingId),
    };
  }


  try {
    const head = await headObject(audioFile.objectKey);
    if (head.contentLength !== parsed.data.sizeBytes) {
      throw new SpacesError(
        `Tamanho no Spaces (${head.contentLength}) difere do enviado (${parsed.data.sizeBytes}).`,
        "SIZE_MISMATCH",
      );
    }
    if (Number(audioFile.sizeBytes) !== parsed.data.sizeBytes) {
      throw new SpacesError("Tamanho diverge do registro no banco.", "SIZE_MISMATCH");
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : "Falha na confirmação";
    await prisma.audioFile.update({
      where: { id: audioFile.id },
      data: { uploadStatus: "FAILED", lastError: message },
    });
    await refreshMeetingSyncStatus(meetingId);
    mapSpacesError(error);
  }

  const confirmed = await prisma.audioFile.update({
    where: { id: audioFile.id },
    data: {
      uploadStatus: "CONFIRMED",
      checksum: parsed.data.checksum ?? audioFile.checksum,
      confirmedAt: new Date(),
      lastError: null,
    },
  });

  const { recordStorageBytes } = await import("@/lib/usage/service");
  await recordStorageBytes(userId, meetingId, Number(confirmed.sizeBytes));

  return {
    audioFile: serializeAudioFile(confirmed),
    audioSyncStatus: await refreshMeetingSyncStatus(meetingId),
  };
}

export async function getPlaybackUrl(userId: string, meetingId: string, audioFileId: string) {
  await getMeetingForUser(userId, meetingId);
  const audioFile = await prisma.audioFile.findFirst({
    where: { id: audioFileId, meetingId },
  });
  if (!audioFile) {
    throw new AudioServiceError("Parte de áudio não encontrada.", "NOT_FOUND");
  }
  if (audioFile.uploadStatus !== "CONFIRMED") {
    throw new AudioServiceError("Parte ainda não confirmada no Spaces.", "VALIDATION");
  }

  try {
    const signed = await createPresignedGetUrl({ objectKey: audioFile.objectKey });
    return {
      audioFileId: audioFile.id,
      partNumber: audioFile.partNumber,
      playbackUrl: signed.playbackUrl,
      expiresInSeconds: signed.expiresInSeconds,
      mimeType: audioFile.mimeType,
    };
  } catch (error) {
    mapSpacesError(error);
  }
}

export async function markMeetingAudioIncompleteOnFinish(userId: string, meetingId: string) {
  await getMeetingForUser(userId, meetingId);
  const pending = await prisma.audioFile.count({
    where: { meetingId, uploadStatus: { in: ["PENDING", "UPLOADING", "FAILED"] } },
  });
  if (pending > 0) {
    await prisma.meeting.update({
      where: { id: meetingId },
      data: { audioSyncStatus: "INCOMPLETE" },
    });
    return "INCOMPLETE" as const;
  }
  return refreshMeetingSyncStatus(meetingId);
}

export async function reconcileMeetingAudio(userId: string, meetingId: string) {
  if (!getSpacesConfig()) {
    throw new AudioServiceError("Spaces não configurado.", "SPACES_NOT_CONFIGURED");
  }

  await getMeetingForUser(userId, meetingId);
  const files = await prisma.audioFile.findMany({ where: { meetingId } });
  const knownKeys = new Set(files.map((file) => file.objectKey));
  const prefix = meetingAudioPrefix(userId, meetingId);

  let confirmedFromHead = 0;
  let markedFailed = 0;

  for (const file of files) {
    if (file.uploadStatus === "CONFIRMED") {
      continue;
    }
    try {
      const head = await headObject(file.objectKey);
      if (head.contentLength === Number(file.sizeBytes)) {
        await prisma.audioFile.update({
          where: { id: file.id },
          data: {
            uploadStatus: "CONFIRMED",
            confirmedAt: new Date(),
            lastError: null,
          },
        });
        confirmedFromHead += 1;
      } else {
        await prisma.audioFile.update({
          where: { id: file.id },
          data: {
            uploadStatus: "FAILED",
            lastError: "Tamanho divergente na reconciliação.",
          },
        });
        markedFailed += 1;
      }
    } catch (error) {
      if (error instanceof SpacesError && error.code === "OBJECT_MISSING") {
        if (file.uploadStatus === "UPLOADING" || file.uploadStatus === "PENDING") {
          // deixa pendente para retentativa do cliente; só marca falha se já tentou várias vezes
          if (file.attemptCount >= 5) {
            await prisma.audioFile.update({
              where: { id: file.id },
              data: {
                uploadStatus: "FAILED",
                lastError: "Objeto ausente após várias tentativas.",
              },
            });
            markedFailed += 1;
          }
        }
      } else {
        mapSpacesError(error);
      }
    }
  }

  const remoteKeys = await listObjectKeys(prefix);
  let orphansDeleted = 0;
  const graceMs = 15 * 60_000;
  for (const key of remoteKeys) {
    if (knownKeys.has(key)) {
      continue;
    }
    // órfão: presente no Spaces e ausente no banco
    try {
      await deleteObject(key);
      orphansDeleted += 1;
    } catch {
      // ignora falha pontual de limpeza
    }
  }

  void graceMs; // reserva para política futura baseada em LastModified

  const audioSyncStatus = await refreshMeetingSyncStatus(meetingId);
  return {
    confirmedFromHead,
    markedFailed,
    orphansDeleted,
    audioSyncStatus,
  };
}

export async function deleteMeetingAudioObjects(userId: string, meetingId: string): Promise<number> {
  if (!getSpacesConfig()) {
    return 0;
  }
  try {
    return await deletePrefix(meetingAudioPrefix(userId, meetingId));
  } catch (error) {
    if (error instanceof SpacesError && error.code === "NOT_CONFIGURED") {
      return 0;
    }
    console.error("deleteMeetingAudioObjects failed");
    return 0;
  }
}

export { MeetingError };

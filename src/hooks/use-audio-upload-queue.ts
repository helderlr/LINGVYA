"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { sha256Hex } from "@/lib/audio/checksum";
import type { LocalAudioPart } from "@/lib/audio/parts";
import {
  deleteQueuedPart,
  isIndexedDbAvailable,
  listQueuedPartsForMeeting,
  putQueuedPart,
  type QueuedAudioPart,
  type QueuedUploadStatus,
} from "@/lib/audio/upload-queue-db";

export type UploadQueueItem = {
  id: string;
  partNumber: number;
  status: QueuedUploadStatus;
  attempts: number;
  lastError: string | null;
  sizeBytes: number;
  audioFileId: string | null;
};

type Options = {
  meetingId: string;
  enabled: boolean;
};

const MAX_ATTEMPTS = 5;

async function requestUploadUrl(
  meetingId: string,
  part: QueuedAudioPart,
): Promise<{
  audioFileId: string;
  uploadUrl: string;
  requiredHeaders: Record<string, string>;
  code?: string;
}> {
  const response = await fetch(`/api/meetings/${meetingId}/audio/upload-url`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      partNumber: part.partNumber,
      clientPartId: part.id,
      mimeType: part.mimeType,
      sizeBytes: part.sizeBytes,
      checksum: part.checksum ?? undefined,
    }),
  });
  const data = (await response.json()) as {
    error?: string;
    code?: string;
    uploadUrl?: string;
    requiredHeaders?: Record<string, string>;
    audioFile?: { id: string };
  };
  if (!response.ok || !data.uploadUrl || !data.audioFile?.id) {
    const error = new Error(data.error ?? "Falha ao obter URL pré-assinada.") as Error & {
      code?: string;
    };
    error.code = data.code;
    throw error;
  }
  return {
    audioFileId: data.audioFile.id,
    uploadUrl: data.uploadUrl,
    requiredHeaders: data.requiredHeaders ?? { "Content-Type": part.mimeType },
    code: data.code,
  };
}

async function confirmUpload(
  meetingId: string,
  audioFileId: string,
  sizeBytes: number,
  checksum: string | null,
) {
  const response = await fetch(`/api/meetings/${meetingId}/audio/confirm`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      audioFileId,
      sizeBytes,
      checksum: checksum ?? undefined,
    }),
  });
  const data = (await response.json()) as { error?: string; code?: string };
  if (!response.ok) {
    const error = new Error(data.error ?? "Falha ao confirmar upload.") as Error & { code?: string };
    error.code = data.code;
    throw error;
  }
}

export function useAudioUploadQueue(options: Options) {
  const [items, setItems] = useState<UploadQueueItem[]>([]);
  const [spacesAvailable, setSpacesAvailable] = useState<boolean | null>(null);
  const [queueWarning, setQueueWarning] = useState<string | null>(null);
  const [busyIds, setBusyIds] = useState<Set<string>>(new Set());
  const seenLocalIds = useRef<Set<string>>(new Set());
  const processingRef = useRef(false);

  const refreshFromDb = useCallback(async () => {
    if (!isIndexedDbAvailable() || options.meetingId === "demo") {
      return;
    }
    try {
      const rows = await listQueuedPartsForMeeting(options.meetingId);
      setItems(
        rows.map((row) => ({
          id: row.id,
          partNumber: row.partNumber,
          status: row.status,
          attempts: row.attempts,
          lastError: row.lastError,
          sizeBytes: row.sizeBytes,
          audioFileId: row.audioFileId,
        })),
      );
    } catch {
      setQueueWarning(
        "IndexedDB indisponível ou com quota limitada. Uploads podem não sobreviver ao fechar a aba.",
      );
    }
  }, [options.meetingId]);

  const processQueue = useCallback(async () => {
    if (!options.enabled || options.meetingId === "demo" || processingRef.current) {
      return;
    }
    if (!isIndexedDbAvailable()) {
      return;
    }

    processingRef.current = true;
    try {
      const rows = await listQueuedPartsForMeeting(options.meetingId);
      const pending = rows.filter(
        (row) =>
          (row.status === "pending" || row.status === "failed") && row.attempts < MAX_ATTEMPTS,
      );

      for (const row of pending) {
        setBusyIds((current) => new Set(current).add(row.id));
        const next: QueuedAudioPart = {
          ...row,
          status: "uploading",
          attempts: row.attempts + 1,
          updatedAt: Date.now(),
          lastError: null,
        };
        await putQueuedPart(next);
        await refreshFromDb();

        try {
          const signed = await requestUploadUrl(options.meetingId, next);
          setSpacesAvailable(true);

          const putResponse = await fetch(signed.uploadUrl, {
            method: "PUT",
            headers: signed.requiredHeaders,
            body: next.blob,
          });
          if (!putResponse.ok) {
            throw new Error(`Upload HTTP ${putResponse.status}`);
          }

          await confirmUpload(options.meetingId, signed.audioFileId, next.sizeBytes, next.checksum);

          const confirmed: QueuedAudioPart = {
            ...next,
            status: "confirmed",
            audioFileId: signed.audioFileId,
            updatedAt: Date.now(),
            lastError: null,
          };
          await putQueuedPart(confirmed);
          // remove blob local após confirmação para liberar quota
          await deleteQueuedPart(confirmed.id);
        } catch (cause) {
          const code =
            cause && typeof cause === "object" && "code" in cause
              ? String((cause as { code?: string }).code)
              : "";
          if (code === "SPACES_NOT_CONFIGURED") {
            setSpacesAvailable(false);
            const paused: QueuedAudioPart = {
              ...next,
              status: "pending",
              attempts: Math.max(0, next.attempts - 1),
              lastError: "Spaces não configurado no servidor.",
              updatedAt: Date.now(),
            };
            await putQueuedPart(paused);
            setQueueWarning(
              "Upload na nuvem indisponível (Spaces). As partes ficam só neste aparelho até configurar S3_*.",
            );
            break;
          }

          const failed: QueuedAudioPart = {
            ...next,
            status: "failed",
            lastError: cause instanceof Error ? cause.message : "Falha no upload",
            updatedAt: Date.now(),
          };
          await putQueuedPart(failed);
        } finally {
          setBusyIds((current) => {
            const copy = new Set(current);
            copy.delete(row.id);
            return copy;
          });
          await refreshFromDb();
        }
      }
    } finally {
      processingRef.current = false;
      await refreshFromDb();
    }
  }, [options.enabled, options.meetingId, refreshFromDb]);

  const enqueueLocalPart = useCallback(
    async (part: LocalAudioPart) => {
      if (!options.enabled || options.meetingId === "demo") {
        return;
      }
      if (seenLocalIds.current.has(part.id)) {
        return;
      }
      seenLocalIds.current.add(part.id);

      if (!isIndexedDbAvailable()) {
        setQueueWarning(
          "Sem IndexedDB: o upload tenta em memória nesta sessão, mas não retoma após fechar a aba.",
        );
      }

      let checksum: string | null = null;
      try {
        checksum = await sha256Hex(part.blob);
      } catch {
        checksum = null;
      }

      const queued: QueuedAudioPart = {
        id: part.id,
        meetingId: options.meetingId,
        partNumber: part.index,
        mimeType: part.mimeType,
        sizeBytes: part.sizeBytes,
        checksum,
        blob: part.blob,
        status: "pending",
        attempts: 0,
        audioFileId: null,
        lastError: null,
        createdAt: part.createdAt,
        updatedAt: Date.now(),
      };

      try {
        await putQueuedPart(queued);
      } catch {
        setQueueWarning(
          "Não foi possível persistir a parte no IndexedDB (quota ou bloqueio). Tentaremos só nesta sessão.",
        );
      }

      setItems((current) => {
        if (current.some((item) => item.id === part.id)) {
          return current;
        }
        return [
          ...current,
          {
            id: queued.id,
            partNumber: queued.partNumber,
            status: queued.status,
            attempts: queued.attempts,
            lastError: queued.lastError,
            sizeBytes: queued.sizeBytes,
            audioFileId: null,
          },
        ];
      });

      void processQueue();
    },
    [options.enabled, options.meetingId, processQueue],
  );

  const retryFailed = useCallback(async () => {
    if (!isIndexedDbAvailable()) {
      return;
    }
    const rows = await listQueuedPartsForMeeting(options.meetingId);
    for (const row of rows) {
      if (row.status === "failed") {
        await putQueuedPart({
          ...row,
          status: "pending",
          lastError: null,
          updatedAt: Date.now(),
        });
      }
    }
    await refreshFromDb();
    void processQueue();
  }, [options.meetingId, processQueue, refreshFromDb]);

  const resumePending = useCallback(() => {
    void refreshFromDb().then(() => {
      void processQueue();
    });
  }, [processQueue, refreshFromDb]);

  useEffect(() => {
    function onOnline() {
      void processQueue();
    }
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, [processQueue]);

  const confirmed = items.filter((item) => item.status === "confirmed").length;
  const pending = items.filter(
    (item) => item.status === "pending" || item.status === "uploading",
  ).length;
  const failed = items.filter((item) => item.status === "failed").length;

  return {
    items,
    busyIds,
    spacesAvailable,
    queueWarning,
    confirmed,
    pending,
    failed,
    enqueueLocalPart,
    retryFailed,
    processQueue,
    refreshFromDb,
    resumePending,
  };
}

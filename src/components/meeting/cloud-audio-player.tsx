"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";

type CloudAudioFile = {
  id: string;
  partNumber: number;
  mimeType: string;
  sizeBytes: number;
  uploadStatus: string;
};

export function CloudAudioPlayer({
  meetingId,
  files,
  audioSyncStatus,
}: {
  meetingId: string;
  files: CloudAudioFile[];
  audioSyncStatus: string;
}) {
  const [activeUrl, setActiveUrl] = useState<string | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loadingId, setLoadingId] = useState<string | null>(null);

  const confirmed = files.filter((file) => file.uploadStatus === "CONFIRMED");

  async function play(fileId: string) {
    setLoadingId(fileId);
    setError(null);
    try {
      const response = await fetch(`/api/meetings/${meetingId}/audio/${fileId}/url`);
      const data = (await response.json()) as {
        playbackUrl?: string;
        error?: string;
      };
      if (!response.ok || !data.playbackUrl) {
        throw new Error(data.error ?? "Não foi possível obter URL assinada.");
      }
      setActiveId(fileId);
      setActiveUrl(data.playbackUrl);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Falha na reprodução.");
      setActiveUrl(null);
      setActiveId(null);
    } finally {
      setLoadingId(null);
    }
  }

  if (files.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-border px-4 py-6">
        <p className="text-sm leading-6 text-muted-foreground">
          Ainda não há partes confirmadas no Spaces para esta reunião.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4 rounded-2xl border border-border p-4">
      <p className="text-sm text-muted-foreground">
        Sincronização: {audioSyncStatusLabel(audioSyncStatus)}. Reprodução usa URL assinada de curta
        validade; o bucket permanece privado.
      </p>
      <ul className="space-y-2">
        {files.map((file) => (
          <li
            key={file.id}
            className="flex flex-wrap items-center gap-3 rounded-xl border border-border px-3 py-2 text-sm"
          >
            <div className="min-w-0 flex-1">
              <p className="font-medium">Parte {file.partNumber + 1}</p>
              <p className="text-muted-foreground">
                {file.uploadStatus} · {(file.sizeBytes / 1024).toFixed(1)} KB · {file.mimeType}
              </p>
            </div>
            {file.uploadStatus === "CONFIRMED" ? (
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={loadingId === file.id}
                onClick={() => void play(file.id)}
              >
                {loadingId === file.id ? "Assinando…" : "Reproduzir"}
              </Button>
            ) : (
              <span className="text-xs text-muted-foreground">Aguardando confirmação</span>
            )}
          </li>
        ))}
      </ul>

      {confirmed.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nenhuma parte confirmada ainda.</p>
      ) : null}

      {error ? (
        <p role="alert" className="rounded-2xl bg-destructive/10 px-4 py-3 text-sm">
          {error}
        </p>
      ) : null}

      {activeUrl ? (
        <audio
          key={activeId ?? activeUrl}
          controls
          autoPlay
          src={activeUrl}
          className="w-full"
          preload="metadata"
        />
      ) : null}
    </div>
  );
}

function audioSyncStatusLabel(status: string): string {
  switch (status) {
    case "COMPLETE":
      return "completa";
    case "INCOMPLETE":
      return "incompleta (há pendências/falhas)";
    case "SYNCING":
      return "em andamento";
    default:
      return "ociosa";
  }
}

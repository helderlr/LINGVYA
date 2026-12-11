"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { extensionForMimeType } from "@/lib/audio/mime";
import type { LocalAudioPart } from "@/lib/audio/parts";

export function LocalPartsPlayer({
  parts,
  mimeType,
  onClear,
}: {
  parts: LocalAudioPart[];
  mimeType: string | null;
  onClear: () => void;
}) {
  const [playingId, setPlayingId] = useState<string | null>(null);

  if (parts.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        Nenhuma parte local ainda. Ao gravar, os trechos ficam neste aparelho e entram na fila de
        upload para o Spaces.
      </p>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          {parts.length} parte{parts.length === 1 ? "" : "s"} local
          {mimeType ? ` · ${mimeType}` : ""}
        </p>
        <Button type="button" variant="outline" size="sm" onClick={onClear}>
          Limpar partes
        </Button>
      </div>
      <ul className="space-y-2">
        {parts.map((part) => (
          <li
            key={part.id}
            className="flex flex-wrap items-center gap-3 rounded-2xl border border-border bg-card px-3 py-2"
          >
            <div className="min-w-0 flex-1 text-sm">
              <p className="font-medium">Parte {part.index + 1}</p>
              <p className="text-muted-foreground">
                {(part.sizeBytes / 1024).toFixed(1)} KB · .{extensionForMimeType(part.mimeType)}
              </p>
            </div>
            <audio
              controls
              preload="metadata"
              src={part.objectUrl}
              className="h-10 w-full max-w-xs"
              onPlay={() => setPlayingId(part.id)}
              onPause={() => setPlayingId((current) => (current === part.id ? null : current))}
              onEnded={() => setPlayingId((current) => (current === part.id ? null : current))}
            />
            {playingId === part.id ? (
              <span className="text-xs text-primary">Reproduzindo</span>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  );
}

"use client";

import { Button } from "@/components/ui/button";

type Session = { id: string; status: "REQUESTED" | "ACTIVE" | "BLOCKED" | "ENDED" };

export function AudioListenBanner({
  session,
  busy,
  uploading,
  uploadCount,
  lastUploadError,
  onAccept,
  onBlock,
}: {
  session: Session | null;
  busy: boolean;
  uploading?: boolean;
  uploadCount?: number;
  lastUploadError?: string | null;
  onAccept: () => void;
  onBlock: () => void;
}) {
  if (!session || (session.status !== "REQUESTED" && session.status !== "ACTIVE")) {
    return null;
  }

  const requested = session.status === "REQUESTED";
  const active = session.status === "ACTIVE";

  return (
    <div
      role="status"
      className="rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-50"
    >
      <p className="font-medium">
        {requested
          ? "O administrador pediu para acompanhar o áudio desta reunião."
          : "O administrador está a acompanhar o áudio desta reunião."}
      </p>
      <p className="mt-1 text-xs opacity-90">
        Só envia áudio depois de autorizar. Pode bloquear a qualquer momento.
      </p>
      {active ? (
        <p className="mt-1 text-xs opacity-90">
          {lastUploadError
            ? `Envio com erro: ${lastUploadError}`
            : uploading || (uploadCount ?? 0) > 0
              ? `A enviar áudio… ${uploadCount ?? 0} pedaço(s) enviados.`
              : "À espera do microfone / gravação para enviar áudio."}
        </p>
      ) : null}
      <div className="mt-3 flex flex-wrap gap-2">
        {requested ? (
          <Button type="button" size="sm" disabled={busy} onClick={onAccept}>
            Autorizar áudio
          </Button>
        ) : null}
        <Button type="button" size="sm" variant="destructive" disabled={busy} onClick={onBlock}>
          Bloquear áudio
        </Button>
      </div>
    </div>
  );
}

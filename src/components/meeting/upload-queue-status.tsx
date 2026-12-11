"use client";

import { Button } from "@/components/ui/button";
import type { UploadQueueItem } from "@/hooks/use-audio-upload-queue";

const STATUS_LABEL: Record<UploadQueueItem["status"], string> = {
  pending: "Pendente",
  uploading: "Enviando",
  failed: "Falhou",
  confirmed: "Confirmado no Spaces",
};

export function UploadQueueStatus({
  items,
  confirmed,
  pending,
  failed,
  spacesAvailable,
  warning,
  onRetry,
}: {
  items: UploadQueueItem[];
  confirmed: number;
  pending: number;
  failed: number;
  spacesAvailable: boolean | null;
  warning: string | null;
  onRetry: () => void;
}) {
  return (
    <section className="space-y-3 rounded-2xl border border-border p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold">Upload Spaces</h2>
          <p className="mt-1 text-xs leading-5 text-muted-foreground">
            Partes vão direto do navegador para o bucket privado com URL pré-assinada. Só marcamos
            “salvo na nuvem” depois da confirmação no servidor. Fechar a aba, suspender o iOS ou
            estourar a quota do IndexedDB pode impedir a retomada local.
          </p>
        </div>
        {failed > 0 ? (
          <Button type="button" size="sm" variant="outline" onClick={onRetry}>
            Retentar falhas
          </Button>
        ) : null}
      </div>

      <dl className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
        <div>
          <dt className="text-muted-foreground">Confirmadas</dt>
          <dd>{confirmed}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Pendentes</dt>
          <dd>{pending}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Falhas</dt>
          <dd>{failed}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Spaces</dt>
          <dd>
            {spacesAvailable === null
              ? "Aguardando"
              : spacesAvailable
                ? "Configurado"
                : "Indisponível"}
          </dd>
        </div>
      </dl>

      {warning ? (
        <p role="status" className="rounded-2xl bg-warning/20 px-4 py-3 text-sm leading-6">
          {warning}
        </p>
      ) : null}

      {items.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nenhuma parte na fila ainda.</p>
      ) : (
        <ul className="space-y-2">
          {items.map((item) => (
            <li
              key={item.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border px-3 py-2 text-sm"
            >
              <span>
                Parte {item.partNumber + 1} · {(item.sizeBytes / 1024).toFixed(1)} KB
              </span>
              <span className="text-muted-foreground">
                {STATUS_LABEL[item.status]}
                {item.attempts > 0 ? ` · tentativas ${item.attempts}` : ""}
              </span>
              {item.lastError ? (
                <span className="basis-full text-xs text-destructive">{item.lastError}</span>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

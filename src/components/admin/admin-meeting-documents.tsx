"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import type { MinutesPayload, SummaryPayload } from "@/lib/validation/post-meeting";

type SummaryView = {
  version: number;
  text: string;
  payload: SummaryPayload;
  model: string | null;
};

type MinutesView = {
  version: number;
  status: string;
  renderedText: string;
  payload: MinutesPayload;
};

function downloadBlob(filename: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.rel = "noopener";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function AdminMeetingDocuments({
  meetingId,
  initialSummary,
  initialMinutes,
}: {
  meetingId: string;
  initialSummary: SummaryView | null;
  initialMinutes: MinutesView | null;
}) {
  const [summary, setSummary] = useState(initialSummary);
  const [minutes, setMinutes] = useState(initialMinutes);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function generate(kind: "summary" | "minutes") {
    setBusy(kind);
    setError(null);
    setMessage(null);
    try {
      const response = await fetch(`/api/admin/meetings/${meetingId}/${kind}`, { method: "POST" });
      const data = (await response.json()) as {
        error?: string;
        summary?: SummaryView;
        minutes?: MinutesView;
      };
      if (!response.ok) {
        throw new Error(data.error ?? "Não foi possível gerar o documento.");
      }
      if (kind === "summary" && data.summary) {
        setSummary(data.summary);
        setMessage("Resumo gerado.");
      }
      if (kind === "minutes" && data.minutes) {
        setMinutes(data.minutes);
        setMessage("Ata gerada.");
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Falha ao gerar.");
    } finally {
      setBusy(null);
    }
  }

  async function exportText(kind: "transcript" | "summary" | "minutes" | "json") {
    setBusy(`export-${kind}`);
    setError(null);
    setMessage(null);
    try {
      const response = await fetch(`/api/admin/meetings/${meetingId}/export`);
      const data = (await response.json()) as {
        error?: string;
        transcriptText?: string;
        summary?: SummaryView | null;
        minutes?: MinutesView | null;
        json?: unknown;
      };
      if (!response.ok) {
        throw new Error(data.error ?? "Falha na exportação.");
      }
      if (kind === "transcript") {
        if (!(data.transcriptText ?? "").trim()) {
          throw new Error("Esta reunião ainda não tem transcrição salva para exportar.");
        }
        downloadBlob("transcricao.txt", new Blob([data.transcriptText ?? ""], { type: "text/plain;charset=utf-8" }));
      } else if (kind === "summary") {
        downloadBlob("resumo.txt", new Blob([data.summary?.text ?? "Sem resumo gerado.\n"], { type: "text/plain;charset=utf-8" }));
      } else if (kind === "minutes") {
        downloadBlob("ata.txt", new Blob([data.minutes?.renderedText ?? "Sem ata gerada.\n"], { type: "text/plain;charset=utf-8" }));
      } else {
        downloadBlob("reuniao.json", new Blob([JSON.stringify(data.json, null, 2)], { type: "application/json" }));
      }
      setMessage("Exportação pronta.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Falha na exportação.");
    } finally {
      setBusy(null);
    }
  }

  async function exportDocument(format: "pdf" | "docx", artifact: "transcript" | "summary" | "minutes") {
    setBusy(`doc-${format}-${artifact}`);
    setError(null);
    setMessage(null);
    try {
      const response = await fetch(`/api/admin/meetings/${meetingId}/export/${format}?artifact=${artifact}`);
      if (!response.ok) {
        const data = (await response.json()) as { error?: string };
        throw new Error(data.error ?? "Falha na exportação.");
      }
      const blob = await response.blob();
      const disposition = response.headers.get("Content-Disposition") ?? "";
      const match = /filename="([^"]+)"/.exec(disposition);
      downloadBlob(match?.[1] ?? `${artifact}.${format}`, blob);
      setMessage(`Exportação ${format.toUpperCase()} pronta.`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Falha na exportação.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-6">
      {message ? <p className="rounded-2xl bg-muted px-4 py-3 text-sm">{message}</p> : null}
      {error ? (
        <p role="alert" className="rounded-2xl bg-destructive/10 px-4 py-3 text-sm">
          {error}
        </p>
      ) : null}

      <section className="space-y-3 rounded-2xl border border-border p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">Resumo</h2>
            <p className="text-xs text-muted-foreground">Gerado a partir dos trechos salvos desta reunião.</p>
          </div>
          <Button type="button" disabled={busy === "summary"} onClick={() => void generate("summary")}>
            {busy === "summary" ? "Gerando…" : summary ? "Regenerar resumo" : "Gerar resumo"}
          </Button>
        </div>
        {summary ? (
          <div className="space-y-2 text-sm leading-6">
            <p className="text-xs text-muted-foreground">Versão {summary.version}</p>
            <p className="whitespace-pre-wrap">{summary.payload.executiveSummary}</p>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">Nenhum resumo ainda.</p>
        )}
      </section>

      <section className="space-y-3 rounded-2xl border border-border p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">Ata</h2>
            <p className="text-xs text-muted-foreground">Revise antes de uso oficial.</p>
          </div>
          <Button type="button" disabled={busy === "minutes"} onClick={() => void generate("minutes")}>
            {busy === "minutes" ? "Gerando…" : minutes ? "Regenerar ata" : "Gerar ata"}
          </Button>
        </div>
        {minutes ? (
          <div className="space-y-2">
            <p className="text-xs text-muted-foreground">
              Versão {minutes.version} · {minutes.status}
            </p>
            <p className="whitespace-pre-wrap text-sm leading-6">{minutes.renderedText}</p>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">Nenhuma ata ainda.</p>
        )}
      </section>

      <section className="space-y-3 rounded-2xl border border-border p-4">
        <h2 className="text-lg font-semibold">Exportação</h2>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" disabled={Boolean(busy)} onClick={() => void exportText("transcript")}>
            Transcrição (.txt)
          </Button>
          <Button type="button" variant="outline" disabled={Boolean(busy)} onClick={() => void exportText("summary")}>
            Resumo (.txt)
          </Button>
          <Button type="button" variant="outline" disabled={Boolean(busy)} onClick={() => void exportText("minutes")}>
            Ata (.txt)
          </Button>
          <Button type="button" variant="outline" disabled={Boolean(busy)} onClick={() => void exportText("json")}>
            JSON
          </Button>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" disabled={Boolean(busy)} onClick={() => void exportDocument("pdf", "transcript")}>
            Transcrição PDF
          </Button>
          <Button type="button" variant="outline" disabled={Boolean(busy)} onClick={() => void exportDocument("docx", "transcript")}>
            Transcrição DOCX
          </Button>
          <Button type="button" variant="outline" disabled={Boolean(busy)} onClick={() => void exportDocument("pdf", "summary")}>
            Resumo PDF
          </Button>
          <Button type="button" variant="outline" disabled={Boolean(busy)} onClick={() => void exportDocument("docx", "summary")}>
            Resumo DOCX
          </Button>
          <Button type="button" variant="outline" disabled={Boolean(busy)} onClick={() => void exportDocument("pdf", "minutes")}>
            Ata PDF
          </Button>
          <Button type="button" variant="outline" disabled={Boolean(busy)} onClick={() => void exportDocument("docx", "minutes")}>
            Ata DOCX
          </Button>
        </div>
      </section>
    </div>
  );
}

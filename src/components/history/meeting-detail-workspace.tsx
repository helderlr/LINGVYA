"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";

import { CloudAudioPlayer } from "@/components/meeting/cloud-audio-player";
import { TranscriptSegmentCard } from "@/components/meeting/transcript-segment";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { formatDuration, formatMeetingDate, languagePairLabel, modeLabel } from "@/lib/format";
import { meetingStatusLabel } from "@/lib/labels";
import type { MinutesPayload, SummaryPayload } from "@/lib/validation/post-meeting";
import type { MeetingListStatus, TranscriptSegment, TranslationMode } from "@/types/meeting";

type AudioFileView = {
  id: string;
  partNumber: number;
  mimeType: string;
  sizeBytes: number;
  uploadStatus: string;
};

type SummaryView = {
  id: string;
  version: number;
  text: string;
  payload: SummaryPayload;
  model: string | null;
  createdAt: string;
};

type MinutesView = {
  id: string;
  version: number;
  status: string;
  renderedText: string;
  payload: MinutesPayload;
  model: string | null;
  provider: string | null;
  createdAt: string;
};

async function readErrorMessage(response: Response, fallback: string) {
  const data = (await response.json().catch(() => null)) as { error?: string } | null;
  return data?.error ?? fallback;
}

async function saveDownload(filename: string, blob: Blob) {
  const file = new File([blob], filename, { type: blob.type || "application/octet-stream" });
  const shareData = { files: [file], title: filename };
  if (typeof navigator.canShare === "function" && navigator.canShare(shareData)) {
    try {
      await navigator.share(shareData);
      return;
    } catch (cause) {
      if (cause instanceof DOMException && cause.name === "AbortError") {
        return;
      }
    }
  }

  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.rel = "noopener";
  anchor.target = "_blank";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export function MeetingDetailWorkspace({
  meetingId,
  initialTitle,
  status,
  mode,
  languageA,
  languageB,
  startedAt,
  durationSeconds,
  recordingEnabled,
  audioSyncStatus,
  audioFiles,
  segments,
  initialSummary,
  initialMinutes,
}: {
  meetingId: string;
  initialTitle: string;
  status: MeetingListStatus;
  mode: TranslationMode;
  languageA: string;
  languageB: string;
  startedAt: string;
  durationSeconds: number;
  recordingEnabled: boolean;
  audioSyncStatus: string;
  audioFiles: AudioFileView[];
  segments: TranscriptSegment[];
  initialSummary: SummaryView | null;
  initialMinutes: MinutesView | null;
}) {
  const router = useRouter();
  const [title, setTitle] = useState(initialTitle);
  const [editingTitle, setEditingTitle] = useState(false);
  const [summary, setSummary] = useState(initialSummary);
  const [minutes, setMinutes] = useState(initialMinutes);
  const [minutesDraft, setMinutesDraft] = useState(initialMinutes?.renderedText ?? "");
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [shareLinks, setShareLinks] = useState<
    Array<{
      id: string;
      artifactType: string;
      artifactVersion: number | null;
      expiresAt: string;
      revokedAt: string | null;
      active: boolean;
    }>
  >([]);
  const [createdShareUrl, setCreatedShareUrl] = useState<string | null>(null);
  const [shareArtifact, setShareArtifact] = useState<"MINUTES" | "SUMMARY" | "TRANSCRIPT">("MINUTES");
  const [shareHours, setShareHours] = useState(72);

  const roomHref = useMemo(() => {
    return `/reunioes/${meetingId}/ao-vivo?mode=${mode}&from=${languageA}&to=${languageB}&title=${encodeURIComponent(title)}`;
  }, [languageA, languageB, meetingId, mode, title]);

  async function saveTitle() {
    setBusy("title");
    setError(null);
    try {
      const response = await fetch(`/api/meetings/${meetingId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title }),
      });
      const data = (await response.json()) as { error?: string; meeting?: { title: string } };
      if (!response.ok) {
        throw new Error(data.error ?? "Falha ao salvar o título.");
      }
      setTitle(data.meeting?.title ?? title);
      setEditingTitle(false);
      setMessage("Título atualizado.");
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Falha ao salvar o título.");
    } finally {
      setBusy(null);
    }
  }

  async function generateSummary() {
    setBusy("summary");
    setError(null);
    setMessage(null);
    try {
      const response = await fetch(`/api/meetings/${meetingId}/summary`, { method: "POST" });
      const data = (await response.json()) as { error?: string; summary?: SummaryView };
      if (!response.ok || !data.summary) {
        throw new Error(data.error ?? "Falha ao gerar resumo.");
      }
      setSummary(data.summary);
      setMessage(`Resumo v${data.summary.version} gerado.`);
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Falha ao gerar resumo.");
    } finally {
      setBusy(null);
    }
  }

  async function generateMinutes() {
    setBusy("minutes");
    setError(null);
    setMessage(null);
    try {
      const response = await fetch(`/api/meetings/${meetingId}/minutes`, { method: "POST" });
      const data = (await response.json()) as { error?: string; minutes?: MinutesView };
      if (!response.ok || !data.minutes) {
        throw new Error(data.error ?? "Falha ao gerar ata.");
      }
      setMinutes(data.minutes);
      setMinutesDraft(data.minutes.renderedText);
      setMessage(`Ata v${data.minutes.version} gerada (rascunho).`);
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Falha ao gerar ata.");
    } finally {
      setBusy(null);
    }
  }

  async function saveMinutesEdit(status: "DRAFT" | "REVIEWED") {
    if (!minutes) {
      setError("Gere uma ata antes de salvar edições.");
      return;
    }
    setBusy("save-minutes");
    setError(null);
    try {
      const response = await fetch(`/api/meetings/${meetingId}/minutes`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status,
          renderedText: minutesDraft,
          content: {
            ...minutes.payload,
            // Mantém estrutura validada; o texto renderizado é a edição humana principal nesta etapa.
          },
        }),
      });
      const data = (await response.json()) as { error?: string; minutes?: MinutesView };
      if (!response.ok || !data.minutes) {
        throw new Error(data.error ?? "Falha ao salvar ata.");
      }
      setMinutes({ ...data.minutes, renderedText: minutesDraft });
      setMessage(`Ata v${data.minutes.version} salva (${status === "REVIEWED" ? "revisada" : "rascunho"}).`);
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Falha ao salvar ata.");
    } finally {
      setBusy(null);
    }
  }

  async function exportBundle(kind: "json" | "transcript" | "summary" | "minutes" | "copy-summary") {
    setBusy(`export-${kind}`);
    setError(null);
    try {
      const response = await fetch(`/api/meetings/${meetingId}/export`, {
        credentials: "include",
        cache: "no-store",
      });
      const data = (await response.json().catch(() => null)) as {
        error?: string;
        transcriptText?: string;
        summary?: SummaryView | null;
        minutes?: MinutesView | null;
        json?: unknown;
      } | null;
      if (!response.ok || !data) {
        throw new Error(data?.error ?? "Falha na exportação.");
      }
      if (kind === "transcript" && !(data.transcriptText ?? "").trim()) {
        throw new Error("Esta reunião ainda não tem transcrição salva para exportar.");
      }
      const base = title.replace(/[^\w\-]+/g, "_").slice(0, 40) || "reuniao";
      if (kind === "json") {
        await saveDownload(
          `${base}.json`,
          new Blob([JSON.stringify(data.json, null, 2)], { type: "application/json" }),
        );
      } else if (kind === "transcript") {
        await saveDownload(
          `${base}-transcricao.txt`,
          new Blob([data.transcriptText ?? ""], { type: "text/plain;charset=utf-8" }),
        );
      } else if (kind === "summary") {
        await saveDownload(
          `${base}-resumo.txt`,
          new Blob([data.summary?.text ?? "Sem resumo gerado.\n"], { type: "text/plain;charset=utf-8" }),
        );
      } else if (kind === "minutes") {
        await saveDownload(
          `${base}-ata.txt`,
          new Blob([data.minutes?.renderedText ?? "Sem ata gerada.\n"], { type: "text/plain;charset=utf-8" }),
        );
      } else if (kind === "copy-summary") {
        await navigator.clipboard.writeText(data.summary?.text ?? "");
        setMessage("Resumo copiado.");
      }
      if (kind !== "copy-summary") {
        setMessage("Exportação pronta.");
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Falha na exportação.");
    } finally {
      setBusy(null);
    }
  }

  async function downloadDocument(
    format: "pdf" | "docx",
    artifact: "transcript" | "summary" | "minutes",
  ) {
    setBusy(`doc-${format}-${artifact}`);
    setError(null);
    try {
      const exportUrl = `/api/meetings/${meetingId}/export/${format}?artifact=${artifact}`;
      const response = await fetch(exportUrl, {
        credentials: "include",
        cache: "no-store",
      });
      if (!response.ok) {
        throw new Error(await readErrorMessage(response, "Falha na exportação."));
      }
      const disposition = response.headers.get("Content-Disposition") ?? "";
      const match = /filename="([^"]+)"/.exec(disposition);
      const filename = match?.[1] ?? `${artifact}.${format}`;
      if (window.matchMedia?.("(pointer: coarse)").matches) {
        const anchor = document.createElement("a");
        anchor.href = exportUrl;
        anchor.download = filename;
        anchor.rel = "noopener";
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
        setMessage(`Exportação ${format.toUpperCase()} pronta.`);
        return;
      }
      const blob = await response.blob();
      await saveDownload(filename, blob);
      setMessage(`Exportação ${format.toUpperCase()} pronta.`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Falha na exportação.");
    } finally {
      setBusy(null);
    }
  }

  async function refreshShareLinks() {
    const response = await fetch(`/api/meetings/${meetingId}/share-links`);
    const data = (await response.json()) as {
      links?: typeof shareLinks;
      error?: string;
    };
    if (response.ok && data.links) {
      setShareLinks(data.links);
    }
  }

  async function createShare() {
    setBusy("share-create");
    setError(null);
    setCreatedShareUrl(null);
    try {
      const response = await fetch(`/api/meetings/${meetingId}/share-links`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          artifactType: shareArtifact,
          expiresInHours: shareHours,
        }),
      });
      const data = (await response.json()) as {
        error?: string;
        path?: string;
        token?: string;
      };
      if (!response.ok || !data.path) {
        throw new Error(data.error ?? "Falha ao criar link.");
      }
      const absolute = `${window.location.origin}${data.path}`;
      setCreatedShareUrl(absolute);
      setMessage(
        "Link criado. Qualquer pessoa com o URL poderá ver o artefato até expirar ou revogar.",
      );
      await refreshShareLinks();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Falha ao criar link.");
    } finally {
      setBusy(null);
    }
  }

  async function revokeShare(shareLinkId: string) {
    setBusy(`share-revoke-${shareLinkId}`);
    setError(null);
    try {
      const response = await fetch(`/api/meetings/${meetingId}/share-links/${shareLinkId}`, {
        method: "DELETE",
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) {
        throw new Error(data.error ?? "Falha ao revogar.");
      }
      setMessage("Link revogado.");
      await refreshShareLinks();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Falha ao revogar.");
    } finally {
      setBusy(null);
    }
  }

  async function deleteMeeting() {
    if (!window.confirm("Excluir esta reunião e os arquivos associados? Esta ação não pode ser desfeita.")) {
      return;
    }
    setBusy("delete");
    try {
      const response = await fetch(`/api/meetings/${meetingId}`, { method: "DELETE" });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) {
        throw new Error(data.error ?? "Falha ao excluir.");
      }
      router.push("/historico");
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Falha ao excluir.");
      setBusy(null);
    }
  }

  return (
    <div className="space-y-8 pb-28 md:pb-0">
      <header className="space-y-3">
        <p className="text-sm text-muted-foreground">{formatMeetingDate(startedAt)}</p>
        {editingTitle ? (
          <div className="flex flex-wrap gap-2">
            <Input
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              className="max-w-xl font-serif text-2xl"
              aria-label="Título da reunião"
            />
            <Button type="button" disabled={busy === "title"} onClick={() => void saveTitle()}>
              Salvar
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setTitle(initialTitle);
                setEditingTitle(false);
              }}
            >
              Cancelar
            </Button>
          </div>
        ) : (
          <div className="flex flex-wrap items-start gap-3">
            <h1 className="font-serif text-4xl tracking-tight">{title}</h1>
            <Button type="button" size="sm" variant="outline" onClick={() => setEditingTitle(true)}>
              Editar título
            </Button>
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          <Badge variant="secondary">{meetingStatusLabel(status)}</Badge>
          <Badge variant="outline">{modeLabel(mode)}</Badge>
          <Badge variant="outline">
            {languagePairLabel({
              mode,
              languageA,
              languageB,
              sourceLanguage: languageA,
              targetLanguage: languageB,
            })}
          </Badge>
          <Badge variant="outline">Áudio: {audioSyncStatus}</Badge>
        </div>
        <p className="text-sm text-muted-foreground">
          Duração: {formatDuration(durationSeconds)}. Gravação{" "}
          {recordingEnabled ? "marcada como desejada" : "desmarcada"}.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline">
            <Link href={roomHref}>Abrir sala</Link>
          </Button>
          <Button type="button" variant="destructive" disabled={busy === "delete"} onClick={() => void deleteMeeting()}>
            Excluir reunião
          </Button>
        </div>
      </header>

      {message ? (
        <p role="status" className="rounded-2xl bg-muted px-4 py-3 text-sm">
          {message}
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="rounded-2xl bg-destructive/10 px-4 py-3 text-sm">
          {error}
        </p>
      ) : null}

      <section className="space-y-3" aria-labelledby="audio-heading">
        <h2 id="audio-heading" className="text-lg font-semibold">
          Áudio
        </h2>
        <CloudAudioPlayer
          meetingId={meetingId}
          audioSyncStatus={audioSyncStatus}
          files={audioFiles}
        />
      </section>

      <section className="space-y-3" aria-labelledby="transcript-heading">
        <h2 id="transcript-heading" className="text-lg font-semibold">
          Transcrição
        </h2>
        {segments.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nenhum segmento final salvo nesta reunião.</p>
        ) : (
          <div className="space-y-3">
            {segments.map((segment) => (
              <TranscriptSegmentCard
                key={segment.id}
                segment={segment}
                view="both"
                speakerName={segment.speakerLabel}
              />
            ))}
          </div>
        )}
      </section>

      <section className="space-y-3 rounded-2xl border border-border p-4" aria-labelledby="summary-heading">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 id="summary-heading" className="text-lg font-semibold">
              Resumo
            </h2>
            <p className="text-xs text-muted-foreground">
              Gerado só a partir de segmentos finais. A IA não deve inventar decisões ou responsáveis.
            </p>
          </div>
          <Button type="button" disabled={busy === "summary"} onClick={() => void generateSummary()}>
            {busy === "summary" ? "Gerando…" : summary ? "Regenerar resumo" : "Gerar resumo"}
          </Button>
        </div>
        {summary ? (
          <div className="space-y-3 text-sm leading-6">
            <p className="text-xs text-muted-foreground">
              Versão {summary.version}
              {summary.model ? ` · ${summary.model}` : ""}
            </p>
            <p className="whitespace-pre-wrap">{summary.payload.executiveSummary}</p>
            <SummaryList title="Assuntos" items={summary.payload.topics} />
            <SummaryList title="Decisões" items={summary.payload.decisions} />
            <SummaryList title="Pendências / ações" items={summary.payload.actionItems} />
            <SummaryList title="Dúvidas" items={summary.payload.openQuestions} />
            <SummaryList title="Riscos" items={summary.payload.risks} />
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">Nenhum resumo ainda.</p>
        )}
      </section>

      <section className="space-y-3 rounded-2xl border border-border p-4" aria-labelledby="minutes-heading">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 id="minutes-heading" className="text-lg font-semibold">
              Ata
            </h2>
            <p className="text-xs text-muted-foreground">
              Assistida por IA e versionada. Revise antes de uso oficial. PDF/DOCX entram depois.
            </p>
          </div>
          <Button type="button" disabled={busy === "minutes"} onClick={() => void generateMinutes()}>
            {busy === "minutes" ? "Gerando…" : minutes ? "Regenerar ata" : "Gerar ata"}
          </Button>
        </div>
        {minutes ? (
          <div className="space-y-3">
            <p className="text-xs text-muted-foreground">
              Versão {minutes.version} · {minutes.status}
              {minutes.provider ? ` · ${minutes.provider}` : ""}
              {minutes.model ? ` · ${minutes.model}` : ""}
            </p>
            <p className="rounded-xl bg-muted px-3 py-2 text-xs leading-5">
              Documento gerado/assistido por IA. Precisa de revisão humana antes de uso oficial.
            </p>
            <Textarea
              value={minutesDraft}
              onChange={(event) => setMinutesDraft(event.target.value)}
              rows={18}
              className="font-mono text-sm"
              aria-label="Texto da ata editável"
            />
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={busy === "save-minutes"}
                onClick={() => void saveMinutesEdit("DRAFT")}
              >
                Salvar nova versão (rascunho)
              </Button>
              <Button
                type="button"
                disabled={busy === "save-minutes"}
                onClick={() => void saveMinutesEdit("REVIEWED")}
              >
                Salvar como revisada
              </Button>
            </div>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">Nenhuma ata ainda.</p>
        )}
      </section>

      <section className="space-y-3 rounded-2xl border border-border p-4" aria-labelledby="export-heading">
        <h2 id="export-heading" className="text-lg font-semibold">
          Exportação
        </h2>
        <p className="text-xs text-muted-foreground">
          Texto/JSON locais e documentos PDF/DOCX gerados no servidor (com registro de uso).
        </p>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            disabled={Boolean(busy?.startsWith("export"))}
            onClick={() => void exportBundle("transcript")}
          >
            Transcrição (.txt)
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={Boolean(busy?.startsWith("export"))}
            onClick={() => void exportBundle("summary")}
          >
            Resumo (.txt)
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={Boolean(busy?.startsWith("export"))}
            onClick={() => void exportBundle("minutes")}
          >
            Ata (.txt)
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={Boolean(busy?.startsWith("export"))}
            onClick={() => void exportBundle("json")}
          >
            JSON
          </Button>
          <Button
            type="button"
            variant="secondary"
            disabled={Boolean(busy?.startsWith("export"))}
            onClick={() => void exportBundle("copy-summary")}
          >
            Copiar resumo
          </Button>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            disabled={Boolean(busy?.startsWith("doc-"))}
            onClick={() => void downloadDocument("pdf", "transcript")}
          >
            Transcrição PDF
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={Boolean(busy?.startsWith("doc-"))}
            onClick={() => void downloadDocument("docx", "transcript")}
          >
            Transcrição DOCX
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={Boolean(busy?.startsWith("doc-"))}
            onClick={() => void downloadDocument("pdf", "summary")}
          >
            Resumo PDF
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={Boolean(busy?.startsWith("doc-"))}
            onClick={() => void downloadDocument("docx", "summary")}
          >
            Resumo DOCX
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={Boolean(busy?.startsWith("doc-"))}
            onClick={() => void downloadDocument("pdf", "minutes")}
          >
            Ata PDF
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={Boolean(busy?.startsWith("doc-"))}
            onClick={() => void downloadDocument("docx", "minutes")}
          >
            Ata DOCX
          </Button>
        </div>
      </section>

      <section className="space-y-3 rounded-2xl border border-border p-4" aria-labelledby="share-heading">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 id="share-heading" className="text-lg font-semibold">
              Compartilhamento privado
            </h2>
            <p className="text-xs text-muted-foreground">
              O link mostra só o artefato escolhido: balões, resumo ou ata. O áudio fica de fora.
              O token nunca é armazenado em claro.
            </p>
          </div>
          <Button type="button" variant="outline" onClick={() => void refreshShareLinks()}>
            Atualizar links
          </Button>
        </div>
        <div className="grid gap-3 sm:grid-cols-[1fr_8rem_auto]">
          <label className="space-y-1 text-sm">
            <span className="text-muted-foreground">Artefato</span>
            <select
              className="h-11 w-full rounded-xl border border-input bg-card px-3"
              value={shareArtifact}
              onChange={(event) =>
                setShareArtifact(event.target.value as "MINUTES" | "SUMMARY" | "TRANSCRIPT")
              }
            >
              <option value="MINUTES">Ata</option>
              <option value="SUMMARY">Resumo</option>
              <option value="TRANSCRIPT">Balões</option>
            </select>
          </label>
          <label className="space-y-1 text-sm">
            <span className="text-muted-foreground">Validade (h)</span>
            <Input
              type="number"
              min={1}
              max={720}
              value={shareHours}
              onChange={(event) => setShareHours(Number(event.target.value) || 72)}
            />
          </label>
          <div className="flex items-end">
            <Button type="button" disabled={busy === "share-create"} onClick={() => void createShare()}>
              Criar link
            </Button>
          </div>
        </div>
        {createdShareUrl ? (
          <p className="break-all rounded-xl bg-muted px-3 py-2 text-xs">
            URL (copie agora): {createdShareUrl}
          </p>
        ) : null}
        {shareLinks.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nenhum link nesta reunião.</p>
        ) : (
          <ul className="space-y-2">
            {shareLinks.map((link) => (
              <li
                key={link.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border px-3 py-2 text-sm"
              >
                <span>
                  {link.artifactType}
                  {link.artifactVersion ? ` v${link.artifactVersion}` : ""} ·{" "}
                  {link.active ? "ativo" : link.revokedAt ? "revogado" : "expirado"} · até{" "}
                  {new Date(link.expiresAt).toLocaleString("pt-BR")}
                </span>
                {link.active ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={busy === `share-revoke-${link.id}`}
                    onClick={() => void revokeShare(link.id)}
                  >
                    Revogar
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function SummaryList({ title, items }: { title: string; items: string[] }) {
  return (
    <div>
      <h3 className="font-medium">{title}</h3>
      {items.length === 0 ? (
        <p className="text-muted-foreground">Não identificado na transcrição</p>
      ) : (
        <ul className="list-disc space-y-1 pl-5">
          {items.map((item) => (
            <li key={`${title}-${item}`}>{item}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

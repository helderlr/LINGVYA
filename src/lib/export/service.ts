import { writeAuditLog } from "@/lib/audit";
import { buildDocxBuffer, buildPdfBuffer } from "@/lib/export/documents";
import { formatDuration, formatMeetingDate } from "@/lib/format";
import { getMeetingForUser, MeetingError } from "@/lib/meetings/service";
import { buildMeetingExportBundle } from "@/lib/post-meeting/service";
import { assertCanExport, recordUsageEvent } from "@/lib/usage/service";

export type ExportArtifact = "transcript" | "summary" | "minutes";
export type ExportFormat = "pdf" | "docx";

export class ExportError extends Error {
  constructor(
    message: string,
    readonly code: "VALIDATION" | "NOT_FOUND" | "EMPTY" | "LIMIT_EXCEEDED",
  ) {
    super(message);
    this.name = "ExportError";
  }
}

function artifactBody(
  artifact: ExportArtifact,
  bundle: Awaited<ReturnType<typeof buildMeetingExportBundle>>,
): string {
  if (artifact === "transcript") {
    if (!bundle.transcriptText.trim()) {
      throw new ExportError("Transcrição vazia para exportar.", "EMPTY");
    }
    return bundle.transcriptText;
  }
  if (artifact === "summary") {
    if (!bundle.summary?.text) {
      throw new ExportError("Gere um resumo antes de exportar.", "EMPTY");
    }
    return bundle.summary.text;
  }
  if (!bundle.minutes?.renderedText) {
    throw new ExportError("Gere uma ata antes de exportar.", "EMPTY");
  }
  return bundle.minutes.renderedText;
}

function artifactTitle(artifact: ExportArtifact, meetingTitle: string): string {
  const kind =
    artifact === "transcript" ? "Transcrição" : artifact === "summary" ? "Resumo" : "Ata";
  return `${kind} — ${meetingTitle}`;
}

export async function exportMeetingDocument(
  userId: string,
  meetingId: string,
  artifact: ExportArtifact,
  format: ExportFormat,
  options?: { billUser?: boolean },
) {
  const billUser = options?.billUser !== false;
  if (billUser) {
    try {
      await assertCanExport(userId);
    } catch (error) {
      if (error && typeof error === "object" && "code" in error && error.code === "LIMIT_EXCEEDED") {
        throw new ExportError(
          error instanceof Error ? error.message : "Limite de exportação.",
          "LIMIT_EXCEEDED",
        );
      }
      throw error;
    }
  }

  const meeting = await getMeetingForUser(userId, meetingId);
  const bundle = await buildMeetingExportBundle(userId, meetingId);
  const body = artifactBody(artifact, bundle);
  const title = artifactTitle(artifact, meeting.title);
  const subtitle = `${formatMeetingDate(
    (meeting.startedAt ?? meeting.createdAt).toISOString(),
  )} · ${formatDuration(meeting.durationSeconds)}`;
  const footerNote =
    artifact === "transcript"
      ? "Exportado pelo LINGVYA."
      : "Conteúdo gerado/assistido por IA. Revisão humana necessária antes de uso oficial.";

  const buffer =
    format === "pdf"
      ? await buildPdfBuffer({ title, subtitle, body, footerNote })
      : await buildDocxBuffer({ title, subtitle, body, footerNote });

  if (billUser) {
    await recordUsageEvent({
      userId,
      meetingId,
      eventType: "export",
      quantity: 1,
      unit: "COUNT",
      metadata: { artifact, format },
    });
  }
  await writeAuditLog({
    userId,
    meetingId,
    action: `export.${format}`,
    metadata: { artifact, billed: billUser },
  });

  const safe = meeting.title.replace(/[^\w\-]+/g, "_").slice(0, 40) || "reuniao";
  const filename = `${safe}-${artifact}.${format === "pdf" ? "pdf" : "docx"}`;
  const contentType =
    format === "pdf"
      ? "application/pdf"
      : "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

  return { buffer, filename, contentType };
}

export { MeetingError };

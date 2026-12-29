import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";

import { AdminMeetingDocuments } from "@/components/admin/admin-meeting-documents";
import { ensureAdmin } from "@/lib/admin/guard";
import { splitSentences } from "@/lib/ai/bidirectional-turn";
import { prisma } from "@/lib/db";
import { formatDuration, formatMeetingDate } from "@/lib/format";
import { getLatestMinutes, getLatestSummary } from "@/lib/post-meeting/service";

function Lines({ text }: { text: string }) {
  const lines = splitSentences(text);
  return (
    <div className="space-y-1">
      {lines.map((line, index) => (
        <p key={`${index}-${line.slice(0, 24)}`} className="text-sm leading-6">
          {line}
        </p>
      ))}
    </div>
  );
}

export default async function AdminMeetingPage({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  await ensureAdmin();
  const { id } = await params;
  const meeting = await prisma.meeting.findUnique({
    where: { id },
    include: {
      user: { select: { id: true, name: true, email: true } },
      segments: { where: { isFinal: true }, orderBy: { sequence: "asc" } },
    },
  });
  if (!meeting) {
    notFound();
  }

  const [summary, minutes] = await Promise.all([
    getLatestSummary(meeting.userId, meeting.id),
    getLatestMinutes(meeting.userId, meeting.id),
  ]);

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <Link href={`/admin/utilizadores/${meeting.user.id}`} className="text-sm text-primary">
          Voltar ao utilizador
        </Link>
        <h1 className="font-serif text-4xl tracking-tight">{meeting.title}</h1>
        <p className="text-sm text-muted-foreground">
          {meeting.user.name} · {meeting.user.email} · {meeting.status} ·{" "}
          {formatMeetingDate((meeting.startedAt ?? meeting.createdAt).toISOString())} ·{" "}
          {formatDuration(meeting.durationSeconds)}
        </p>
      </div>

      {meeting.segments.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-border px-4 py-8 text-sm text-muted-foreground">
          Esta reunião ainda não tem trechos salvos.
        </p>
      ) : (
        <ol className="space-y-3">
          {meeting.segments.map((segment) => (
            <li key={segment.id} className="rounded-2xl border border-border bg-card p-4">
              <p className="text-xs text-muted-foreground">
                #{segment.sequence + 1} · {segment.sourceLanguage} → {segment.targetLanguage}
              </p>
              <div className="mt-2">
                <Lines text={segment.sourceText} />
              </div>
              {segment.translatedText ? (
                <div className="mt-2 text-primary">
                  <Lines text={segment.translatedText} />
                </div>
              ) : null}
            </li>
          ))}
        </ol>
      )}

      <AdminMeetingDocuments
        meetingId={meeting.id}
        initialSummary={summary}
        initialMinutes={minutes}
      />
    </div>
  );
}

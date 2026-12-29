import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";

import { ensureAdmin } from "@/lib/admin/guard";
import { prisma } from "@/lib/db";
import { formatDuration, formatMeetingDate } from "@/lib/format";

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
              <p className="mt-2 text-sm">{segment.sourceText}</p>
              {segment.translatedText ? (
                <p className="mt-2 text-sm text-primary">{segment.translatedText}</p>
              ) : null}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

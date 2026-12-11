import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import { formatDuration, formatMeetingDate, languagePairLabel, modeLabel } from "@/lib/format";
import { meetingStatusLabel } from "@/lib/labels";
import type { MeetingView } from "@/types/meeting";

export function MeetingList({ meetings }: { meetings: MeetingView[] }) {
  if (meetings.length === 0) {
    return (
      <p className="rounded-2xl border border-dashed border-border px-4 py-10 text-center text-sm text-muted-foreground">
        Nenhuma reunião corresponde a este filtro.
      </p>
    );
  }

  return (
    <ul className="space-y-3">
      {meetings.map((meeting) => (
        <li key={meeting.id}>
          <Link
            href={`/historico/${meeting.id}`}
            className="block rounded-2xl border border-border bg-card p-4 transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-medium">{meeting.title}</p>
                <p className="mt-1 text-sm text-muted-foreground">{languagePairLabel(meeting)}</p>
              </div>
              <div className="flex flex-col items-end gap-1">
                <Badge variant={meeting.status === "failed" ? "outline" : "secondary"}>
                  {meetingStatusLabel(meeting.status)}
                </Badge>
                {meeting.hasSummary ? (
                  <Badge variant="outline">Resumo</Badge>
                ) : null}
                {meeting.hasMinutes ? <Badge variant="outline">Ata</Badge> : null}
              </div>
            </div>
            <p className="mt-3 text-xs text-muted-foreground">
              {modeLabel(meeting.mode)} · {formatMeetingDate(meeting.startedAt)} ·{" "}
              {formatDuration(meeting.durationSeconds)}
            </p>
          </Link>
        </li>
      ))}
    </ul>
  );
}

import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";

import { MeetingDetailWorkspace } from "@/components/history/meeting-detail-workspace";
import { serializeAudioFile } from "@/lib/audio/service";
import { ensureUser } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { mapMeetingToListItem } from "@/lib/meetings/mappers";
import { getMeetingForUser, MeetingError } from "@/lib/meetings/service";
import { getLatestMinutes, getLatestSummary } from "@/lib/post-meeting/service";

export const metadata: Metadata = {
  title: "Reunião",
};

export default function MeetingDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Abrindo a reunião…</p>}>
      <MeetingDetail params={params} />
    </Suspense>
  );
}

async function MeetingDetail({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const { id } = await params;
  const user = await ensureUser();

  let meeting;
  try {
    meeting = await getMeetingForUser(user.id, id);
  } catch (error) {
    if (error instanceof MeetingError && error.code === "NOT_FOUND") {
      notFound();
    }
    throw error;
  }

  const view = mapMeetingToListItem(meeting);
  const [segments, audioFiles, summary, minutes] = await Promise.all([
    prisma.transcriptSegment.findMany({
      where: { meetingId: meeting.id, isFinal: true },
      orderBy: { sequence: "asc" },
    }),
    prisma.audioFile.findMany({
      where: { meetingId: meeting.id },
      orderBy: { partNumber: "asc" },
    }),
    getLatestSummary(user.id, meeting.id),
    getLatestMinutes(user.id, meeting.id),
  ]);

  return (
    <MeetingDetailWorkspace
      meetingId={meeting.id}
      initialTitle={view.title}
      status={view.status}
      mode={view.mode}
      languageA={view.languageA}
      languageB={view.languageB}
      startedAt={view.startedAt}
      durationSeconds={view.durationSeconds}
      recordingEnabled={view.recordingEnabled}
      audioSyncStatus={meeting.audioSyncStatus}
      audioFiles={audioFiles.map((file) => serializeAudioFile(file))}
      segments={segments.map((segment) => ({
        id: segment.id,
        sequence: segment.sequence,
        speakerLabel: segment.speakerLabel ?? "Locutor",
        sourceLanguage: segment.sourceLanguage,
        targetLanguage: segment.targetLanguage,
        sourceText: segment.sourceText,
        translatedText: segment.translatedText,
        confidence: segment.languageDetectionConfidence,
        uncertain:
          segment.languageDetectionConfidence !== null &&
          segment.languageDetectionConfidence < 0.5,
        partial: !segment.isFinal,
        startLabel: segment.startMs !== null ? formatClockFromMs(segment.startMs) : "--:--",
      }))}
      initialSummary={summary}
      initialMinutes={minutes}
    />
  );
}

function formatClockFromMs(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const rest = totalSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(rest).padStart(2, "0")}`;
}

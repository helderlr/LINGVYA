import { prisma } from "@/lib/db";
import { MeetingError } from "@/lib/meetings/service";

export async function getAdminMeetingOwnerId(meetingId: string): Promise<string> {
  const meeting = await prisma.meeting.findUnique({
    where: { id: meetingId },
    select: { userId: true },
  });
  if (!meeting) {
    throw new MeetingError("Reunião não encontrada.", "NOT_FOUND");
  }
  return meeting.userId;
}

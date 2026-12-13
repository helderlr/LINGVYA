/** Camada de domínio — reexporta services existentes em `lib/` (estrutura do prompt). */
export {
  MeetingError,
  createMeeting,
  deleteMeetingForUser,
  getMeetingForUser,
  listMeetings,
  meetingStatsForUser,
  updateMeetingForUser,
} from "@/lib/meetings/service";

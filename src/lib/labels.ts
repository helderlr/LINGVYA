import type { AudioSource, MeetingListStatus, RoomState } from "@/types/meeting";

export const ROOM_STATE_LABELS: Record<RoomState, string> = {
  preparing: "Preparando",
  awaiting_permission: "Aguardando permissão",
  connecting: "Conectando",
  recording: "Gravando",
  paused: "Pausada",
  reconnecting: "Reconectando",
  finishing: "Finalizando",
  completed: "Concluída",
  recoverable_failure: "Falha recuperável",
  fatal_failure: "Falha não recuperável",
};

export const MEETING_STATUS_LABELS: Record<MeetingListStatus, string> = {
  recording: "Gravando",
  paused: "Pausada",
  completed: "Concluída",
  failed: "Falhou",
};

export const AUDIO_SOURCE_LABELS: Record<AudioSource, string> = {
  microphone: "Microfone",
  shared: "Áudio compartilhado",
  mixed: "Microfone e áudio compartilhado",
};

export function roomStateLabel(state: RoomState): string {
  return ROOM_STATE_LABELS[state];
}

export function meetingStatusLabel(status: MeetingListStatus): string {
  return MEETING_STATUS_LABELS[status];
}

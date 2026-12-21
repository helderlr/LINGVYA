export type MicMode = "voice" | "ambient";

export type RoomSettings = {
  micMode: MicMode;
  translationVoice: boolean;
  speechEnabled: boolean;
  speechRate: number;
  speechVoice: "auto" | "male" | "female";
};

export const DEFAULT_ROOM_SETTINGS: RoomSettings = {
  micMode: "voice",
  translationVoice: true,
  speechEnabled: false,
  speechRate: 1,
  speechVoice: "auto",
};

/** Definições definidas pelo admin para este utilizador; em falha, usa os padrões. */
export async function fetchRoomSettings(): Promise<RoomSettings> {
  try {
    const response = await fetch("/api/account/room-settings", { cache: "no-store" });
    if (response.ok) {
      const data = (await response.json()) as Partial<RoomSettings>;
      const rate = Number(data.speechRate);
      return {
        micMode: data.micMode === "ambient" ? "ambient" : "voice",
        translationVoice: data.translationVoice !== false,
        speechEnabled: Boolean(data.speechEnabled),
        speechRate: Number.isFinite(rate) ? Math.min(1.8, Math.max(0.7, rate)) : 1,
        speechVoice:
          data.speechVoice === "male" || data.speechVoice === "female" ? data.speechVoice : "auto",
      };
    }
  } catch {
    /* usa padrão */
  }
  return DEFAULT_ROOM_SETTINGS;
}

export function constraintsForMicMode(mode: MicMode): MediaTrackConstraints {
  if (mode === "ambient") {
    // Sem filtros de voz: capta mais do ambiente (som alto e distante).
    return {
      echoCancellation: false,
      noiseSuppression: false,
      autoGainControl: false,
    };
  }
  return {
    echoCancellation: true,
    noiseSuppression: true,
    autoGainControl: true,
  };
}

export async function loadMicConstraints(): Promise<MediaTrackConstraints> {
  const settings = await fetchRoomSettings();
  return constraintsForMicMode(settings.micMode);
}

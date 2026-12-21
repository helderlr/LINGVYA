export type MicMode = "voice" | "ambient";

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

/** Modo definido pelo admin para este utilizador; em falha, usa o padrão (voz próxima). */
export async function loadMicConstraints(): Promise<MediaTrackConstraints> {
  try {
    const response = await fetch("/api/account/mic-mode", { cache: "no-store" });
    if (response.ok) {
      const data = (await response.json()) as { micMode?: string };
      return constraintsForMicMode(data.micMode === "ambient" ? "ambient" : "voice");
    }
  } catch {
    /* usa padrão */
  }
  return constraintsForMicMode("voice");
}

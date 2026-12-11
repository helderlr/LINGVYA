export type AudioCaptureErrorCode =
  | "UNSUPPORTED"
  | "INSECURE_CONTEXT"
  | "PERMISSION_DENIED"
  | "DEVICE_NOT_FOUND"
  | "TRACK_ENDED"
  | "SHARED_AUDIO_UNAVAILABLE"
  | "RECORDER_FAILED"
  | "UNKNOWN";

export class AudioCaptureError extends Error {
  constructor(
    message: string,
    readonly code: AudioCaptureErrorCode,
    readonly recoverable: boolean,
  ) {
    super(message);
    this.name = "AudioCaptureError";
  }
}

export function mapBrowserMediaError(error: unknown): AudioCaptureError {
  if (error instanceof AudioCaptureError) {
    return error;
  }

  const name =
    error && typeof error === "object" && "name" in error
      ? String((error as { name: unknown }).name)
      : "";

  if (name === "NotAllowedError" || name === "PermissionDeniedError") {
    return new AudioCaptureError(
      "Permissão de áudio negada. Você pode tentar de novo e permitir o acesso.",
      "PERMISSION_DENIED",
      true,
    );
  }

  if (name === "NotFoundError" || name === "DevicesNotFoundError") {
    return new AudioCaptureError(
      "Nenhum microfone foi encontrado neste aparelho.",
      "DEVICE_NOT_FOUND",
      true,
    );
  }

  if (name === "NotReadableError" || name === "TrackStartError") {
    return new AudioCaptureError(
      "O microfone está em uso por outro aplicativo ou ficou indisponível.",
      "DEVICE_NOT_FOUND",
      true,
    );
  }

  if (name === "AbortError") {
    return new AudioCaptureError(
      "A solicitação de áudio foi cancelada.",
      "PERMISSION_DENIED",
      true,
    );
  }

  return new AudioCaptureError(
    "Não foi possível iniciar a captura de áudio.",
    "UNKNOWN",
    true,
  );
}

export function userMessageForAudioError(error: AudioCaptureError): string {
  return error.message;
}

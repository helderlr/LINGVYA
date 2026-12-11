/** Ordem de preferência: WebM/Opus costuma ser o melhor no Chromium; Safari tende a MP4/AAC. */
export const PREFERRED_AUDIO_MIME_TYPES = [
  "audio/webm;codecs=opus",
  "audio/webm",
  "audio/mp4",
  "audio/aac",
  "audio/ogg;codecs=opus",
  "audio/ogg",
] as const;

export function isMediaRecorderSupported(): boolean {
  return typeof MediaRecorder !== "undefined";
}

export function listSupportedAudioMimeTypes(
  isTypeSupported: (mimeType: string) => boolean = defaultIsTypeSupported,
): string[] {
  return PREFERRED_AUDIO_MIME_TYPES.filter((mimeType) => {
    try {
      return isTypeSupported(mimeType);
    } catch {
      return false;
    }
  });
}

export function pickPreferredAudioMimeType(
  isTypeSupported: (mimeType: string) => boolean = defaultIsTypeSupported,
): string | null {
  return listSupportedAudioMimeTypes(isTypeSupported)[0] ?? null;
}

export function extensionForMimeType(mimeType: string): string {
  const base = mimeType.split(";")[0]?.trim().toLowerCase() ?? "";
  if (base.includes("webm")) return "webm";
  if (base.includes("ogg")) return "ogg";
  if (base.includes("mp4") || base.includes("aac") || base.includes("m4a")) return "m4a";
  if (base.includes("mpeg") || base.includes("mp3")) return "mp3";
  return "audio";
}

function defaultIsTypeSupported(mimeType: string): boolean {
  if (typeof MediaRecorder === "undefined" || typeof MediaRecorder.isTypeSupported !== "function") {
    return false;
  }
  return MediaRecorder.isTypeSupported(mimeType);
}

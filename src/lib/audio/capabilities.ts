import { listSupportedAudioMimeTypes, pickPreferredAudioMimeType } from "@/lib/audio/mime";

export type AudioCapabilities = {
  getUserMedia: boolean;
  getDisplayMedia: boolean;
  mediaRecorder: boolean;
  audioContext: boolean;
  supportedMimeTypes: string[];
  preferredMimeType: string | null;
  canShareAudio: boolean;
  canMix: boolean;
  secureContext: boolean;
};

export function detectAudioCapabilities(
  globalObject: typeof globalThis = globalThis,
): AudioCapabilities {
  const mediaDevices = globalObject.navigator?.mediaDevices;
  const getUserMedia = typeof mediaDevices?.getUserMedia === "function";
  const getDisplayMedia = typeof mediaDevices?.getDisplayMedia === "function";
  const mediaRecorder = typeof globalObject.MediaRecorder !== "undefined";
  const audioContext =
    typeof globalObject.AudioContext !== "undefined" ||
    typeof (globalObject as { webkitAudioContext?: unknown }).webkitAudioContext !== "undefined";
  const secureContext = Boolean(globalObject.isSecureContext);

  const isTypeSupported =
    mediaRecorder && typeof MediaRecorder.isTypeSupported === "function"
      ? (mime: string) => MediaRecorder.isTypeSupported(mime)
      : () => false;

  const supportedMimeTypes = listSupportedAudioMimeTypes(isTypeSupported);
  const preferredMimeType = pickPreferredAudioMimeType(isTypeSupported);

  return {
    getUserMedia,
    getDisplayMedia,
    mediaRecorder,
    audioContext,
    supportedMimeTypes,
    preferredMimeType,
    canShareAudio: getDisplayMedia,
    canMix: getUserMedia && getDisplayMedia && audioContext,
    secureContext,
  };
}

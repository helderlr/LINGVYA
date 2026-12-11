import { extensionForMimeType } from "@/lib/audio/mime";

/** Prefixo privado por reunião — nunca expor fora do backend. */
export function meetingAudioPrefix(userId: string, meetingId: string): string {
  return `users/${userId}/meetings/${meetingId}/parts/`;
}

export function buildAudioObjectKey(input: {
  userId: string;
  meetingId: string;
  partNumber: number;
  clientPartId: string;
  mimeType: string;
}): string {
  const ext = extensionForMimeType(input.mimeType);
  const safeClient = input.clientPartId.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 64) || "part";
  return `${meetingAudioPrefix(input.userId, input.meetingId)}${String(input.partNumber).padStart(4, "0")}-${safeClient}.${ext}`;
}

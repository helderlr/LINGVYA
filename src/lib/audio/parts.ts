export type LocalAudioPart = {
  id: string;
  index: number;
  blob: Blob;
  mimeType: string;
  objectUrl: string;
  sizeBytes: number;
  createdAt: number;
};

export function createLocalAudioPart(input: {
  index: number;
  blob: Blob;
  mimeType: string;
}): LocalAudioPart {
  const objectUrl = URL.createObjectURL(input.blob);
  const stableId =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `part-${input.index}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  return {
    id: stableId,
    index: input.index,
    blob: input.blob,
    mimeType: input.mimeType,
    objectUrl,
    sizeBytes: input.blob.size,
    createdAt: Date.now(),
  };
}

export function revokeLocalAudioParts(parts: LocalAudioPart[]): void {
  for (const part of parts) {
    URL.revokeObjectURL(part.objectUrl);
  }
}

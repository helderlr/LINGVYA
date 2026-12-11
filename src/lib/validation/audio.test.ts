import { describe, expect, it } from "vitest";

import {
  isAllowedAudioMimeType,
  MAX_AUDIO_PART_BYTES,
  uploadUrlBodySchema,
} from "@/lib/validation/audio";

describe("audio validation", () => {
  it("aceita MIMEs de captura comuns", () => {
    expect(isAllowedAudioMimeType("audio/webm;codecs=opus")).toBe(true);
    expect(isAllowedAudioMimeType("audio/mp4")).toBe(true);
    expect(isAllowedAudioMimeType("application/octet-stream")).toBe(false);
  });

  it("valida corpo de upload-url", () => {
    const ok = uploadUrlBodySchema.safeParse({
      partNumber: 0,
      clientPartId: "0123456789abcdef",
      mimeType: "audio/webm",
      sizeBytes: 1024,
      checksum: "a".repeat(64),
    });
    expect(ok.success).toBe(true);

    const tooBig = uploadUrlBodySchema.safeParse({
      partNumber: 0,
      clientPartId: "0123456789abcdef",
      mimeType: "audio/webm",
      sizeBytes: MAX_AUDIO_PART_BYTES + 1,
    });
    expect(tooBig.success).toBe(false);
  });
});

import { describe, expect, it } from "vitest";

import { buildAudioObjectKey, meetingAudioPrefix } from "@/lib/storage/keys";

describe("storage keys", () => {
  it("monta prefixo e chave estáveis sem caracteres estranhos", () => {
    expect(meetingAudioPrefix("user1", "meet1")).toBe("users/user1/meetings/meet1/parts/");
    const key = buildAudioObjectKey({
      userId: "user1",
      meetingId: "meet1",
      partNumber: 2,
      clientPartId: "abc/../evil id!",
      mimeType: "audio/webm;codecs=opus",
    });
    expect(key).toBe("users/user1/meetings/meet1/parts/0002-abcevilid.webm");
  });
});

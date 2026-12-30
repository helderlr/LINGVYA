import { describe, expect, it } from "vitest";

import { createOpaqueToken, hashToken } from "@/lib/crypto/tokens";
import { createShareLinkSchema } from "@/lib/validation/share";

describe("share links", () => {
  it("armazena apenas hash do token", () => {
    const token = createOpaqueToken(32);
    const hashed = hashToken(token);
    expect(hashed).not.toEqual(token);
    expect(hashed).toHaveLength(64);
    expect(hashToken(token)).toEqual(hashed);
  });

  it("valida criação de link", () => {
    const ok = createShareLinkSchema.safeParse({
      artifactType: "MINUTES",
      expiresInHours: 24,
    });
    expect(ok.success).toBe(true);

    const transcript = createShareLinkSchema.safeParse({
      artifactType: "TRANSCRIPT",
      expiresInHours: 24,
    });
    expect(transcript.success).toBe(true);

    const bad = createShareLinkSchema.safeParse({
      artifactType: "AUDIO",
      expiresInHours: 24,
    });
    expect(bad.success).toBe(false);
  });
});

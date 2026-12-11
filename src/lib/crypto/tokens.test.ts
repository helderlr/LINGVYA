import { describe, expect, it } from "vitest";

import { createOpaqueToken, hashToken } from "@/lib/crypto/tokens";

describe("tokens", () => {
  it("gera tokens opacos distintos e hashes estáveis", () => {
    const a = createOpaqueToken();
    const b = createOpaqueToken();
    expect(a).not.toBe(b);
    expect(hashToken(a)).toHaveLength(64);
    expect(hashToken(a)).toBe(hashToken(a));
    expect(hashToken(a)).not.toBe(hashToken(b));
  });
});

import { describe, expect, it } from "vitest";

import { consumeRateLimit, resetRateLimitForTests } from "@/lib/rate-limit";

describe("consumeRateLimit", () => {
  it("bloqueia após o limite na janela", () => {
    resetRateLimitForTests();
    const key = "test:login";
    const now = 1_000_000;

    expect(consumeRateLimit(key, 2, 60_000, now).allowed).toBe(true);
    expect(consumeRateLimit(key, 2, 60_000, now + 1).allowed).toBe(true);
    expect(consumeRateLimit(key, 2, 60_000, now + 2).allowed).toBe(false);

    expect(consumeRateLimit(key, 2, 60_000, now + 60_001).allowed).toBe(true);
  });
});

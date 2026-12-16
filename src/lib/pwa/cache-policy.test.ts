import { describe, expect, it } from "vitest";

import { isStaticAssetPath, shouldNeverCache } from "@/lib/pwa/cache-policy";

describe("pwa cache policy", () => {
  it("bloqueia APIs e rotas privadas", () => {
    expect(shouldNeverCache("/api/meetings")).toBe(true);
    expect(shouldNeverCache("/historico/abc")).toBe(true);
    expect(shouldNeverCache("/reunioes/nova")).toBe(true);
    expect(shouldNeverCache("/configuracoes")).toBe(true);
  });

  it("permite estáticos do shell", () => {
    expect(isStaticAssetPath("/_next/static/chunks/app.js")).toBe(true);
    expect(isStaticAssetPath("/icons/icon-192.png")).toBe(true);
    expect(isStaticAssetPath("/icons/icon-maskable-512.png")).toBe(true);
    expect(isStaticAssetPath("/manifest.webmanifest")).toBe(true);
    expect(shouldNeverCache("/icons/icon-192.png")).toBe(false);
  });
});

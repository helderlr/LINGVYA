import { describe, expect, it } from "vitest";

import { assertRealtimeOutputLanguage, toRealtimeOutputLanguage } from "@/lib/ai/languages";

describe("realtime language mapping", () => {
  it("mapeia BCP-47 para códigos de saída do modelo", () => {
    expect(toRealtimeOutputLanguage("pt-BR")).toBe("pt");
    expect(toRealtimeOutputLanguage("en-US")).toBe("en");
    expect(toRealtimeOutputLanguage("zh-CN")).toBe("zh");
    expect(toRealtimeOutputLanguage("es")).toBe("es");
  });

  it("rejeita idioma sem saída suportada", () => {
    expect(toRealtimeOutputLanguage("ar-SA")).toBeNull();
    expect(() => assertRealtimeOutputLanguage("ar-SA")).toThrow(/não está entre/);
  });
});

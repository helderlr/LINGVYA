import { describe, expect, it } from "vitest";

import { buildDocxBuffer, buildPdfBuffer } from "@/lib/export/documents";

describe("document export", () => {
  it("gera PDF e DOCX com bytes", async () => {
    const pdf = await buildPdfBuffer({
      title: "Ata teste",
      subtitle: "11/12/2026",
      body: "Linha 1\nLinha 2",
      footerNote: "Assistido por IA",
    });
    expect(pdf.byteLength).toBeGreaterThan(100);
    expect(pdf.subarray(0, 4).toString("utf8")).toBe("%PDF");

    const docx = await buildDocxBuffer({
      title: "Ata teste",
      body: "Conteúdo",
      footerNote: "Assistido por IA",
    });
    expect(docx.byteLength).toBeGreaterThan(100);
    // DOCX é ZIP
    expect(docx[0]).toBe(0x50);
    expect(docx[1]).toBe(0x4b);
  });
});

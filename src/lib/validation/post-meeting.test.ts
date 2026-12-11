import { describe, expect, it } from "vitest";

import { minutesPayloadSchema, summaryPayloadSchema } from "@/lib/validation/post-meeting";

describe("post-meeting schemas", () => {
  it("rejeita resumo sem texto executivo", () => {
    const parsed = summaryPayloadSchema.safeParse({
      executiveSummary: "",
      topics: [],
      decisions: [],
      actionItems: [],
      openQuestions: [],
      risks: [],
    });
    expect(parsed.success).toBe(false);
  });

  it("exige flags de revisão na ata", () => {
    const parsed = minutesPayloadSchema.safeParse({
      title: "Ata",
      dateLabel: "",
      timeLabel: "",
      durationLabel: "",
      participants: ["Não identificado na transcrição"],
      objective: "",
      agenda: [],
      topics: [],
      decisions: [],
      actionItems: [],
      openItems: [],
      closing: "",
      aiAssisted: true,
      needsHumanReview: true,
    });
    expect(parsed.success).toBe(true);

    const bad = minutesPayloadSchema.safeParse({
      ...parsed.success ? parsed.data : {},
      aiAssisted: false,
    });
    expect(bad.success).toBe(false);
  });
});

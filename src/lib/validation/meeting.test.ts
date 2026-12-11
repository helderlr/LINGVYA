import { describe, expect, it } from "vitest";

import { createMeetingSchema } from "@/lib/validation/meeting";

describe("createMeetingSchema", () => {
  it("exige consentimento e idiomas diferentes", () => {
    const invalidConsent = createMeetingSchema.safeParse({
      mode: "FIXED",
      languageA: "pt-BR",
      languageB: "en-US",
      audioSource: "microphone",
      recordingEnabled: true,
      translationEnabled: true,
      consentAccepted: false,
    });
    expect(invalidConsent.success).toBe(false);

    const sameLanguages = createMeetingSchema.safeParse({
      mode: "FIXED",
      languageA: "pt-BR",
      languageB: "pt-BR",
      audioSource: "microphone",
      recordingEnabled: true,
      translationEnabled: true,
      consentAccepted: true,
    });
    expect(sameLanguages.success).toBe(false);

    const valid = createMeetingSchema.safeParse({
      title: "Alinhamento",
      mode: "BIDIRECTIONAL",
      languageA: "pt-BR",
      languageB: "es-ES",
      audioSource: "mixed",
      recordingEnabled: false,
      translationEnabled: true,
      consentAccepted: true,
    });
    expect(valid.success).toBe(true);
  });
});

import { describe, expect, it } from "vitest";

import {
  extensionForMimeType,
  listSupportedAudioMimeTypes,
  pickPreferredAudioMimeType,
} from "@/lib/audio/mime";

describe("mime helpers", () => {
  it("escolhe o primeiro MIME suportado na ordem de preferência", () => {
    const supported = new Set(["audio/mp4", "audio/ogg"]);
    expect(pickPreferredAudioMimeType((mime) => supported.has(mime))).toBe("audio/mp4");
    expect(listSupportedAudioMimeTypes((mime) => supported.has(mime))).toEqual([
      "audio/mp4",
      "audio/ogg",
    ]);
  });

  it("retorna null quando nenhum MIME é suportado", () => {
    expect(pickPreferredAudioMimeType(() => false)).toBeNull();
  });

  it("mapeia extensão a partir do MIME", () => {
    expect(extensionForMimeType("audio/webm;codecs=opus")).toBe("webm");
    expect(extensionForMimeType("audio/mp4")).toBe("m4a");
    expect(extensionForMimeType("audio/ogg")).toBe("ogg");
  });
});

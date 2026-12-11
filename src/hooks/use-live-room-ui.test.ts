import { describe, expect, it } from "vitest";

import { roomStateFromCapture } from "@/hooks/use-live-room-ui";
import { mapBrowserMediaError } from "@/lib/audio/errors";

describe("roomStateFromCapture", () => {
  it("mapeia fases de captura para estados da sala", () => {
    expect(roomStateFromCapture("idle")).toBe("preparing");
    expect(roomStateFromCapture("requesting")).toBe("awaiting_permission");
    expect(roomStateFromCapture("recording")).toBe("recording");
    expect(roomStateFromCapture("paused")).toBe("paused");
    expect(roomStateFromCapture("stopping")).toBe("finishing");
    expect(roomStateFromCapture("stopped")).toBe("completed");
    expect(roomStateFromCapture("error", true)).toBe("recoverable_failure");
    expect(roomStateFromCapture("error", false)).toBe("fatal_failure");
  });
});

describe("mapBrowserMediaError", () => {
  it("traduz NotAllowedError", () => {
    const error = mapBrowserMediaError({ name: "NotAllowedError" });
    expect(error.code).toBe("PERMISSION_DENIED");
    expect(error.recoverable).toBe(true);
  });
});

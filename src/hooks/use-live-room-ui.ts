"use client";

import { useEffect, useState } from "react";

import type { CapturePhase } from "@/hooks/use-audio-capture";
import type { RoomState, TranscriptView } from "@/types/meeting";

export function roomStateFromCapture(phase: CapturePhase, errorRecoverable?: boolean): RoomState {
  switch (phase) {
    case "idle":
      return "preparing";
    case "requesting":
      return "awaiting_permission";
    case "recording":
      return "recording";
    case "paused":
      return "paused";
    case "stopping":
      return "finishing";
    case "stopped":
      return "completed";
    case "error":
      return errorRecoverable === false ? "fatal_failure" : "recoverable_failure";
    default:
      return "preparing";
  }
}

export function useLiveRoomUi(capturePhase: CapturePhase) {
  const [fontSize, setFontSize] = useState(18);
  const [view, setView] = useState<TranscriptView>("both");
  const [scrollLocked, setScrollLocked] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [speakers, setSpeakers] = useState<Record<string, string>>({
    "Locutor 1": "Locutor 1",
    "Locutor 2": "Locutor 2",
  });

  useEffect(() => {
    if (capturePhase !== "recording") {
      return;
    }

    const timer = window.setInterval(() => {
      setElapsed((current) => current + 1);
    }, 1000);

    return () => window.clearInterval(timer);
  }, [capturePhase]);

  function resetElapsed() {
    setElapsed(0);
  }

  function renameSpeaker(label: string, name: string) {
    setSpeakers((current) => ({ ...current, [label]: name }));
  }

  return {
    fontSize,
    setFontSize,
    view,
    setView,
    scrollLocked,
    setScrollLocked,
    elapsed,
    resetElapsed,
    speakers,
    renameSpeaker,
  };
}

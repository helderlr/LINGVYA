"use client";

import { useEffect, useState } from "react";

import {
  DEFAULT_ROOM_SETTINGS,
  fetchRoomSettings,
  type RoomSettings,
} from "@/hooks/use-mic-mode-pref";

/** Vozes e microfone definidos pelo admin para este utilizador (vale nas duas salas). */
export function useRoomSettings(): RoomSettings & { ready: boolean } {
  const [settings, setSettings] = useState<RoomSettings>(DEFAULT_ROOM_SETTINGS);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void fetchRoomSettings().then((next) => {
      if (!cancelled) {
        setSettings(next);
        setReady(true);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  return { ...settings, ready };
}

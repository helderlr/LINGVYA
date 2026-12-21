"use client";

import { useCallback, useSyncExternalStore } from "react";

import type { SpeechVoicePref } from "@/hooks/use-speech-playback";

export type SpeechPrefs = {
  realtimeSpeech: boolean;
  speakingRate: number;
  voicePref: SpeechVoicePref;
};

const STORAGE_KEY = "lingvya:speech-prefs";
const EVENT_NAME = "lingvya:speech-prefs-change";

const DEFAULTS: SpeechPrefs = { realtimeSpeech: false, speakingRate: 1, voicePref: "auto" };

let cachedRaw: string | null | undefined;
let cachedValue: SpeechPrefs = DEFAULTS;

function readSnapshot(): SpeechPrefs {
  if (typeof window === "undefined") {
    return DEFAULTS;
  }
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(STORAGE_KEY);
  } catch {
    return DEFAULTS;
  }
  if (raw === cachedRaw) {
    return cachedValue;
  }
  cachedRaw = raw;
  try {
    const parsed = raw ? (JSON.parse(raw) as Partial<SpeechPrefs>) : {};
    const rate = Number(parsed.speakingRate);
    cachedValue = {
      realtimeSpeech: Boolean(parsed.realtimeSpeech),
      speakingRate: Number.isFinite(rate) ? Math.min(1.8, Math.max(0.7, rate)) : DEFAULTS.speakingRate,
      voicePref:
        parsed.voicePref === "male" || parsed.voicePref === "female" ? parsed.voicePref : "auto",
    };
  } catch {
    cachedValue = DEFAULTS;
  }
  return cachedValue;
}

function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(EVENT_NAME, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(EVENT_NAME, onChange);
  };
}

/** Leitura por voz do browser (TTS): preferência do aparelho, vale para as duas salas. */
export function useSpeechPrefs() {
  const prefs = useSyncExternalStore(subscribe, readSnapshot, () => DEFAULTS);

  const update = useCallback((patch: Partial<SpeechPrefs>) => {
    const next = { ...readSnapshot(), ...patch };
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      /* ignore */
    }
    window.dispatchEvent(new Event(EVENT_NAME));
  }, []);

  return { ...prefs, update };
}

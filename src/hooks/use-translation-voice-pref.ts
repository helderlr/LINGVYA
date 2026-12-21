"use client";

import { useCallback, useSyncExternalStore } from "react";

const STORAGE_KEY = "lingvya:play-translation-audio";
const EVENT_NAME = "lingvya:translation-voice-change";

function read(): boolean {
  if (typeof window === "undefined") {
    return true;
  }
  try {
    return window.localStorage.getItem(STORAGE_KEY) !== "0";
  } catch {
    return true;
  }
}

function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(EVENT_NAME, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(EVENT_NAME, onChange);
  };
}

/** Preferência do aparelho: tocar a voz traduzida da OpenAI (vale para sala fixa e bidirecional). */
export function useTranslationVoicePref() {
  const playTranslationAudio = useSyncExternalStore(subscribe, read, () => true);

  const setPlayTranslationAudio = useCallback((next: boolean) => {
    try {
      window.localStorage.setItem(STORAGE_KEY, next ? "1" : "0");
    } catch {
      /* ignore */
    }
    window.dispatchEvent(new Event(EVENT_NAME));
  }, []);

  return { playTranslationAudio, setPlayTranslationAudio };
}

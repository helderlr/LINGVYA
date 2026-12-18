"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export type SpeechVoicePref = "auto" | "male" | "female";

function voiceMatchesPref(voice: SpeechSynthesisVoice, pref: SpeechVoicePref): boolean {
  if (pref === "auto") {
    return true;
  }
  const name = voice.name.toLowerCase();
  if (pref === "female") {
    return /female|woman|feminina|zira|samantha|google.*pt|maria|helena|luciana/.test(name);
  }
  return /male|man|masculina|david|daniel|google.*en|ricardo|felipe/.test(name);
}

function pickVoice(
  voices: SpeechSynthesisVoice[],
  lang: string,
  pref: SpeechVoicePref,
): SpeechSynthesisVoice | null {
  const langBase = lang.split("-")[0]?.toLowerCase() ?? "pt";
  const byLang = voices.filter((voice) => voice.lang.toLowerCase().startsWith(langBase));
  const pool = byLang.length > 0 ? byLang : voices;
  const preferred = pool.find((voice) => voiceMatchesPref(voice, pref));
  return preferred ?? pool[0] ?? null;
}

export function useSpeechPlayback() {
  const [enabled, setEnabled] = useState(false);
  const [voicePref, setVoicePref] = useState<SpeechVoicePref>("auto");
  const [rate, setRate] = useState(1.4);
  const [supported, setSupported] = useState(false);
  const lastSpokenRef = useRef("");

  useEffect(() => {
    setSupported(typeof window !== "undefined" && "speechSynthesis" in window);
  }, []);

  const stop = useCallback(() => {
    if (typeof window === "undefined" || !window.speechSynthesis) {
      return;
    }
    window.speechSynthesis.cancel();
  }, []);

  const speakNow = useCallback(
    (text: string, lang: string, opts?: { force?: boolean }) => {
      const trimmed = text.trim();
      if (!trimmed || typeof window === "undefined" || !window.speechSynthesis) {
        return;
      }
      // Auto-fala exige toggle; toque no ícone (force) fala sempre.
      if (!opts?.force && !enabled) {
        return;
      }
      if (!opts?.force && trimmed === lastSpokenRef.current) {
        return;
      }
      lastSpokenRef.current = trimmed;
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(trimmed);
      utterance.lang = lang;
      utterance.rate = Math.min(1.8, Math.max(0.7, rate));
      const voice = pickVoice(window.speechSynthesis.getVoices(), lang, voicePref);
      if (voice) {
        utterance.voice = voice;
      }
      window.speechSynthesis.speak(utterance);
    },
    [enabled, rate, voicePref],
  );

  const speak = useCallback((text: string, lang: string) => speakNow(text, lang), [speakNow]);
  const speakForced = useCallback(
    (text: string, lang: string) => speakNow(text, lang, { force: true }),
    [speakNow],
  );

  useEffect(() => {
    return () => stop();
  }, [stop]);

  return {
    enabled,
    setEnabled,
    voicePref,
    setVoicePref,
    rate,
    setRate,
    supported,
    speak,
    speakForced,
    stop,
  };
}

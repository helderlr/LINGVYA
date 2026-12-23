"use client";

import { useEffect, useRef, useState } from "react";

type LocationState = {
  allowed: boolean;
  requested: boolean;
  active: boolean;
};

const POLL_MS = 2000;
const MIN_REPORT_MS = 3000;

async function report(body: unknown) {
  await fetch("/api/account/location", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }).catch(() => undefined);
}

/** Envia a localização ao admin quando há um pedido ativo. A permissão é a do próprio browser, pedida só na primeira vez. */
export function LocationShareHost() {
  const [requested, setRequested] = useState(false);
  const lastReportRef = useRef(0);

  useEffect(() => {
    let cancelled = false;
    async function poll() {
      try {
        const response = await fetch("/api/account/location", { cache: "no-store" });
        if (!response.ok || cancelled) return;
        const data = (await response.json()) as LocationState;
        if (!cancelled) setRequested(Boolean(data.requested));
      } catch {
        /* rede indisponível: tenta de novo no próximo ciclo */
      }
    }
    void poll();
    const timer = window.setInterval(() => void poll(), POLL_MS);
    const onVisible = () => {
      if (document.visibilityState === "visible") void poll();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  useEffect(() => {
    if (!requested) return;
    if (!("geolocation" in navigator)) {
      void report({ error: "Este browser não suporta localização." });
      return;
    }
    let watchId: number | null = null;
    let denied = false;
    lastReportRef.current = 0;

    const watch = () => {
      if (denied) return;
      if (watchId != null) navigator.geolocation.clearWatch(watchId);
      watchId = navigator.geolocation.watchPosition(
        (position) => {
          const now = Date.now();
          if (now - lastReportRef.current < MIN_REPORT_MS) return;
          lastReportRef.current = now;
          void report({
            latitude: position.coords.latitude,
            longitude: position.coords.longitude,
            accuracy: Number.isFinite(position.coords.accuracy) ? position.coords.accuracy : null,
          });
        },
        (error) => {
          if (error.code === error.PERMISSION_DENIED) denied = true;
          const message =
            error.code === error.PERMISSION_DENIED
              ? "O utilizador não permitiu a localização no browser."
              : error.code === error.TIMEOUT
                ? "O GPS demorou demasiado a responder."
                : "Localização indisponível no aparelho.";
          void report({ error: message });
        },
        { enableHighAccuracy: true, maximumAge: 5000, timeout: 20_000 },
      );
    };

    watch();
    const onVisible = () => {
      if (document.visibilityState === "visible") watch();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      if (watchId != null) navigator.geolocation.clearWatch(watchId);
    };
  }, [requested]);

  return null;
}

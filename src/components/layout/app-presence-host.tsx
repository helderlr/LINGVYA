"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

function sendPresence(visible: boolean, path: string) {
  void fetch("/api/account/presence", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ visible, path }),
    keepalive: true,
  }).catch(() => undefined);
}

export function AppPresenceHost() {
  const pathname = usePathname();

  useEffect(() => {
    const beat = () => sendPresence(document.visibilityState === "visible", pathname);
    const hide = () => sendPresence(false, pathname);
    beat();
    const timer = window.setInterval(beat, 15_000);
    document.addEventListener("visibilitychange", beat);
    window.addEventListener("pagehide", hide);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", beat);
      window.removeEventListener("pagehide", hide);
      hide();
    };
  }, [pathname]);

  return null;
}

"use client";

import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";

export function RegisterServiceWorker() {
  const [installEvent, setInstallEvent] = useState<{
    prompt: () => Promise<void>;
  } | null>(null);
  const [installed, setInstalled] = useState(false);

  useEffect(() => {
    if (!("serviceWorker" in navigator)) {
      return;
    }

    const timer = window.setTimeout(() => {
      void navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    }, 0);

    function onInstalled() {
      setInstalled(true);
      setInstallEvent(null);
    }

    function onBeforeInstall(event: Event) {
      event.preventDefault();
      const deferred = event as Event & {
        prompt: () => Promise<void>;
        userChoice?: Promise<{ outcome: string }>;
      };
      setInstallEvent({
        prompt: async () => {
          await deferred.prompt();
          const choice = await deferred.userChoice;
          if (choice?.outcome === "accepted") {
            setInstalled(true);
          }
          setInstallEvent(null);
        },
      });
    }

    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onInstalled);

    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (installed || !installEvent) {
    return null;
  }

  return (
    <div className="fixed inset-x-3 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-40 mx-auto max-w-md rounded-2xl border border-border bg-card/95 p-3 shadow-lg backdrop-blur md:bottom-4">
      <p className="text-sm leading-5">
        Instale o LINGVYA na tela inicial para abrir como app. A gravação em segundo plano no iPhone
        não é garantida.
      </p>
      <div className="mt-2 flex gap-2">
        <Button type="button" size="sm" onClick={() => void installEvent.prompt()}>
          Instalar
        </Button>
        <Button type="button" size="sm" variant="outline" onClick={() => setInstallEvent(null)}>
          Agora não
        </Button>
      </div>
    </div>
  );
}

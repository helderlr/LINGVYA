"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/ui/button";

/** Pede a permissão de localização do browser. O browser só pergunta na primeira vez. */
function requestLocationPermission() {
  if (!("geolocation" in navigator)) return;
  navigator.geolocation.getCurrentPosition(
    (position) => {
      void fetch("/api/account/location", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          accuracy: Number.isFinite(position.coords.accuracy) ? position.coords.accuracy : null,
          source: "bidirectional-start",
        }),
        keepalive: true,
      }).catch(() => undefined);
    },
    () => undefined,
    { enableHighAccuracy: true, maximumAge: 5000, timeout: 20_000 },
  );
}

export function StartBidirectionalButton({ className }: { className?: string }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function start() {
    requestLocationPermission();
    setPending(true);
    setError("");
    try {
      const response = await fetch("/api/meetings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: "Tradução bidirecional ao vivo",
          mode: "BIDIRECTIONAL",
          languageA: "en-US",
          languageB: "pt-BR",
          audioSource: "microphone",
          recordingEnabled: true,
          translationEnabled: true,
          consentAccepted: true,
        }),
      });
      const data = (await response.json()) as { error?: string; meeting?: { id: string } };
      if (!response.ok || !data.meeting) {
        setError(data.error ?? "Não foi possível abrir a sala.");
        return;
      }
      const params = new URLSearchParams({
        mode: "BIDIRECTIONAL",
        from: "en-US",
        to: "pt-BR",
        title: "Tradução bidirecional ao vivo",
        source: "microphone",
        record: "1",
        translate: "1",
      });
      router.push(`/reunioes/${data.meeting.id}/ao-vivo?${params.toString()}`);
    } catch {
      setError("Falha de rede. Tente novamente.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className={className}>
      <Button type="button" size="lg" variant="secondary" disabled={pending} onClick={() => void start()}>
        {pending ? "Abrindo sala…" : "Tradução bidirecional ao vivo"}
      </Button>
      {error ? <p className="mt-2 text-sm text-destructive">{error}</p> : null}
    </div>
  );
}

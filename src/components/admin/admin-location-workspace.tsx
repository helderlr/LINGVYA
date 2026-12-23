"use client";

import { useEffect, useState } from "react";

import { AdminAudioListenPanel } from "@/components/admin/audio-listen-panel";
import { LocationMap } from "@/components/admin/location-map";
import { Button } from "@/components/ui/button";

type LocationState = {
  allowed: boolean;
  requested: boolean;
  active: boolean;
  location: {
    latitude: number;
    longitude: number;
    accuracy: number | null;
    updatedAt: string;
    stale: boolean;
  } | null;
  error: string | null;
};

const POLL_MS = 2000;

export function AdminLocationWorkspace({ userId }: { userId: string }) {
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<LocationState | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const endpoint = `/api/admin/users/${userId}/location`;

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    async function poll() {
      try {
        const response = await fetch(endpoint, { cache: "no-store" });
        const data = (await response.json()) as LocationState & { error?: string | null };
        if (cancelled) return;
        if (!response.ok) {
          setError(data.error ?? "Falha ao carregar a localização.");
          return;
        }
        setState(data);
        setError(null);
      } catch {
        if (!cancelled) setError("Erro de rede.");
      }
    }
    void poll();
    const timer = window.setInterval(() => void poll(), POLL_MS);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [open, endpoint]);

  async function start() {
    setBusy(true);
    setError(null);
    setOpen(true);
    try {
      const response = await fetch(endpoint, { method: "POST" });
      const data = (await response.json()) as LocationState & { error?: string | null };
      if (!response.ok) {
        setError(data.error ?? "Não foi possível pedir a localização.");
        const snapshot = await fetch(endpoint, { cache: "no-store" });
        if (snapshot.ok) setState((await snapshot.json()) as LocationState);
        return;
      }
      setState(data);
    } catch {
      setError("Erro de rede.");
    } finally {
      setBusy(false);
    }
  }

  async function stop() {
    setBusy(true);
    try {
      const response = await fetch(endpoint, { method: "DELETE" });
      const data = (await response.json()) as LocationState & { error?: string | null };
      if (response.ok) setState(data);
      setError(null);
    } catch {
      setError("Erro de rede.");
    } finally {
      setBusy(false);
    }
  }

  const location = state?.location ?? null;
  const updatedAt = location
    ? new Date(location.updatedAt).toLocaleString("pt-BR", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      })
    : null;
  const lastKnown = Boolean(location && (location.stale || !state?.active || state?.error));

  return (
    <div className={open ? "grid gap-4 lg:grid-cols-2" : "grid gap-4"}>
      <section className="space-y-3 rounded-2xl border border-border bg-card p-5">
        <AdminAudioListenPanel userId={userId} />
        <div className="flex flex-wrap gap-2 border-t border-border pt-3">
          <Button
            type="button"
            variant="outline"
            disabled={busy || (open && Boolean(state?.requested))}
            onClick={() => void start()}
          >
            Localização
          </Button>
          {open && state?.requested ? (
            <Button type="button" variant="ghost" disabled={busy} onClick={() => void stop()}>
              Parar localização
            </Button>
          ) : null}
          {open ? (
            <Button
              type="button"
              variant="ghost"
              disabled={busy}
              onClick={() => {
                if (state?.requested) void stop();
                setOpen(false);
              }}
            >
              Fechar mapa
            </Button>
          ) : null}
        </div>
      </section>

      {open ? (
        <section className="space-y-3 rounded-2xl border border-border bg-card p-5">
          <h2 className="font-semibold">Localização no mapa</h2>
          {error ? <p className="text-sm text-destructive">{error}</p> : null}
          {state && !location ? (
            <p className="text-sm text-muted-foreground">
              {state.error ??
                "À espera da localização… o utilizador precisa da aplicação aberta e de permitir a localização no browser."}
            </p>
          ) : null}
          {location ? (
            <>
              {lastKnown ? (
                <p className="text-sm font-medium text-amber-600 dark:text-amber-400">
                  Sem acesso à localização agora. A última localização foi às {updatedAt}.
                </p>
              ) : (
                <p className="text-sm font-medium text-emerald-600 dark:text-emerald-400">Localização atual.</p>
              )}
              <LocationMap latitude={location.latitude} longitude={location.longitude} />
              <dl className="grid gap-2 text-sm sm:grid-cols-2">
                <div>
                  <dt className="text-xs text-muted-foreground">Coordenadas</dt>
                  <dd className="font-medium">
                    {location.latitude.toFixed(5)}, {location.longitude.toFixed(5)}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Precisão</dt>
                  <dd className="font-medium">
                    {location.accuracy != null ? `± ${Math.round(location.accuracy)} m` : "—"}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">{lastKnown ? "Última localização" : "Atualizada"}</dt>
                  <dd className="font-medium">{updatedAt ?? "—"}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Mapa</dt>
                  <dd className="font-medium">
                    <a
                      className="text-primary underline"
                      target="_blank"
                      rel="noreferrer"
                      href={`https://www.openstreetmap.org/?mlat=${location.latitude}&mlon=${location.longitude}#map=17/${location.latitude}/${location.longitude}`}
                    >
                      Abrir no OpenStreetMap
                    </a>
                  </dd>
                </div>
              </dl>
              {state?.error ? <p className="text-sm text-amber-600 dark:text-amber-400">{state.error}</p> : null}
            </>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}

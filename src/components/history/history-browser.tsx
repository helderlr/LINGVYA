"use client";

import { useCallback, useEffect, useState } from "react";

import { MeetingList } from "@/components/history/meeting-list";
import { LanguageSelect } from "@/components/meeting/language-select";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import type { MeetingListStatus, MeetingView, TranslationMode } from "@/types/meeting";

export function HistoryBrowser({ meetings: initialMeetings }: { meetings: MeetingView[] }) {
  const [meetings, setMeetings] = useState(initialMeetings);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<"all" | MeetingListStatus>("all");
  const [mode, setMode] = useState<"all" | TranslationMode>("all");
  const [language, setLanguage] = useState("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const applyFilters = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (query.trim()) params.set("q", query.trim());
      if (status !== "all") params.set("status", status);
      if (mode !== "all") params.set("mode", mode);
      if (language !== "all") params.set("language", language);
      if (from) params.set("from", new Date(`${from}T00:00:00`).toISOString());
      if (to) params.set("to", new Date(`${to}T23:59:59`).toISOString());
      params.set("limit", "100");

      const response = await fetch(`/api/meetings?${params.toString()}`);
      const data = (await response.json()) as { meetings?: MeetingView[]; error?: string };
      if (!response.ok || !data.meetings) {
        throw new Error(data.error ?? "Falha ao filtrar o histórico.");
      }
      setMeetings(data.meetings);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Falha ao filtrar.");
    } finally {
      setLoading(false);
    }
  }, [from, language, mode, query, status, to]);

  useEffect(() => {
    const timer = window.setTimeout(() => setMeetings(initialMeetings), 0);
    return () => window.clearTimeout(timer);
  }, [initialMeetings]);

  useEffect(() => {
    let cancelled = false;
    void fetch("/api/meetings?limit=100")
      .then(async (response) => {
        const data = (await response.json()) as { meetings?: MeetingView[] };
        if (!cancelled && response.ok && data.meetings) {
          setMeetings(data.meetings);
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Filtros no servidor: título/transcrição, status, modo, idioma e intervalo de datas.
      </p>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <div className="space-y-2 sm:col-span-2 lg:col-span-1">
          <Label htmlFor="history-query">Buscar (título ou transcrição)</Label>
          <Input
            id="history-query"
            value={query}
            placeholder="Ex.: fornecedor"
            onChange={(event) => setQuery(event.target.value)}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="history-status">Status</Label>
          <NativeSelect
            id="history-status"
            value={status}
            onChange={(event) => setStatus(event.target.value as "all" | MeetingListStatus)}
          >
            <option value="all">Todos</option>
            <option value="recording">Gravando</option>
            <option value="paused">Pausada</option>
            <option value="completed">Concluída</option>
            <option value="failed">Falhou</option>
          </NativeSelect>
        </div>
        <div className="space-y-2">
          <Label htmlFor="history-mode">Modo</Label>
          <NativeSelect
            id="history-mode"
            value={mode}
            onChange={(event) => setMode(event.target.value as "all" | TranslationMode)}
          >
            <option value="all">Todos</option>
            <option value="FIXED">Idiomas fixos</option>
            <option value="BIDIRECTIONAL">Bidirecional</option>
          </NativeSelect>
        </div>
        <div className="space-y-2">
          <Label htmlFor="history-language">Idioma</Label>
          <LanguageSelect
            id="history-language"
            title="Idioma"
            value={language}
            allowAll
            onChange={setLanguage}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="history-from">De</Label>
          <Input
            id="history-from"
            type="date"
            value={from}
            onChange={(event) => setFrom(event.target.value)}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="history-to">Até</Label>
          <Input
            id="history-to"
            type="date"
            value={to}
            onChange={(event) => setTo(event.target.value)}
          />
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="button" disabled={loading} onClick={() => void applyFilters()}>
          {loading ? "Filtrando…" : "Aplicar filtros"}
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={loading}
          onClick={() => {
            setQuery("");
            setStatus("all");
            setMode("all");
            setLanguage("all");
            setFrom("");
            setTo("");
            setMeetings(initialMeetings);
            setError(null);
          }}
        >
          Limpar
        </Button>
      </div>
      {error ? (
        <p role="alert" className="rounded-2xl bg-destructive/10 px-4 py-3 text-sm">
          {error}
        </p>
      ) : null}
      <MeetingList meetings={meetings} />
    </div>
  );
}

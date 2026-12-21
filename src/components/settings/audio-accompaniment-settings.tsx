"use client";

import { useEffect, useState } from "react";

import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";

export function AudioAccompanimentSettings({ initialAllowed }: { initialAllowed: boolean }) {
  const [allowed, setAllowed] = useState(initialAllowed);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    setAllowed(initialAllowed);
  }, [initialAllowed]);

  async function save(next: boolean) {
    setBusy(true);
    setMsg(null);
    setAllowed(next);
    try {
      const response = await fetch("/api/account/audio-accompaniment", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ allowed: next }),
      });
      const data = (await response.json()) as { error?: string; allowed?: boolean };
      if (!response.ok) {
        setAllowed(!next);
        setMsg(data.error ?? "Não foi possível guardar.");
        return;
      }
      setAllowed(Boolean(data.allowed));
      setMsg(next ? "Autorização ativa." : "Autorização desligada. Sessões de acompanhamento encerradas.");
    } catch {
      setAllowed(!next);
      setMsg("Erro de rede.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="space-y-3 rounded-2xl border border-border bg-card p-5">
      <h2 className="text-base font-semibold">Acompanhamento de áudio (admin)</h2>
      <p className="text-sm leading-6 text-muted-foreground">
        Se estiver ligado, o administrador pode ouvir o áudio quando quiser, na sala ou fora dela, enquanto
        a aplicação estiver aberta. O aviso com Bloquear áudio aparece só na primeira utilização. Depois,
        desligue esta autorização para impedir novas escutas.
      </p>
      <div className="flex items-center justify-between gap-4">
        <Label htmlFor="audio-accompaniment">Permitir acompanhamento de áudio</Label>
        <Switch
          id="audio-accompaniment"
          checked={allowed}
          disabled={busy}
          onCheckedChange={(value) => void save(value)}
        />
      </div>
      {msg ? <p className="text-sm text-muted-foreground">{msg}</p> : null}
    </section>
  );
}

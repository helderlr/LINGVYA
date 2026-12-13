"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function FxForm() {
  const router = useRouter();
  const [usdBrl, setUsdBrl] = useState("5");
  const [source, setSource] = useState("manual");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    setBusy(true);
    setError(null);
    const response = await fetch("/api/admin/fx", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ usdBrl: Number(usdBrl), source }),
    });
    const data = (await response.json()) as { error?: string };
    setBusy(false);
    if (!response.ok) {
      setError(data.error ?? "Falha ao gravar cotação.");
      return;
    }
    router.refresh();
  }

  return (
    <form
      className="space-y-3"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <Label htmlFor="usdBrl">Cotação USD/BRL</Label>
          <Input id="usdBrl" type="number" step="0.000001" min="0.000001" value={usdBrl} onChange={(e) => setUsdBrl(e.target.value)} />
        </div>
        <div className="space-y-1">
          <Label htmlFor="source">Origem</Label>
          <Input id="source" value={source} onChange={(e) => setSource(e.target.value)} />
        </div>
      </div>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      <Button type="submit" disabled={busy}>
        {busy ? "A gravar…" : "Atualizar cotação"}
      </Button>
    </form>
  );
}

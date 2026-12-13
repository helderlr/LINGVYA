"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/ui/button";

export function ProviderActions({ code, active }: { code: string; active: boolean }) {
  const router = useRouter();
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function test() {
    setBusy(true);
    setMsg(null);
    const response = await fetch(`/api/admin/providers/${code}/test`, { method: "POST" });
    const data = (await response.json()) as { ok?: boolean; message?: string; latencyMs?: number; error?: string };
    setBusy(false);
    setMsg(data.message ?? data.error ?? (data.ok ? "Ok" : "Falha"));
    router.refresh();
  }

  async function toggle() {
    setBusy(true);
    await fetch(`/api/admin/providers/${code}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ active: !active }),
    });
    setBusy(false);
    router.refresh();
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button type="button" size="sm" variant="secondary" disabled={busy} onClick={() => void test()}>
        Testar conexão
      </Button>
      <Button type="button" size="sm" variant={active ? "outline" : "default"} disabled={busy} onClick={() => void toggle()}>
        {active ? "Desativar" : "Ativar"}
      </Button>
      {msg ? <p className="w-full text-xs text-muted-foreground">{msg}</p> : null}
    </div>
  );
}

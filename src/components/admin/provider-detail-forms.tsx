"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function ProviderConfigForm({
  code,
  model,
  priority,
}: {
  code: string;
  model: string;
  priority: number;
}) {
  const router = useRouter();
  const [localModel, setLocalModel] = useState(model);
  const [localPriority, setLocalPriority] = useState(String(priority));

  async function save() {
    await fetch(`/api/admin/providers/${code}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ model: localModel, priority: Number(localPriority) }),
    });
    router.refresh();
  }

  return (
    <form
      className="grid gap-3 sm:grid-cols-2"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <div className="space-y-1">
        <Label htmlFor="model">Modelo</Label>
        <Input id="model" value={localModel} onChange={(e) => setLocalModel(e.target.value)} />
      </div>
      <div className="space-y-1">
        <Label htmlFor="priority">Prioridade (menor = primeiro no fallback)</Label>
        <Input id="priority" type="number" value={localPriority} onChange={(e) => setLocalPriority(e.target.value)} />
      </div>
      <Button type="submit" className="sm:col-span-2">
        Guardar parâmetros
      </Button>
    </form>
  );
}

export function CredentialForm({ code, mask }: { code: string; mask: string | null }) {
  const router = useRouter();
  const [secret, setSecret] = useState("");
  const [msg, setMsg] = useState<string | null>(null);

  async function save() {
    const response = await fetch(`/api/admin/providers/${code}/credentials`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ secret }),
    });
    const data = (await response.json()) as { error?: string };
    setMsg(response.ok ? "Credencial atualizada (mascarada)." : data.error ?? "Falha");
    setSecret("");
    router.refresh();
  }

  return (
    <form
      className="space-y-3"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <p className="text-sm text-muted-foreground">Valor atual: {mask ?? "nenhuma chave guardada"}</p>
      <Label htmlFor="secret">Nova chave (nunca é devolvida completa)</Label>
      <Input
        id="secret"
        type="password"
        autoComplete="off"
        value={secret}
        onChange={(e) => setSecret(e.target.value)}
        placeholder="colar chave"
      />
      <Button type="submit" disabled={secret.length < 8}>
        Atualizar credencial
      </Button>
      {msg ? <p className="text-sm">{msg}</p> : null}
    </form>
  );
}

export function PriceForm({ code }: { code: string }) {
  const router = useRouter();
  const [serviceModel, setServiceModel] = useState("");
  const [unit, setUnit] = useState("AUDIO_MINUTE");
  const [priceUsd, setPriceUsd] = useState("");
  const [extraUsd, setExtraUsd] = useState("0");
  const [marginPct, setMarginPct] = useState("0");
  const [validFrom, setValidFrom] = useState(new Date().toISOString().slice(0, 16));
  const [validTo, setValidTo] = useState("");
  const [notes, setNotes] = useState("");

  async function save() {
    await fetch(`/api/admin/providers/${code}/prices`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        serviceModel,
        unit,
        priceUsd: Number(priceUsd),
        extraUsd: Number(extraUsd),
        marginPct: Number(marginPct),
        validFrom: new Date(validFrom).toISOString(),
        validTo: validTo ? new Date(validTo).toISOString() : null,
        notes,
        active: true,
      }),
    });
    router.refresh();
  }

  return (
    <form
      className="grid gap-3 sm:grid-cols-2"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <div className="space-y-1">
        <Label>Serviço/modelo</Label>
        <Input value={serviceModel} onChange={(e) => setServiceModel(e.target.value)} required />
      </div>
      <div className="space-y-1">
        <Label>Unidade</Label>
        <select
          className="h-10 w-full rounded-md border border-input bg-background px-3"
          value={unit}
          onChange={(e) => setUnit(e.target.value)}
        >
          <option value="AUDIO_MINUTE">minuto de áudio</option>
          <option value="MINUTE">minuto</option>
          <option value="HOUR">hora</option>
          <option value="INFRA_HOUR">hora de infra (Moonshine/local)</option>
          <option value="REQUEST">requisição</option>
          <option value="TOKEN">token</option>
          <option value="SECOND">segundo</option>
        </select>
      </div>
      <div className="space-y-1">
        <Label>Preço USD</Label>
        <Input type="number" step="0.00000001" min="0" value={priceUsd} onChange={(e) => setPriceUsd(e.target.value)} required />
      </div>
      <div className="space-y-1">
        <Label>Custos adicionais USD</Label>
        <Input type="number" step="0.00000001" min="0" value={extraUsd} onChange={(e) => setExtraUsd(e.target.value)} />
      </div>
      <div className="space-y-1">
        <Label>Margem %</Label>
        <Input type="number" step="0.01" min="0" value={marginPct} onChange={(e) => setMarginPct(e.target.value)} />
      </div>
      <div className="space-y-1">
        <Label>Válido de</Label>
        <Input type="datetime-local" value={validFrom} onChange={(e) => setValidFrom(e.target.value)} />
      </div>
      <div className="space-y-1">
        <Label>Válido até (opcional)</Label>
        <Input type="datetime-local" value={validTo} onChange={(e) => setValidTo(e.target.value)} />
      </div>
      <div className="space-y-1 sm:col-span-2">
        <Label>Notas</Label>
        <Input value={notes} onChange={(e) => setNotes(e.target.value)} />
      </div>
      <Button type="submit" className="sm:col-span-2">
        Adicionar preço
      </Button>
    </form>
  );
}

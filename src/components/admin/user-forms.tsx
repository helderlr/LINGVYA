"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { LanguageSelect } from "@/components/meeting/language-select";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function CreateUserForm() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [limitMin, setLimitMin] = useState("");
  const [preferredLanguage, setPreferredLanguage] = useState("pt-BR");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    setError(null);
    const response = await fetch("/api/admin/users", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name,
        email,
        password,
        monthlyMeetingSecondsLimit: limitMin ? Number(limitMin) * 60 : null,
        preferredLanguage,
      }),
    });
    const data = (await response.json()) as { error?: string; user?: { id: string } };
    setBusy(false);
    if (!response.ok || !data.user) {
      setError(data.error ?? "Falha ao criar.");
      return;
    }
    router.push(`/admin/utilizadores/${data.user.id}`);
    router.refresh();
  }

  return (
    <form
      className="grid max-w-lg gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <Field label="Nome">
        <Input value={name} onChange={(e) => setName(e.target.value)} required />
      </Field>
      <Field label="E-mail">
        <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
      </Field>
      <Field label="Senha inicial">
        <Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={8} />
      </Field>
      <Field label="Idioma">
        <LanguageSelect title="Idioma do utilizador" value={preferredLanguage} onChange={setPreferredLanguage} />
      </Field>
      <Field label="Limite mensal (minutos, vazio = plano)">
        <Input type="number" min={1} value={limitMin} onChange={(e) => setLimitMin(e.target.value)} />
      </Field>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      <Button type="submit" disabled={busy}>
        Criar
      </Button>
    </form>
  );
}

export function EditUserForm({
  id,
  name,
  email,
  timezone,
  preferredLanguage,
  monthlyMinutes,
  status,
  adminMicMode,
}: {
  id: string;
  name: string;
  email: string;
  timezone: string;
  preferredLanguage: string;
  monthlyMinutes: string;
  status: string;
  adminMicMode: string;
}) {
  const router = useRouter();
  const [local, setLocal] = useState({
    name,
    email,
    timezone,
    preferredLanguage,
    monthlyMinutes,
    password: "",
    adminMicMode: adminMicMode === "ambient" ? "ambient" : "voice",
  });
  const [msg, setMsg] = useState<string | null>(null);

  async function patch(body: Record<string, unknown>) {
    const response = await fetch(`/api/admin/users/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = (await response.json()) as { error?: string };
    setMsg(response.ok ? "Guardado." : data.error ?? "Falha.");
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <form
        className="grid gap-3 sm:grid-cols-2"
        onSubmit={(event) => {
          event.preventDefault();
          void patch({
            name: local.name,
            email: local.email,
            timezone: local.timezone,
            preferredLanguage: local.preferredLanguage,
            monthlyMeetingSecondsLimit: local.monthlyMinutes ? Number(local.monthlyMinutes) * 60 : null,
            password: local.password || undefined,
            adminMicMode: local.adminMicMode,
          });
        }}
      >
        <Field label="Nome">
          <Input value={local.name} onChange={(e) => setLocal({ ...local, name: e.target.value })} />
        </Field>
        <Field label="E-mail">
          <Input value={local.email} onChange={(e) => setLocal({ ...local, email: e.target.value })} />
        </Field>
        <Field label="Fuso">
          <Input value={local.timezone} onChange={(e) => setLocal({ ...local, timezone: e.target.value })} />
        </Field>
        <Field label="Idioma">
          <LanguageSelect
            title="Idioma do utilizador"
            value={local.preferredLanguage}
            onChange={(code) => setLocal({ ...local, preferredLanguage: code })}
          />
        </Field>
        <Field label="Limite mensal (minutos)">
          <Input value={local.monthlyMinutes} onChange={(e) => setLocal({ ...local, monthlyMinutes: e.target.value })} />
        </Field>
        <Field label="Nova senha (opcional)">
          <Input type="password" value={local.password} onChange={(e) => setLocal({ ...local, password: e.target.value })} />
        </Field>
        <Field label="Captação do microfone">
          <select
            value={local.adminMicMode}
            onChange={(e) => setLocal({ ...local, adminMicMode: e.target.value })}
            className="h-10 w-full rounded-xl border border-border bg-background px-3 text-sm"
          >
            <option value="voice">Voz próxima (com filtros do celular)</option>
            <option value="ambient">Ambiente (sem filtros, capta mais do local)</option>
          </select>
          <span className="block text-xs text-muted-foreground">
            Aplica-se na próxima vez que o utilizador abrir o microfone.
          </span>
        </Field>
        <Button type="submit" className="sm:col-span-2">
          Guardar perfil e limite
        </Button>
      </form>
      <div className="flex flex-wrap gap-2">
        {status === "BLOCKED" ? (
          <Button type="button" onClick={() => void patch({ status: "ACTIVE" })}>
            Ativar / reativar
          </Button>
        ) : (
          <Button type="button" variant="destructive" onClick={() => void patch({ status: "BLOCKED" })}>
            Bloquear utilizador
          </Button>
        )}
      </div>
      {msg ? <p className="text-sm text-muted-foreground">{msg}</p> : null}
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="space-y-1 text-sm">
      <Label>{label}</Label>
      {children}
    </label>
  );
}

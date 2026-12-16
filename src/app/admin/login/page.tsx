"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

function AdminLoginForm() {
  const router = useRouter();
  const search = useSearchParams();
  const [password, setPassword] = useState("");
  const [error, setError] = useState(
    search.get("erro") === "config" ? "Defina ADMIN_PASSWORD no servidor." : "",
  );
  const [pending, setPending] = useState(false);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setPending(true);
    setError("");
    try {
      const response = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ password }),
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) {
        setError(data.error ?? "Não foi possível entrar.");
        return;
      }
      router.push("/admin");
      router.refresh();
    } catch {
      setError("Erro de rede.");
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center px-4 py-10">
      <form onSubmit={onSubmit} className="w-full space-y-5 rounded-2xl border border-border bg-card p-6">
        <div>
          <p className="text-sm font-medium text-primary">Administração</p>
          <h1 className="font-serif text-3xl tracking-tight">Acesso restrito</h1>
          <p className="mt-2 text-sm text-muted-foreground">Senha definida em ADMIN_PASSWORD no servidor.</p>
        </div>
        <div className="space-y-2">
          <Label htmlFor="admin-password">Senha do painel</Label>
          <Input
            id="admin-password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            required
            disabled={pending}
          />
        </div>
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : null}
        <Button type="submit" className="w-full" disabled={pending}>
          {pending ? "A entrar…" : "Entrar"}
        </Button>
        <Link href="/" className="block text-center text-sm text-primary underline-offset-4 hover:underline">
          ← Voltar à app
        </Link>
      </form>
    </main>
  );
}

export default function AdminLoginPage() {
  return (
    <Suspense fallback={<p className="p-8 text-sm text-muted-foreground">A carregar…</p>}>
      <AdminLoginForm />
    </Suspense>
  );
}

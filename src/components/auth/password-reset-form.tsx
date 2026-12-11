"use client";

import Link from "next/link";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function PasswordResetForm() {
  const [email, setEmail] = useState("");
  const [token, setToken] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [devToken, setDevToken] = useState("");
  const [pending, setPending] = useState(false);
  const [step, setStep] = useState<"request" | "confirm">("request");

  async function requestReset(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setMessage("");
    setDevToken("");

    try {
      const response = await fetch("/api/auth/password-reset/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = (await response.json()) as {
        error?: string;
        message?: string;
        resetTokenForDev?: string;
      };

      if (!response.ok) {
        setMessage(data.error ?? "Não foi possível solicitar a recuperação.");
        return;
      }

      setMessage(data.message ?? "Solicitação registrada.");
      if (data.resetTokenForDev) {
        setDevToken(data.resetTokenForDev);
        setToken(data.resetTokenForDev);
        setStep("confirm");
      }
    } catch {
      setMessage("Falha de rede. Tente novamente.");
    } finally {
      setPending(false);
    }
  }

  async function confirmReset(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setMessage("");

    try {
      const response = await fetch("/api/auth/password-reset/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, password }),
      });
      const data = (await response.json()) as { error?: string };

      if (!response.ok) {
        setMessage(data.error ?? "Não foi possível redefinir a senha.");
        return;
      }

      setMessage("Senha atualizada. Você já pode entrar.");
      setStep("request");
      setPassword("");
      setToken("");
    } catch {
      setMessage("Falha de rede. Tente novamente.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <h1 className="text-3xl font-semibold tracking-tight">Recuperar senha</h1>
        <p className="text-sm leading-6 text-muted-foreground">
          O envio de e-mail ainda não está ligado. Em desenvolvimento, o token de teste pode aparecer abaixo
          após a solicitação.
        </p>
      </div>

      {step === "request" ? (
        <form onSubmit={requestReset} className="space-y-5" noValidate>
          <div className="space-y-2">
            <Label htmlFor="email">E-mail</Label>
            <Input
              id="email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              disabled={pending}
            />
          </div>
          <Button type="submit" size="lg" className="w-full" disabled={pending}>
            {pending ? "Enviando…" : "Solicitar recuperação"}
          </Button>
        </form>
      ) : (
        <form onSubmit={confirmReset} className="space-y-5" noValidate>
          <div className="space-y-2">
            <Label htmlFor="token">Token</Label>
            <Input
              id="token"
              value={token}
              onChange={(event) => setToken(event.target.value)}
              disabled={pending}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="password">Nova senha</Label>
            <Input
              id="password"
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              disabled={pending}
            />
          </div>
          <Button type="submit" size="lg" className="w-full" disabled={pending}>
            {pending ? "Salvando…" : "Definir nova senha"}
          </Button>
          <Button type="button" variant="outline" className="w-full" onClick={() => setStep("request")}>
            Voltar
          </Button>
        </form>
      )}

      {devToken ? (
        <p className="rounded-2xl border border-warning/40 bg-warning/20 px-4 py-3 text-sm leading-6">
          Token de desenvolvimento (não use em produção): {devToken}
        </p>
      ) : null}

      {message ? (
        <p role="status" className="text-sm text-muted-foreground">
          {message}
        </p>
      ) : null}

      <p className="text-sm">
        <Link href="/login" className="text-primary underline-offset-4 hover:underline">
          Voltar para entrar
        </Link>
      </p>
    </div>
  );
}

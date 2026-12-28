import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";

import { prisma } from "@/lib/db";

export default function AdminDashboardPage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">A carregar dashboard…</p>}>
      <AdminDashboardStats />
    </Suspense>
  );
}

async function AdminDashboardStats() {
  await connection();
  const start = new Date();
  start.setDate(start.getDate() - 30);
  const [users, blocked, meetings, spent, providers, sessions] = await Promise.all([
    prisma.user.count(),
    prisma.user.count({ where: { status: "BLOCKED" } }),
    prisma.meeting.count(),
    prisma.costRecord.aggregate({
      where: { occurredAt: { gte: start } },
      _sum: { usdAmount: true, brlAmount: true },
    }),
    prisma.aiProviderConfig.count({ where: { active: true } }),
    prisma.session.count({ where: { expiresAt: { gt: new Date() } } }),
  ]);

  const cards = [
    { href: "/admin/utilizadores", label: "Utilizadores", value: String(users) },
    { href: "/admin/utilizadores", label: "Bloqueados", value: String(blocked) },
    { href: "/admin/custos", label: "Reuniões", value: String(meetings) },
    { href: "/admin/custos", label: "Gasto 30d USD", value: Number(spent._sum.usdAmount ?? 0).toFixed(4) },
    { href: "/admin/provedores", label: "Provedores ativos", value: String(providers) },
    { href: "/admin/openai", label: "OpenAI", value: "Gasto e limite" },
    { href: "/admin/configuracoes", label: "Sessões ativas", value: String(sessions) },
  ];

  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm font-medium text-primary">Dashboard</p>
        <h1 className="font-serif text-4xl tracking-tight">Administração</h1>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {cards.map((card) => (
          <Link key={card.label} href={card.href} className="rounded-2xl border border-border bg-card p-5">
            <p className="text-xs text-muted-foreground">{card.label}</p>
            <p className="mt-1 text-2xl font-semibold">{card.value}</p>
          </Link>
        ))}
      </div>
    </div>
  );
}

import { requireAdminApi } from "@/lib/admin/guard";
import { prisma } from "@/lib/db";
import { jsonOk } from "@/lib/http";

export async function GET() {
  const admin = await requireAdminApi();
  if (admin instanceof Response) return admin;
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

  return jsonOk({
    users,
    blocked,
    meetings,
    spentUsd: Number(spent._sum.usdAmount ?? 0),
    spentBrl: Number(spent._sum.brlAmount ?? 0),
    activeProviders: providers,
    activeSessions: sessions,
  });
}

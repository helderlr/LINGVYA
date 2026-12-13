import { prisma } from "@/lib/db";

function weekday(date: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", { weekday: "short", timeZone }).format(date);
  const map: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  return map[parts] ?? date.getUTCDay();
}

export async function evaluateSchedules(now = new Date()) {
  const schedules = await prisma.usageSchedule.findMany({ where: { active: true } });
  const alerts: { scheduleId: string; name: string; message: string; interrupt: boolean }[] = [];

  for (const schedule of schedules) {
    const inWindow = now >= schedule.startsAt && now <= schedule.endsAt;
    if (schedule.recurrence === "WEEKLY") {
      const days = Array.isArray(schedule.weekdays) ? (schedule.weekdays as number[]) : [];
      if (!days.includes(weekday(now, schedule.timezone))) {
        continue;
      }
    } else if (!inWindow) {
      continue;
    }

    if (!schedule.budgetUsd) {
      continue;
    }

    const spent = await prisma.costRecord.aggregate({
      where: {
        userId: schedule.userId ?? undefined,
        occurredAt: { gte: schedule.startsAt, lte: schedule.endsAt },
      },
      _sum: { usdAmount: true },
    });
    const used = Number(spent._sum.usdAmount ?? 0);
    const budget = Number(schedule.budgetUsd);
    const percents = Array.isArray(schedule.notifyPercents)
      ? (schedule.notifyPercents as number[])
      : [80, 100];
    const pct = budget > 0 ? (used / budget) * 100 : 0;
    const hit = percents.filter((p) => pct >= p).sort((a, b) => b - a)[0];
    if (hit) {
      alerts.push({
        scheduleId: schedule.id,
        name: schedule.name,
        message: `Consumo ${pct.toFixed(1)}% do orçamento (USD ${used.toFixed(4)} / ${budget}).`,
        interrupt: pct >= 100,
      });
    }
  }

  return alerts;
}

export async function shouldInterruptUser(userId: string) {
  const alerts = await evaluateSchedules();
  const mine = alerts.filter((item) => item.interrupt);
  if (mine.length === 0) {
    return { interrupt: false as const };
  }
  const schedules = await prisma.usageSchedule.findMany({
    where: { id: { in: mine.map((a) => a.scheduleId) }, userId },
  });
  if (schedules.length === 0) {
    const global = await prisma.usageSchedule.findMany({
      where: { id: { in: mine.map((a) => a.scheduleId) }, userId: null },
    });
    if (global.length === 0) {
      return { interrupt: false as const };
    }
    return { interrupt: true as const, reason: mine[0]?.message };
  }
  return { interrupt: true as const, reason: mine[0]?.message };
}

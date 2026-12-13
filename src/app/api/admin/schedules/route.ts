import { z } from "zod";

import { requireAdminApi } from "@/lib/admin/guard";
import { prisma } from "@/lib/db";
import { jsonError, jsonOk } from "@/lib/http";
import { evaluateSchedules } from "@/lib/schedules/engine";

const schema = z.object({
  name: z.string().min(2).max(120),
  userId: z.string().nullable().optional(),
  startsAt: z.string(),
  endsAt: z.string(),
  timezone: z.string().min(1).max(80),
  maxDurationMin: z.number().int().positive().nullable().optional(),
  recurrence: z.enum(["ONCE", "WEEKLY"]),
  weekdays: z.array(z.number().int().min(0).max(6)).default([]),
  preferredProvider: z.string().nullable().optional(),
  budgetUsd: z.number().nonnegative().nullable().optional(),
  usageLimit: z.number().nonnegative().nullable().optional(),
  notifyPercents: z.array(z.number()).default([80, 100]),
  active: z.boolean().default(true),
});

export async function GET() {
  const admin = await requireAdminApi();
  if (admin instanceof Response) return admin;
  const schedules = await prisma.usageSchedule.findMany({
    include: { user: { select: { email: true, name: true } } },
    orderBy: { startsAt: "asc" },
  });
  const alerts = await evaluateSchedules();
  const users = await prisma.user.findMany({ select: { id: true, email: true, name: true }, take: 200 });
  return jsonOk({ schedules, alerts, users });
}

export async function POST(request: Request) {
  const admin = await requireAdminApi();
  if (admin instanceof Response) return admin;
  const parsed = schema.safeParse(await request.json());
  if (!parsed.success) {
    return jsonError(parsed.error.issues[0]?.message ?? "Inválido", 400);
  }
  const schedule = await prisma.usageSchedule.create({
    data: {
      ...parsed.data,
      startsAt: new Date(parsed.data.startsAt),
      endsAt: new Date(parsed.data.endsAt),
      userId: parsed.data.userId || null,
    },
  });
  return jsonOk({ schedule });
}

import { Prisma, type UserAccountStatus } from "@prisma/client";

import { writeAuditLog } from "@/lib/audit";
import { hashPassword } from "@/lib/crypto/password";
import { prisma } from "@/lib/db";
import { ensureUserEntitlement } from "@/lib/usage/service";

export async function listAdminUsers() {
  const users = await prisma.user.findMany({
    orderBy: { createdAt: "desc" },
    include: {
      _count: { select: { meetings: true, sessions: true } },
      entitlement: { include: { plan: true } },
    },
  });

  const spent = await prisma.costRecord.groupBy({
    by: ["userId"],
    _sum: { usdAmount: true },
  });
  const minutes = await prisma.meeting.groupBy({
    by: ["userId"],
    _sum: { durationSeconds: true },
  });
  const spentMap = new Map(spent.map((row) => [row.userId, Number(row._sum.usdAmount ?? 0)]));
  const minMap = new Map(minutes.map((row) => [row.userId, Number(row._sum.durationSeconds ?? 0) / 60]));

  const now = new Date();
  const activeSessions = await prisma.session.groupBy({
    by: ["userId"],
    where: { expiresAt: { gt: now } },
    _count: { _all: true },
  });
  const activeMap = new Map(activeSessions.map((row) => [row.userId, row._count._all]));

  return users.map((user) => {
    const activeCount = activeMap.get(user.id) ?? 0;
    return {
      id: user.id,
      name: user.name,
      email: user.email,
      status: user.status,
      timezone: user.timezone,
      preferredLanguage: user.preferredLanguage,
      adminAudioAccompanimentAllowed: user.adminAudioAccompanimentAllowed,
      createdAt: user.createdAt,
      lastAccessAt: user.lastAccessAt,
      meetingCount: user._count.meetings,
      sessionCount: user._count.sessions,
      activeSessionCount: activeCount,
      online: isUserOnline(user.lastAccessAt, activeCount > 0),
      minutesUsed: minMap.get(user.id) ?? 0,
      spentUsd: spentMap.get(user.id) ?? 0,
      monthlyMeetingSecondsLimit:
        user.monthlyMeetingSecondsLimit ?? user.entitlement?.plan.monthlyMeetingSecondsLimit ?? null,
      planName: user.entitlement?.plan.name ?? null,
    };
  });
}

export async function getAdminUser(id: string) {
  const user = await prisma.user.findUnique({
    where: { id },
    include: {
      entitlement: { include: { plan: true } },
      sessions: { orderBy: { createdAt: "desc" }, take: 20 },
      meetings: { orderBy: { createdAt: "desc" }, take: 30, select: {
        id: true,
        title: true,
        status: true,
        createdAt: true,
        durationSeconds: true,
        sourceMode: true,
      } },
      auditLogs: { orderBy: { createdAt: "desc" }, take: 30 },
    },
  });
  if (!user) {
    return null;
  }

  const [spent, minutes] = await Promise.all([
    prisma.costRecord.aggregate({ where: { userId: id }, _sum: { usdAmount: true, brlAmount: true } }),
    prisma.meeting.aggregate({ where: { userId: id }, _sum: { durationSeconds: true }, _count: true }),
  ]);

  const now = new Date();
  const { passwordHash: _omit, sessions, ...safe } = user;
  const mappedSessions = sessions.map((item) => ({
    id: item.id,
    createdAt: item.createdAt,
    expiresAt: item.expiresAt,
    userAgent: item.userAgent,
    active: item.expiresAt > now,
  }));
  const activeSessionCount = mappedSessions.filter((item) => item.active).length;
  return {
    ...safe,
    sessions: mappedSessions,
    activeSessionCount,
    online: isUserOnline(user.lastAccessAt, activeSessionCount > 0),
    spentUsd: Number(spent._sum.usdAmount ?? 0),
    spentBrl: Number(spent._sum.brlAmount ?? 0),
    minutesUsed: Number(minutes._sum.durationSeconds ?? 0) / 60,
    meetingCount: minutes._count,
    monthlyLimitSeconds: user.monthlyMeetingSecondsLimit ?? user.entitlement?.plan.monthlyMeetingSecondsLimit ?? null,
  };
}

export async function createAdminUser(input: {
  name: string;
  email: string;
  password: string;
  timezone?: string;
  preferredLanguage?: string;
  monthlyMeetingSecondsLimit?: number | null;
  actorId?: string | null;
}) {
  const passwordHash = await hashPassword(input.password);
  try {
    const user = await prisma.user.create({
      data: {
        name: input.name,
        email: input.email.toLowerCase().trim(),
        passwordHash,
        timezone: input.timezone || "America/Sao_Paulo",
        preferredLanguage: input.preferredLanguage || "pt-BR",
        monthlyMeetingSecondsLimit: input.monthlyMeetingSecondsLimit,
        status: "ACTIVE",
      },
    });
    await ensureUserEntitlement(user.id);
    await writeAuditLog({
      userId: input.actorId ?? null,
      action: "admin.user.create",
      metadata: { targetUserId: user.id, email: user.email },
    });
    return user;
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new Error("Já existe uma conta com este e-mail.");
    }
    throw error;
  }
}

export async function updateAdminUser(
  id: string,
  input: {
    name?: string;
    email?: string;
    timezone?: string;
    preferredLanguage?: string;
    monthlyMeetingSecondsLimit?: number | null;
    password?: string;
    adminMicMode?: "voice" | "ambient";
    adminTranslationVoice?: boolean;
    adminSpeechEnabled?: boolean;
    adminSpeechRate?: number;
    adminSpeechVoice?: "auto" | "male" | "female";
    actorId?: string | null;
  },
) {
  const data: Prisma.UserUpdateInput = {};
  if (input.adminMicMode) data.adminMicMode = input.adminMicMode;
  if (input.adminTranslationVoice !== undefined) data.adminTranslationVoice = input.adminTranslationVoice;
  if (input.adminSpeechEnabled !== undefined) data.adminSpeechEnabled = input.adminSpeechEnabled;
  if (input.adminSpeechRate !== undefined) data.adminSpeechRate = input.adminSpeechRate;
  if (input.adminSpeechVoice) data.adminSpeechVoice = input.adminSpeechVoice;
  if (input.name) data.name = input.name;
  if (input.email) data.email = input.email.toLowerCase().trim();
  if (input.timezone) data.timezone = input.timezone;
  if (input.preferredLanguage) data.preferredLanguage = input.preferredLanguage;
  if (input.monthlyMeetingSecondsLimit !== undefined) {
    data.monthlyMeetingSecondsLimit = input.monthlyMeetingSecondsLimit;
  }
  if (input.password) {
    data.passwordHash = await hashPassword(input.password);
  }
  const user = await prisma.user.update({ where: { id }, data });
  await writeAuditLog({
    userId: input.actorId ?? null,
    action: "admin.user.update",
    metadata: { targetUserId: id },
  });
  return user;
}

export async function setUserStatus(id: string, status: UserAccountStatus, actorId?: string | null) {
  const user = await prisma.user.update({ where: { id }, data: { status } });
  if (status === "BLOCKED") {
    await prisma.session.deleteMany({ where: { userId: id } });
  }
  await writeAuditLog({
    userId: actorId ?? null,
    action: status === "BLOCKED" ? "admin.user.block" : "admin.user.activate",
    metadata: { targetUserId: id, status },
  });
  return user;
}

const ONLINE_MS = 15 * 60 * 1000;

export function isUserOnline(lastAccessAt: Date | null | undefined, hasActiveSession: boolean): boolean {
  if (!hasActiveSession || !lastAccessAt) return false;
  return Date.now() - lastAccessAt.getTime() <= ONLINE_MS;
}

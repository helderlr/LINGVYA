import { Prisma, type UsageUnit } from "@prisma/client";

import { prisma } from "@/lib/db";
import { areUsageLimitsEnabled, BILLABLE_MEETING_RULE, defaultPlanCode } from "@/lib/usage/config";

export class UsageError extends Error {
  constructor(
    message: string,
    readonly code: "LIMIT_EXCEEDED" | "NOT_FOUND" | "VALIDATION",
  ) {
    super(message);
    this.name = "UsageError";
  }
}

export async function ensureDefaultPlans(): Promise<void> {
  await prisma.plan.upsert({
    where: { code: "internal_test" },
    update: { active: true, name: "Teste interno" },
    create: {
      id: "plan_internal_test",
      code: "internal_test",
      name: "Teste interno",
      monthlyMeetingSecondsLimit: null,
      monthlyAiTokensLimit: null,
      monthlyStorageBytesLimit: null,
      monthlyExportCountLimit: null,
      monthlyShareLinkLimit: null,
    },
  });
  await prisma.plan.upsert({
    where: { code: "free" },
    update: { active: true, name: "Gratuito (limites de teste)" },
    create: {
      id: "plan_free",
      code: "free",
      name: "Gratuito (limites de teste)",
      monthlyMeetingSecondsLimit: 36_000,
      monthlyAiTokensLimit: 500_000,
      monthlyStorageBytesLimit: BigInt(524_288_000),
      monthlyExportCountLimit: 100,
      monthlyShareLinkLimit: 50,
    },
  });
}

export function currentPeriodStart(now = new Date()): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 0, 0, 0, 0));
}

export async function ensureUserEntitlement(userId: string) {
  await ensureDefaultPlans();
  const existing = await prisma.userEntitlement.findUnique({
    where: { userId },
    include: { plan: true },
  });
  if (existing) {
    return existing;
  }

  const plan =
    (await prisma.plan.findUnique({ where: { code: defaultPlanCode() } })) ??
    (await prisma.plan.findUniqueOrThrow({ where: { code: "internal_test" } }));

  return prisma.userEntitlement.create({
    data: {
      userId,
      planId: plan.id,
      periodStart: currentPeriodStart(),
    },
    include: { plan: true },
  });
}

export async function recordUsageEvent(input: {
  userId: string;
  meetingId?: string | null;
  eventType: string;
  quantity: number;
  unit: UsageUnit;
  provider?: string | null;
  model?: string | null;
  metadata?: Record<string, unknown> | null;
}) {
  if (!Number.isFinite(input.quantity) || input.quantity <= 0) {
    return;
  }

  await prisma.usageEvent.create({
    data: {
      userId: input.userId,
      meetingId: input.meetingId ?? null,
      eventType: input.eventType,
      quantity: new Prisma.Decimal(input.quantity),
      unit: input.unit,
      provider: input.provider ?? null,
      model: input.model ?? null,
      metadata:
        input.metadata == null
          ? undefined
          : (input.metadata as Prisma.InputJsonValue),
    },
  });
}

async function sumEvents(
  userId: string,
  eventTypes: string[],
  from: Date,
): Promise<number> {
  const result = await prisma.usageEvent.aggregate({
    where: {
      userId,
      eventType: { in: eventTypes },
      occurredAt: { gte: from },
    },
    _sum: { quantity: true },
  });
  return Number(result._sum.quantity ?? 0);
}

export async function getUsageSnapshot(userId: string) {
  const entitlement = await ensureUserEntitlement(userId);
  const periodStart = currentPeriodStart();
  if (entitlement.periodStart.getTime() !== periodStart.getTime()) {
    await prisma.userEntitlement.update({
      where: { userId },
      data: { periodStart },
    });
  }

  const [meetingSeconds, aiTokens, storageBytes, exports, shares] = await Promise.all([
    sumEvents(userId, ["captured_seconds"], periodStart),
    sumEvents(userId, ["ai_summary", "ai_minutes"], periodStart),
    sumEvents(userId, ["storage_bytes"], periodStart),
    sumEvents(userId, ["export"], periodStart),
    sumEvents(userId, ["share_link_create"], periodStart),
  ]);

  const plan = entitlement.plan;
  const limitsEnabled = areUsageLimitsEnabled();

  function limitState(used: number, limit: number | null | undefined) {
    if (!limitsEnabled || limit == null) {
      return { used, limit: null as number | null, remaining: null as number | null, exhausted: false };
    }
    const remaining = Math.max(0, limit - used);
    return { used, limit, remaining, exhausted: used >= limit };
  }

  const meeting = limitState(meetingSeconds, plan.monthlyMeetingSecondsLimit);
  const tokens = limitState(aiTokens, plan.monthlyAiTokensLimit);
  const storage = limitState(
    storageBytes,
    plan.monthlyStorageBytesLimit == null ? null : Number(plan.monthlyStorageBytesLimit),
  );
  const exportCount = limitState(exports, plan.monthlyExportCountLimit);
  const shareCount = limitState(shares, plan.monthlyShareLinkLimit);

  const warnings: string[] = [];
  for (const [label, state] of [
    ["minutos de reunião", meeting],
    ["tokens de IA", tokens],
    ["armazenamento", storage],
    ["exportações", exportCount],
    ["links compartilhados", shareCount],
  ] as const) {
    if (state.limit != null && state.used / state.limit >= 0.8 && !state.exhausted) {
      warnings.push(`Você está perto do limite mensal de ${label}.`);
    }
    if (state.exhausted) {
      warnings.push(`Limite mensal de ${label} atingido.`);
    }
  }

  return {
    limitsEnabled,
    billableRule: BILLABLE_MEETING_RULE,
    periodStart: periodStart.toISOString(),
    plan: {
      code: plan.code,
      name: plan.name,
    },
    meetingSeconds: meeting,
    aiTokens: tokens,
    storageBytes: storage,
    exports: exportCount,
    shareLinks: shareCount,
    warnings,
    paymentGateway: false as const,
  };
}

export async function assertCanCreateMeeting(userId: string) {
  const snapshot = await getUsageSnapshot(userId);
  if (!snapshot.limitsEnabled) {
    return snapshot;
  }
  if (snapshot.meetingSeconds.exhausted) {
    throw new UsageError(
      "Limite mensal de minutos de reunião atingido. Conclua reuniões em andamento; novas gravações ficam bloqueadas até o próximo período ou ajuste de plano.",
      "LIMIT_EXCEEDED",
    );
  }
  return snapshot;
}

export async function assertCanExport(userId: string) {
  const snapshot = await getUsageSnapshot(userId);
  if (snapshot.limitsEnabled && snapshot.exports.exhausted) {
    throw new UsageError("Limite mensal de exportações atingido.", "LIMIT_EXCEEDED");
  }
  return snapshot;
}

export async function assertCanCreateShareLink(userId: string) {
  const snapshot = await getUsageSnapshot(userId);
  if (snapshot.limitsEnabled && snapshot.shareLinks.exhausted) {
    throw new UsageError("Limite mensal de links compartilhados atingido.", "LIMIT_EXCEEDED");
  }
  return snapshot;
}

export async function recordMeetingCapturedSeconds(
  userId: string,
  meetingId: string,
  durationSeconds: number,
) {
  if (durationSeconds <= 0) {
    return;
  }
  await recordUsageEvent({
    userId,
    meetingId,
    eventType: "captured_seconds",
    quantity: durationSeconds,
    unit: "SECONDS",
    metadata: { source: "meeting.durationSeconds" },
  });
}

export async function recordStorageBytes(
  userId: string,
  meetingId: string,
  sizeBytes: number,
) {
  await recordUsageEvent({
    userId,
    meetingId,
    eventType: "storage_bytes",
    quantity: sizeBytes,
    unit: "BYTES",
    metadata: { source: "audio.confirm" },
  });
}

import { BillingUnit, CostKind, Prisma } from "@prisma/client";

import { prisma } from "@/lib/db";

export async function currentFx() {
  const row = await prisma.exchangeRate.findFirst({ orderBy: { capturedAt: "desc" } });
  return row ?? { usdBrl: new Prisma.Decimal(5), source: "default", capturedAt: new Date(), id: "none" };
}

export function unitEquivalentHours(unit: BillingUnit, quantity: number): number {
  switch (unit) {
    case "HOUR":
    case "INFRA_HOUR":
      return quantity;
    case "MINUTE":
    case "AUDIO_MINUTE":
      return quantity / 60;
    case "SECOND":
      return quantity / 3600;
    default:
      return 0;
  }
}

export function normalizedUsd(params: {
  unit: BillingUnit;
  quantity: number;
  priceUsd: number;
  extraUsd?: number;
  marginPct?: number;
}): number {
  const base = params.priceUsd * params.quantity + (params.extraUsd ?? 0);
  return base * (1 + (params.marginPct ?? 0) / 100);
}

export async function recordCost(input: {
  idempotencyKey: string;
  userId?: string;
  meetingId?: string;
  providerCode?: string;
  feature: string;
  kind: CostKind;
  unit: BillingUnit;
  quantity: number;
  usdAmount: number;
  model?: string;
  metadata?: Prisma.InputJsonValue;
}) {
  const fx = await currentFx();
  const rate = Number(fx.usdBrl);
  const provider = input.providerCode
    ? await prisma.aiProviderConfig.findUnique({ where: { code: input.providerCode } })
    : null;

  return prisma.costRecord.upsert({
    where: { idempotencyKey: input.idempotencyKey },
    create: {
      idempotencyKey: input.idempotencyKey,
      userId: input.userId,
      meetingId: input.meetingId,
      providerId: provider?.id,
      feature: input.feature,
      kind: input.kind,
      unit: input.unit,
      quantity: input.quantity,
      usdAmount: input.usdAmount,
      brlAmount: input.usdAmount * rate,
      fxUsdBrl: rate,
      model: input.model,
      metadata: input.metadata,
    },
    update: {},
  });
}

export function rangeFromPreset(preset: string, from?: string, to?: string) {
  const now = new Date();
  const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
  if (preset === "custom" && from && to) {
    return { start: new Date(from), end: new Date(to) };
  }
  if (preset === "today") {
    return { start: startOfDay(now), end: now };
  }
  if (preset === "yesterday") {
    const y = startOfDay(now);
    y.setDate(y.getDate() - 1);
    const end = startOfDay(now);
    return { start: y, end };
  }
  if (preset === "7d") {
    const start = new Date(now);
    start.setDate(start.getDate() - 7);
    return { start, end: now };
  }
  if (preset === "30d") {
    const start = new Date(now);
    start.setDate(start.getDate() - 30);
    return { start, end: now };
  }
  if (preset === "month") {
    return { start: new Date(now.getFullYear(), now.getMonth(), 1), end: now };
  }
  if (preset === "prev-month") {
    return {
      start: new Date(now.getFullYear(), now.getMonth() - 1, 1),
      end: new Date(now.getFullYear(), now.getMonth(), 1),
    };
  }
  const start = new Date(now);
  start.setDate(start.getDate() - 30);
  return { start, end: now };
}

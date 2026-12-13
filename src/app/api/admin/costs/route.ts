import { requireAdminApi } from "@/lib/admin/guard";
import { rangeFromPreset, unitEquivalentHours } from "@/lib/billing/costs";
import { prisma } from "@/lib/db";
import { jsonOk } from "@/lib/http";

export async function GET(request: Request) {
  const admin = await requireAdminApi();
  if (admin instanceof Response) return admin;
  const url = new URL(request.url);
  const preset = url.searchParams.get("preset") ?? "30d";
  const { start, end } = rangeFromPreset(
    preset,
    url.searchParams.get("from") ?? undefined,
    url.searchParams.get("to") ?? undefined,
  );

  const records = await prisma.costRecord.findMany({
    where: { occurredAt: { gte: start, lt: end } },
    include: { provider: true, user: { select: { id: true, email: true, name: true } } },
    orderBy: { occurredAt: "desc" },
    take: 500,
  });

  const usd = records.reduce((sum, row) => sum + Number(row.usdAmount), 0);
  const brl = records.reduce((sum, row) => sum + Number(row.brlAmount), 0);
  const minutes = records
    .filter((row) => row.unit === "MINUTE" || row.unit === "AUDIO_MINUTE")
    .reduce((sum, row) => sum + Number(row.quantity), 0);
  const hours = records.reduce((sum, row) => sum + unitEquivalentHours(row.unit, Number(row.quantity)), 0);
  const meetings = new Set(records.map((row) => row.meetingId).filter(Boolean));
  const byProvider = new Map<string, number>();
  const byUser = new Map<string, number>();
  const byFeature = new Map<string, number>();
  const byDay = new Map<string, number>();
  for (const row of records) {
    const p = row.provider?.name ?? "sem provedor";
    byProvider.set(p, (byProvider.get(p) ?? 0) + Number(row.usdAmount));
    const u = row.user?.email ?? "sistema";
    byUser.set(u, (byUser.get(u) ?? 0) + Number(row.usdAmount));
    byFeature.set(row.feature, (byFeature.get(row.feature) ?? 0) + Number(row.usdAmount));
    const day = row.occurredAt.toISOString().slice(0, 10);
    byDay.set(day, (byDay.get(day) ?? 0) + Number(row.usdAmount));
  }

  return jsonOk({
    start,
    end,
    totals: {
      usd,
      brl,
      minutes,
      hours,
      meetings: meetings.size,
      perMeeting: meetings.size ? usd / meetings.size : 0,
      perHour: hours ? usd / hours : 0,
    },
    byProvider: [...byProvider.entries()].map(([name, amount]) => ({ name, amount })),
    byUser: [...byUser.entries()].map(([name, amount]) => ({ name, amount })),
    byFeature: [...byFeature.entries()].map(([name, amount]) => ({ name, amount })),
    series: [...byDay.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([day, amount]) => ({ day, amount })),
    records: records.map((row) => ({
      id: row.id,
      occurredAt: row.occurredAt,
      kind: row.kind,
      feature: row.feature,
      provider: row.provider?.name,
      user: row.user?.email,
      unit: row.unit,
      quantity: Number(row.quantity),
      usd: Number(row.usdAmount),
      brl: Number(row.brlAmount),
      fx: Number(row.fxUsdBrl),
      model: row.model,
    })),
  });
}

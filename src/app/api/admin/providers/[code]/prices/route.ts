import { z } from "zod";

import { requireAdminApi } from "@/lib/admin/guard";
import { writeAuditLog } from "@/lib/audit";
import { prisma } from "@/lib/db";
import { jsonError, jsonOk } from "@/lib/http";

type Ctx = { params: Promise<{ code: string }> };

const units = ["HOUR", "MINUTE", "SECOND", "REQUEST", "TOKEN", "AUDIO_MINUTE", "INFRA_HOUR"] as const;

const schema = z.object({
  serviceModel: z.string().min(1).max(120),
  unit: z.enum(units),
  priceUsd: z.number().nonnegative(),
  extraUsd: z.number().nonnegative().default(0),
  marginPct: z.number().min(0).max(500).default(0),
  validFrom: z.string(),
  validTo: z.string().nullable().optional(),
  active: z.boolean().default(true),
  notes: z.string().max(500).optional(),
});

export async function POST(request: Request, context: Ctx) {
  const admin = await requireAdminApi();
  if (admin instanceof Response) return admin;
  const { code } = await context.params;
  const config = await prisma.aiProviderConfig.findUnique({ where: { code } });
  if (!config) {
    return jsonError("Provedor desconhecido.", 404);
  }
  const parsed = schema.safeParse(await request.json());
  if (!parsed.success) {
    return jsonError(parsed.error.issues[0]?.message ?? "Inválido", 400);
  }
  const price = await prisma.providerPrice.create({
    data: {
      providerId: config.id,
      serviceModel: parsed.data.serviceModel,
      unit: parsed.data.unit,
      priceUsd: parsed.data.priceUsd,
      extraUsd: parsed.data.extraUsd,
      marginPct: parsed.data.marginPct,
      validFrom: new Date(parsed.data.validFrom),
      validTo: parsed.data.validTo ? new Date(parsed.data.validTo) : null,
      active: parsed.data.active,
      notes: parsed.data.notes,
    },
  });
  await writeAuditLog({
    userId: admin.id,
    action: "admin.provider.price.create",
    metadata: { code, priceId: price.id, unit: parsed.data.unit },
  });
  return jsonOk({ price });
}

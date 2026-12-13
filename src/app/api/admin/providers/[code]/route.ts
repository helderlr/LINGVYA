import { Prisma } from "@prisma/client";
import { z } from "zod";

import { requireAdminApi } from "@/lib/admin/guard";
import { adapterByCode } from "@/lib/ai/providers";
import { writeAuditLog } from "@/lib/audit";
import { prisma } from "@/lib/db";
import { jsonError, jsonOk } from "@/lib/http";

type Ctx = { params: Promise<{ code: string }> };

const schema = z.object({
  active: z.boolean().optional(),
  priority: z.number().int().min(1).max(999).optional(),
  model: z.string().max(120).nullable().optional(),
  params: z.record(z.string(), z.unknown()).optional(),
});

export async function GET(_request: Request, context: Ctx) {
  const admin = await requireAdminApi();
  if (admin instanceof Response) return admin;
  const { code } = await context.params;
  const adapter = adapterByCode(code);
  const config = await prisma.aiProviderConfig.findUnique({
    where: { code },
    include: { prices: { orderBy: { validFrom: "desc" } } },
  });
  if (!adapter || !config) {
    return jsonError("Provedor desconhecido.", 404);
  }
  const cred = await prisma.providerCredential.findUnique({ where: { providerCode: code } });
  return jsonOk({
    adapter: { code: adapter.code, name: adapter.name, capabilities: adapter.capabilities, docsUrl: adapter.docsUrl },
    config,
    credentialMask: cred?.lastFour ? `••••${cred.lastFour}` : null,
  });
}

export async function PATCH(request: Request, context: Ctx) {
  const admin = await requireAdminApi();
  if (admin instanceof Response) return admin;
  const { code } = await context.params;
  const parsed = schema.safeParse(await request.json());
  if (!parsed.success) {
    return jsonError(parsed.error.issues[0]?.message ?? "Inválido", 400);
  }
  const config = await prisma.aiProviderConfig.update({
    where: { code },
    data: {
      active: parsed.data.active,
      priority: parsed.data.priority,
      model: parsed.data.model,
      params:
        parsed.data.params === undefined
          ? undefined
          : (parsed.data.params as Prisma.InputJsonValue),
    },
  });
  await writeAuditLog({
    userId: admin.id,
    action: "admin.provider.update",
    metadata: { code, ...parsed.data },
  });
  return jsonOk({ config });
}

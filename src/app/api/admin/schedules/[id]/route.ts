import { requireAdminApi } from "@/lib/admin/guard";
import { prisma } from "@/lib/db";
import { jsonError, jsonOk } from "@/lib/http";
import { z } from "zod";

type Ctx = { params: Promise<{ id: string }> };

const schema = z.object({
  active: z.boolean().optional(),
  name: z.string().min(2).max(120).optional(),
});

export async function PATCH(request: Request, context: Ctx) {
  const admin = await requireAdminApi();
  if (admin instanceof Response) return admin;
  const { id } = await context.params;
  const parsed = schema.safeParse(await request.json());
  if (!parsed.success) {
    return jsonError("Inválido", 400);
  }
  const schedule = await prisma.usageSchedule.update({ where: { id }, data: parsed.data });
  return jsonOk({ schedule });
}

export async function DELETE(_request: Request, context: Ctx) {
  const admin = await requireAdminApi();
  if (admin instanceof Response) return admin;
  const { id } = await context.params;
  await prisma.usageSchedule.delete({ where: { id } });
  return jsonOk({ ok: true });
}

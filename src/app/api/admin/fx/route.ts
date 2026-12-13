import { requireAdminApi } from "@/lib/admin/guard";
import { writeAuditLog } from "@/lib/audit";
import { prisma } from "@/lib/db";
import { jsonError, jsonOk } from "@/lib/http";
import { z } from "zod";

const schema = z.object({
  usdBrl: z.number().positive(),
  source: z.string().min(1).max(80).default("manual"),
});

export async function GET() {
  const admin = await requireAdminApi();
  if (admin instanceof Response) return admin;
  const rates = await prisma.exchangeRate.findMany({ orderBy: { capturedAt: "desc" }, take: 50 });
  return jsonOk({ rates });
}

export async function POST(request: Request) {
  const admin = await requireAdminApi();
  if (admin instanceof Response) return admin;
  const parsed = schema.safeParse(await request.json());
  if (!parsed.success) {
    return jsonError(parsed.error.issues[0]?.message ?? "Inválido", 400);
  }
  const row = await prisma.exchangeRate.create({
    data: { usdBrl: parsed.data.usdBrl, source: parsed.data.source, capturedAt: new Date() },
  });
  await writeAuditLog({
    userId: admin.id,
    action: "admin.fx.update",
    metadata: { id: row.id, usdBrl: parsed.data.usdBrl, source: parsed.data.source },
  });
  return jsonOk({ rate: row });
}

import { requireAdminApi } from "@/lib/admin/guard";
import { writeAuditLog } from "@/lib/audit";
import { prisma } from "@/lib/db";
import { jsonError, jsonOk } from "@/lib/http";

type Ctx = { params: Promise<{ id: string }> };

export async function DELETE(_request: Request, context: Ctx) {
  const admin = await requireAdminApi();
  if (admin instanceof Response) return admin;
  const { id } = await context.params;
  const result = await prisma.session.deleteMany({ where: { userId: id } });
  await writeAuditLog({
    userId: admin.id,
    action: "admin.user.sessions.revoke",
    metadata: { targetUserId: id, count: result.count },
  });
  return jsonOk({ revoked: result.count });
}

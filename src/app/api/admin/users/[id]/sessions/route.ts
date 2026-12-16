import { requireAdminApi } from "@/lib/admin/guard";
import { writeAuditLog } from "@/lib/audit";
import { prisma } from "@/lib/db";
import { jsonError, jsonOk } from "@/lib/http";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: Ctx) {
  const admin = await requireAdminApi();
  if (admin instanceof Response) return admin;
  const { id } = await context.params;
  const now = new Date();
  const sessions = await prisma.session.findMany({
    where: { userId: id },
    orderBy: { createdAt: "desc" },
    take: 50,
    select: {
      id: true,
      createdAt: true,
      expiresAt: true,
      userAgent: true,
    },
  });
  return jsonOk({
    sessions: sessions.map((session) => ({
      ...session,
      active: session.expiresAt > now,
    })),
  });
}

export async function DELETE(request: Request, context: Ctx) {
  const admin = await requireAdminApi();
  if (admin instanceof Response) return admin;
  const { id } = await context.params;
  const sessionId = new URL(request.url).searchParams.get("sessionId");

  if (sessionId) {
    const existing = await prisma.session.findFirst({
      where: { id: sessionId, userId: id },
      select: { id: true },
    });
    if (!existing) {
      return jsonError("Sessão não encontrada.", 404);
    }
    await prisma.session.delete({ where: { id: sessionId } });
    await writeAuditLog({
      userId: null,
      action: "admin.user.session.revoke",
      metadata: { targetUserId: id, sessionId },
    });
    return jsonOk({ revoked: 1, sessionId });
  }

  const result = await prisma.session.deleteMany({ where: { userId: id } });
  await writeAuditLog({
    userId: null,
    action: "admin.user.sessions.revoke",
    metadata: { targetUserId: id, count: result.count },
  });
  return jsonOk({ revoked: result.count });
}

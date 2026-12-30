import { requireAdminApi } from "@/lib/admin/guard";
import { prisma } from "@/lib/db";
import { jsonError, jsonOk } from "@/lib/http";

type Ctx = { params: Promise<{ id: string }> };

const IN_USE_MS = 40_000;

export async function GET(_request: Request, context: Ctx) {
  const admin = await requireAdminApi();
  if (admin !== true) return admin;

  const { id } = await context.params;
  const user = await prisma.user.findUnique({
    where: { id },
    select: { appSeenAt: true, appVisible: true, appPath: true },
  });
  if (!user) {
    return jsonError("Utilizador não encontrado.", 404, "NOT_FOUND");
  }

  const seenAt = user.appSeenAt?.getTime() ?? 0;
  const fresh = seenAt > 0 && Date.now() - seenAt <= IN_USE_MS;
  return jsonOk({
    open: fresh && user.appVisible,
    inUse: fresh && user.appVisible,
    visible: user.appVisible,
    path: user.appPath,
    seenAt: user.appSeenAt?.toISOString() ?? null,
  });
}

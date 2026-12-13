import { requireAdminApi } from "@/lib/admin/guard";
import { prisma } from "@/lib/db";
import { jsonOk } from "@/lib/http";

export async function GET() {
  const admin = await requireAdminApi();
  if (admin instanceof Response) return admin;
  const logs = await prisma.auditLog.findMany({
    orderBy: { createdAt: "desc" },
    take: 200,
    include: {
      user: { select: { email: true, name: true } },
    },
  });
  return jsonOk({ logs });
}

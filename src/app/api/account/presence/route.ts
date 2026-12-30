import { requireUser, AuthRequiredError } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { jsonError, jsonOk } from "@/lib/http";

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    const body = (await request.json()) as { visible?: boolean; path?: string };
    const path = typeof body.path === "string" ? body.path.slice(0, 180) : null;
    await prisma.user.update({
      where: { id: user.id },
      data: {
        appSeenAt: new Date(),
        appVisible: body.visible === true,
        appPath: path,
        lastAccessAt: new Date(),
      },
    });
    return jsonOk({ ok: true });
  } catch (error) {
    if (error instanceof AuthRequiredError) {
      return jsonError(error.message, 401, "UNAUTHORIZED");
    }
    return jsonError("Não foi possível registrar o uso do app.", 500);
  }
}

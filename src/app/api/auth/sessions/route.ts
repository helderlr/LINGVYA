import { AuthRequiredError, readSessionToken, requireUser } from "@/lib/auth/session";
import { hashToken } from "@/lib/crypto/tokens";
import { prisma } from "@/lib/db";
import { jsonError, jsonOk } from "@/lib/http";

export async function GET() {
  try {
    const user = await requireUser();
    const current = await readSessionToken();
    const currentHash = current ? hashToken(current) : null;
    const sessions = await prisma.session.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      select: { id: true, createdAt: true, expiresAt: true, userAgent: true, tokenHash: true },
    });
    return jsonOk({
      sessions: sessions.map((item) => ({
        id: item.id,
        createdAt: item.createdAt,
        expiresAt: item.expiresAt,
        userAgent: item.userAgent,
        current: item.tokenHash === currentHash,
      })),
    });
  } catch (error) {
    if (error instanceof AuthRequiredError) {
      return jsonError(error.message, 401);
    }
    return jsonError("Falha ao listar sessões.", 500);
  }
}

export async function DELETE(request: Request) {
  try {
    const user = await requireUser();
    const url = new URL(request.url);
    const id = url.searchParams.get("id");
    const all = url.searchParams.get("all") === "1";
    const current = await readSessionToken();
    const currentHash = current ? hashToken(current) : "";

    if (all) {
      await prisma.session.deleteMany({
        where: { userId: user.id, tokenHash: { not: currentHash } },
      });
      return jsonOk({ ok: true });
    }
    if (!id) {
      return jsonError("Informe a sessão.", 400);
    }
    const session = await prisma.session.findFirst({ where: { id, userId: user.id } });
    if (!session) {
      return jsonError("Sessão não encontrada.", 404);
    }
    if (session.tokenHash === currentHash) {
      return jsonError("Não é possível encerrar a sessão atual por aqui. Use Sair.", 400);
    }
    await prisma.session.delete({ where: { id } });
    return jsonOk({ ok: true });
  } catch (error) {
    if (error instanceof AuthRequiredError) {
      return jsonError(error.message, 401);
    }
    return jsonError("Falha ao encerrar sessão.", 500);
  }
}

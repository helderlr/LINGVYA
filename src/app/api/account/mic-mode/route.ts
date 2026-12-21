import { AuthRequiredError, requireUser } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { jsonError, jsonOk } from "@/lib/http";

/** Modo de captação do microfone definido pelo admin para este utilizador. */
export async function GET() {
  try {
    const user = await requireUser();
    const row = await prisma.user.findUnique({
      where: { id: user.id },
      select: { adminMicMode: true },
    });
    return jsonOk({ micMode: row?.adminMicMode === "ambient" ? "ambient" : "voice" });
  } catch (error) {
    if (error instanceof AuthRequiredError) {
      return jsonError(error.message, 401, "UNAUTHORIZED");
    }
    throw error;
  }
}

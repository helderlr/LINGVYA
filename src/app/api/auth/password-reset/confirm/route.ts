import { AuthError, confirmPasswordReset } from "@/lib/auth/service";
import { jsonError, jsonOk } from "@/lib/http";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    await confirmPasswordReset(body);
    return jsonOk({ ok: true });
  } catch (error) {
    if (error instanceof AuthError) {
      const status = error.code === "NOT_FOUND" ? 404 : 400;
      return jsonError(error.message, status, error.code);
    }
    console.error("password reset confirm failed");
    return jsonError("Não foi possível redefinir a senha.", 500);
  }
}

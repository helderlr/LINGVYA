import { AuthError, requestPasswordReset } from "@/lib/auth/service";
import { clientIp, jsonError, jsonOk } from "@/lib/http";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const result = await requestPasswordReset(body, { ip: clientIp(request) });
    return jsonOk({
      message:
        "Se o e-mail existir, enviaremos instruções. O envio de e-mail ainda não está ligado nesta etapa.",
      ...(result.resetTokenForDev ? { resetTokenForDev: result.resetTokenForDev } : {}),
    });
  } catch (error) {
    if (error instanceof AuthError) {
      const status = error.code === "RATE_LIMITED" ? 429 : 400;
      return jsonError(error.message, status, error.code);
    }
    console.error("password reset request failed");
    return jsonError("Não foi possível processar a solicitação.", 500);
  }
}

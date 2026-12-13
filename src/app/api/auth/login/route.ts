import { AuthError, loginUser } from "@/lib/auth/service";
import { clientIp, clientUserAgent, jsonError, jsonOk } from "@/lib/http";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const user = await loginUser(body, {
      ip: clientIp(request),
      userAgent: clientUserAgent(request),
    });
    return jsonOk({ user });
  } catch (error) {
    if (error instanceof AuthError) {
      const status =
        error.code === "VALIDATION"
          ? 400
          : error.code === "UNAUTHORIZED"
            ? 401
            : error.code === "RATE_LIMITED"
              ? 429
              : error.code === "FORBIDDEN"
                ? 403
                : 400;
      return jsonError(error.message, status, error.code);
    }
    console.error("login failed");
    return jsonError("Não foi possível entrar.", 500);
  }
}

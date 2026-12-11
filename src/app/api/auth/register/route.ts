import { AuthError, registerUser } from "@/lib/auth/service";
import { clientIp, clientUserAgent, jsonError, jsonOk } from "@/lib/http";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const user = await registerUser(body, {
      ip: clientIp(request),
      userAgent: clientUserAgent(request),
    });
    return jsonOk({ user }, { status: 201 });
  } catch (error) {
    if (error instanceof AuthError) {
      const status =
        error.code === "VALIDATION"
          ? 400
          : error.code === "CONFLICT"
            ? 409
            : error.code === "RATE_LIMITED"
              ? 429
              : 400;
      return jsonError(error.message, status, error.code);
    }
    console.error("register failed");
    return jsonError("Não foi possível criar a conta.", 500);
  }
}

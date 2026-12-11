import { AuthRequiredError, requireUser } from "@/lib/auth/session";
import { jsonError, jsonOk } from "@/lib/http";
import { getUsageSnapshot } from "@/lib/usage/service";

export async function GET() {
  try {
    const user = await requireUser();
    const usage = await getUsageSnapshot(user.id);
    return jsonOk({ usage });
  } catch (error) {
    if (error instanceof AuthRequiredError) {
      return jsonError(error.message, 401, "UNAUTHORIZED");
    }
    console.error("usage snapshot failed");
    return jsonError("Não foi possível consultar o uso.", 500);
  }
}

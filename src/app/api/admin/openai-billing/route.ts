import { requireAdminApi } from "@/lib/admin/guard";
import { jsonError, jsonOk } from "@/lib/http";
import { getOpenAiBillingSnapshot, OpenAiBillingError } from "@/lib/openai/admin-billing";

export async function GET(request: Request) {
  const admin = await requireAdminApi();
  if (admin instanceof Response) return admin;
  const force = new URL(request.url).searchParams.get("refresh") === "1";
  try {
    return jsonOk(await getOpenAiBillingSnapshot(force));
  } catch (error) {
    if (error instanceof OpenAiBillingError) {
      return jsonError(error.message, error.status);
    }
    throw error;
  }
}

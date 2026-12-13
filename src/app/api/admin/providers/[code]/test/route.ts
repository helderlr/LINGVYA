import { requireAdminApi } from "@/lib/admin/guard";
import { adapterByCode } from "@/lib/ai/providers";
import { getApiKeyForProvider, recordProviderTest } from "@/lib/ai/providers/manager";
import { jsonError, jsonOk } from "@/lib/http";

type Ctx = { params: Promise<{ code: string }> };

export async function POST(_request: Request, context: Ctx) {
  const admin = await requireAdminApi();
  if (admin instanceof Response) return admin;
  const { code } = await context.params;
  const adapter = adapterByCode(code);
  if (!adapter) {
    return jsonError("Provedor desconhecido.", 404);
  }
  const key = await getApiKeyForProvider(code);
  const result = await adapter.testConnection(key);
  await recordProviderTest(code, result.ok, result.message, result.latencyMs);
  return jsonOk(result);
}

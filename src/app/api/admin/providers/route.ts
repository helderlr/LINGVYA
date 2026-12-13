import { requireAdminApi } from "@/lib/admin/guard";
import { FEATURE_LABELS } from "@/lib/ai/providers";
import { listProviderStates } from "@/lib/ai/providers/manager";
import { prisma } from "@/lib/db";
import { jsonOk } from "@/lib/http";

export async function GET() {
  const admin = await requireAdminApi();
  if (admin instanceof Response) return admin;
  const providers = await listProviderStates();
  const bindings = await prisma.featureProviderBinding.findMany();
  return jsonOk({
    providers: providers.map((item) => ({
      code: item.code,
      name: item.name,
      docsUrl: item.docsUrl,
      capabilities: item.capabilities,
      serviceType: item.config?.serviceType,
      executionMode: item.config?.executionMode,
      active: item.config?.active ?? false,
      priority: item.config?.priority ?? 100,
      model: item.config?.model,
      lastTestAt: item.config?.lastTestAt,
      lastTestOk: item.config?.lastTestOk,
      lastError: item.config?.lastError,
      hasCredential: item.hasCredential,
      credentialMask: item.credentialMask,
      spentUsd: item.spentUsd,
      status:
        item.config?.lastTestOk === false ? "erro" : item.config?.active ? "ativo" : "inativo",
    })),
    bindings,
    featureLabels: FEATURE_LABELS,
  });
}

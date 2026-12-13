import { AI_ADAPTERS, adapterByCode } from "@/lib/ai/providers";
import type { FeatureName } from "@/lib/ai/providers/types";
import { writeAuditLog } from "@/lib/audit";
import { decryptSecret } from "@/lib/crypto/secret-box";
import { prisma } from "@/lib/db";

export async function listProviderStates() {
  const configs = await prisma.aiProviderConfig.findMany({ orderBy: { priority: "asc" } });
  const creds = await prisma.providerCredential.findMany();
  const credMap = new Map(creds.map((item) => [item.providerCode, item]));
  const spent = await prisma.costRecord.groupBy({
    by: ["providerId"],
    _sum: { usdAmount: true },
  });
  const spentMap = new Map(spent.map((row) => [row.providerId, Number(row._sum.usdAmount ?? 0)]));

  return AI_ADAPTERS.map((adapter) => {
    const config = configs.find((item) => item.code === adapter.code);
    const cred = credMap.get(adapter.code);
    return {
      ...adapter,
      capabilities: adapter.capabilities,
      config,
      hasCredential: Boolean(cred),
      credentialMask: cred?.lastFour ? `••••${cred.lastFour}` : null,
      spentUsd: config ? (spentMap.get(config.id) ?? 0) : 0,
    };
  });
}

export async function getApiKeyForProvider(code: string): Promise<string | null> {
  const stored = await prisma.providerCredential.findUnique({ where: { providerCode: code } });
  if (stored) {
    return decryptSecret(stored.ciphertext);
  }
  if (code === "openai-realtime" || code === "openai-audio" || code === "whisper") {
    return process.env.OPENAI_API_KEY?.trim() || null;
  }
  if (code === "moonshine") {
    return process.env.MOONSHINE_ENDPOINT?.trim() || null;
  }
  return null;
}

export async function resolveProviderForFeature(feature: FeatureName) {
  const binding = await prisma.featureProviderBinding.findUnique({ where: { feature } });
  const configs = await prisma.aiProviderConfig.findMany({
    where: { active: true },
    orderBy: { priority: "asc" },
  });

  const preferredCode = binding?.providerCode;
  const ordered = [
    ...(preferredCode ? configs.filter((item) => item.code === preferredCode) : []),
    ...configs.filter((item) => item.code !== preferredCode),
  ];

  for (const config of ordered) {
    const adapter = adapterByCode(config.code);
    if (!adapter) continue;
    const cap = adapter.capabilities;
    const ok =
      (feature === "TRANSCRIPTION" && cap.transcription) ||
      (feature === "TRANSLATION" && cap.translation) ||
      (feature === "REALTIME_AUDIO" && cap.realtimeTranscription) ||
      (feature === "LANGUAGE_ID" && cap.languageId) ||
      (feature === "SPEAKER_ID" && cap.speakerId);
    if (ok) {
      return { config, adapter };
    }
  }
  return null;
}

export async function recordProviderTest(code: string, ok: boolean, message: string, latencyMs: number) {
  await prisma.aiProviderConfig.update({
    where: { code },
    data: {
      lastTestAt: new Date(),
      lastTestOk: ok,
      lastError: ok ? null : message.slice(0, 500),
    },
  });
  await writeAuditLog({
    action: ok ? "admin.provider.test.ok" : "admin.provider.test.fail",
    metadata: { code, latencyMs, message: message.slice(0, 200) },
  });
}

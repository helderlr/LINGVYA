import Link from "next/link";
import { connection } from "next/server";

import { FeatureBindings } from "@/components/admin/feature-bindings";
import { ProviderActions } from "@/components/admin/provider-actions";
import { FEATURE_LABELS } from "@/lib/ai/providers";
import { listProviderStates } from "@/lib/ai/providers/manager";
import { CAPABILITY_LABELS } from "@/lib/ai/providers/types";
import { prisma } from "@/lib/db";

function hourlyEstimate(prices: { unit: string; priceUsd: unknown }[]) {
  const hour = prices.find((item) => item.unit === "HOUR" || item.unit === "INFRA_HOUR");
  if (hour) return Number(hour.priceUsd);
  const minute = prices.find((item) => item.unit === "MINUTE" || item.unit === "AUDIO_MINUTE");
  if (minute) return Number(minute.priceUsd) * 60;
  return null;
}

export default async function ProvidersPage() {
  await connection();
  const providers = await listProviderStates();
  const bindings = await prisma.featureProviderBinding.findMany();
  const configs = await prisma.aiProviderConfig.findMany({
    include: { prices: { where: { active: true } } },
  });

  return (
    <div className="space-y-8">
      <div className="grid gap-4 md:grid-cols-2">
        {providers.map((provider) => {
          const cfg = configs.find((item) => item.code === provider.code);
          const hour = cfg ? hourlyEstimate(cfg.prices) : null;
          const status =
            provider.config?.lastTestOk === false ? "erro" : provider.config?.active ? "ativo" : "inativo";
          return (
            <article key={provider.code} className="space-y-3 rounded-2xl border border-border bg-card p-5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="text-lg font-semibold">{provider.name}</h2>
                  <p className="text-sm text-muted-foreground">{provider.config?.serviceType}</p>
                </div>
                <span className="rounded-full bg-muted px-3 py-1 text-xs uppercase">{status}</span>
              </div>
              <ul className="flex flex-wrap gap-1 text-xs">
                {Object.entries(provider.capabilities)
                  .filter(([key, value]) => key !== "execution" && value === true)
                  .map(([key]) => (
                    <li key={key} className="rounded-full bg-muted px-2 py-1">
                      {CAPABILITY_LABELS[key as keyof typeof CAPABILITY_LABELS]}
                    </li>
                  ))}
              </ul>
              <p className="text-sm">
                Modelo: <strong>{provider.config?.model ?? "—"}</strong>
              </p>
              <p className="text-sm">
                Custo estimado/hora: {hour == null ? "não calculável (defina preço)" : `USD ${hour.toFixed(4)}`}
              </p>
              <p className="text-xs text-muted-foreground">
                Último teste: {provider.config?.lastTestAt?.toISOString() ?? "nunca"}
                {provider.config?.lastError ? ` · ${provider.config.lastError}` : ""}
              </p>
              <p className="text-sm">Consumo acumulado: USD {provider.spentUsd.toFixed(4)}</p>
              <p className="text-xs text-muted-foreground">
                {provider.capabilities.execution === "processamento_proprio"
                  ? "Execução própria/local — custo de infra, não tarifa de API."
                  : "API externa."}
              </p>
              <div className="flex flex-wrap gap-2">
                <Link
                  href={`/admin/provedores/${provider.code}`}
                  className="inline-flex h-8 items-center rounded-md border px-3 text-sm"
                >
                  Configurar
                </Link>
                <ProviderActions code={provider.code} active={Boolean(provider.config?.active)} />
              </div>
            </article>
          );
        })}
      </div>
      <FeatureBindings
        bindings={bindings}
        providers={providers.map((item) => ({ code: item.code, name: item.name }))}
        labels={FEATURE_LABELS}
      />
    </div>
  );
}

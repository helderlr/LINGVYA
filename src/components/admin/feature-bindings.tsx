"use client";

import { useRouter } from "next/navigation";

export function FeatureBindings({
  bindings,
  providers,
  labels,
}: {
  bindings: { feature: string; providerCode: string }[];
  providers: { code: string; name: string }[];
  labels: Record<string, string>;
}) {
  const router = useRouter();

  async function change(feature: string, providerCode: string) {
    await fetch("/api/admin/bindings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ feature, providerCode }),
    });
    router.refresh();
  }

  return (
    <section className="space-y-3 rounded-2xl border border-border bg-card p-5">
      <h2 className="text-lg font-semibold">Provedor por funcionalidade</h2>
      <p className="text-sm text-muted-foreground">
        Fallback segue a prioridade dos provedores ativos que suportam a capacidade.
      </p>
      <div className="grid gap-3">
        {Object.entries(labels).map(([feature, label]) => {
          const current = bindings.find((item) => item.feature === feature)?.providerCode ?? "";
          return (
            <label key={feature} className="grid gap-1 text-sm">
              <span>{label}</span>
              <select
                className="h-10 rounded-md border border-input bg-background px-3"
                value={current}
                onChange={(event) => void change(feature, event.target.value)}
              >
                {providers.map((provider) => (
                  <option key={provider.code} value={provider.code}>
                    {provider.name}
                  </option>
                ))}
              </select>
            </label>
          );
        })}
      </div>
    </section>
  );
}

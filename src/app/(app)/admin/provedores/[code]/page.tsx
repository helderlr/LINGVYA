import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";

import { CredentialForm, PriceForm, ProviderConfigForm } from "@/components/admin/provider-detail-forms";
import { ProviderActions } from "@/components/admin/provider-actions";
import { adapterByCode } from "@/lib/ai/providers";
import { CAPABILITY_LABELS } from "@/lib/ai/providers/types";
import { prisma } from "@/lib/db";

export default async function ProviderDetailPage({ params }: { params: Promise<{ code: string }> }) {
  await connection();
  const { code } = await params;
  const adapter = adapterByCode(code);
  const config = await prisma.aiProviderConfig.findUnique({
    where: { code },
    include: { prices: { orderBy: { validFrom: "desc" } } },
  });
  if (!adapter || !config) {
    notFound();
  }
  const cred = await prisma.providerCredential.findUnique({ where: { providerCode: code } });

  return (
    <div className="space-y-6">
      <Link href="/admin/provedores" className="text-sm text-primary">
        ← Provedores
      </Link>
      <section className="space-y-3 rounded-2xl border border-border bg-card p-5">
        <h2 className="text-xl font-semibold">{adapter.name}</h2>
        <p className="text-sm text-muted-foreground">{config.serviceType}</p>
        <a href={adapter.docsUrl} className="text-sm underline" target="_blank" rel="noreferrer">
          Documentação oficial
        </a>
        <ProviderActions code={code} active={config.active} />
        <ul className="grid gap-1 text-sm">
          {Object.entries(adapter.capabilities).map(([key, value]) => (
            <li key={key}>
              {CAPABILITY_LABELS[key as keyof typeof CAPABILITY_LABELS]}:{" "}
              {key === "execution" ? String(value) : value ? "sim" : "não"}
            </li>
          ))}
        </ul>
      </section>
      <section className="space-y-3 rounded-2xl border border-border bg-card p-5">
        <h3 className="font-semibold">Parâmetros</h3>
        <ProviderConfigForm code={code} model={config.model ?? ""} priority={config.priority} />
      </section>
      <section className="space-y-3 rounded-2xl border border-border bg-card p-5">
        <h3 className="font-semibold">Credenciais</h3>
        <p className="text-sm text-muted-foreground">
          Encriptadas em repouso. OpenAI pode cair na variável de ambiente se não houver chave guardada.
        </p>
        <CredentialForm code={code} mask={cred?.lastFour ? `••••${cred.lastFour}` : null} />
      </section>
      <section className="space-y-3 rounded-2xl border border-border bg-card p-5">
        <h3 className="font-semibold">Preços</h3>
        <p className="text-sm text-muted-foreground">
          Informe os valores da lista oficial do fornecedor. Moonshine deve usar hora de infra (CPU/GPU), não uma tarifa inventada.
        </p>
        <PriceForm code={code} />
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b text-muted-foreground">
              <th className="py-2">Modelo</th>
              <th>Unidade</th>
              <th>USD</th>
              <th>Margem</th>
              <th>Vigência</th>
            </tr>
          </thead>
          <tbody>
            {config.prices.map((price) => (
              <tr key={price.id} className="border-b border-border/60">
                <td className="py-2">{price.serviceModel}</td>
                <td>{price.unit}</td>
                <td>{Number(price.priceUsd)}</td>
                <td>{Number(price.marginPct)}%</td>
                <td>
                  {price.validFrom.toISOString().slice(0, 10)}
                  {price.validTo ? ` → ${price.validTo.toISOString().slice(0, 10)}` : ""}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}

import { connection } from "next/server";

import { FxForm } from "@/components/admin/fx-form";
import { prisma } from "@/lib/db";

export default async function AdminParamsPage() {
  await connection();
  const rates = await prisma.exchangeRate.findMany({ orderBy: { capturedAt: "desc" }, take: 20 });
  const latest = rates[0];

  return (
    <div className="space-y-8">
      <section className="space-y-4 rounded-2xl border border-border bg-card p-5">
        <h2 className="text-lg font-semibold">Moeda e câmbio</h2>
        <p className="text-sm text-muted-foreground">
          Moeda principal USD. Apresentação em BRL. Cada custo guarda a cotação usada no momento.
        </p>
        <dl className="grid gap-3 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-muted-foreground">Cotação atual</dt>
            <dd className="text-xl font-semibold">{latest ? Number(latest.usdBrl).toFixed(4) : "—"}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Atualização</dt>
            <dd>{latest ? latest.capturedAt.toISOString() : "—"} UTC · {latest?.source}</dd>
          </div>
        </dl>
        <FxForm />
      </section>
      <section className="space-y-3 rounded-2xl border border-border bg-card p-5">
        <h2 className="text-lg font-semibold">Histórico de cotações</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b text-muted-foreground">
                <th className="py-2">UTC</th>
                <th>USD/BRL</th>
                <th>Origem</th>
              </tr>
            </thead>
            <tbody>
              {rates.map((row) => (
                <tr key={row.id} className="border-b border-border/60">
                  <td className="py-2">{row.capturedAt.toISOString()}</td>
                  <td>{Number(row.usdBrl).toFixed(6)}</td>
                  <td>{row.source}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

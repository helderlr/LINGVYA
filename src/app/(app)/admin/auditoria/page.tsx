import { connection } from "next/server";

import { prisma } from "@/lib/db";

export default async function AdminAuditPage() {
  await connection();
  const logs = await prisma.auditLog.findMany({
    orderBy: { createdAt: "desc" },
    take: 200,
    include: { user: { select: { email: true, name: true } } },
  });

  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm font-medium text-primary">Auditoria</p>
        <h1 className="font-serif text-4xl tracking-tight">Registo de ações</h1>
      </div>
      <div className="overflow-x-auto rounded-2xl border border-border bg-card">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b text-muted-foreground">
              <th className="px-4 py-3">UTC</th>
              <th>Ação</th>
              <th>Utilizador</th>
              <th>Metadados</th>
            </tr>
          </thead>
          <tbody>
            {logs.map((log) => (
              <tr key={log.id} className="border-b border-border/50 align-top">
                <td className="px-4 py-2 whitespace-nowrap">{log.createdAt.toISOString()}</td>
                <td>{log.action}</td>
                <td>{log.user?.email ?? "sistema"}</td>
                <td className="max-w-md truncate text-xs text-muted-foreground">
                  {log.metadata ? JSON.stringify(log.metadata) : "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

import Link from "next/link";
import { connection } from "next/server";

import { listAdminUsers } from "@/lib/admin/users";
import { languageWithFlag } from "@/lib/ai/conversation-languages";

function fmtDate(value: Date | null) {
  return value ? value.toISOString().replace("T", " ").slice(0, 16) + " UTC" : "—";
}

export default async function AdminUsersPage() {
  await connection();
  const users = await listAdminUsers();
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-primary">Utilizadores</p>
          <h1 className="font-serif text-4xl tracking-tight">Contas</h1>
        </div>
        <Link href="/admin/utilizadores/novo" className="rounded-full bg-primary px-4 py-2 text-sm text-primary-foreground">
          Criar utilizador
        </Link>
      </div>
      <div className="overflow-x-auto rounded-2xl border border-border bg-card">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b text-muted-foreground">
              <th className="px-4 py-3">Nome</th>
              <th>Estado</th>
              <th>Online</th>
              <th>Idioma</th>
              <th>Cadastro</th>
              <th>Último acesso</th>
              <th>Reuniões</th>
              <th>Minutos</th>
              <th>Gasto USD</th>
              <th>Limite mensal</th>
            </tr>
          </thead>
          <tbody>
            {users.map((user) => (
              <tr key={user.id} className="border-b border-border/60">
                <td className="px-4 py-3">
                  <Link href={`/admin/utilizadores/${user.id}`} className="font-medium text-primary">
                    {user.name}
                  </Link>
                  <p className="text-xs text-muted-foreground">{user.email}</p>
                </td>
                <td>{user.status === "BLOCKED" ? "bloqueado" : "ativo"}</td>
                <td>
                  <span className={user.online ? "font-medium text-emerald-600" : "text-muted-foreground"}>
                    {user.online ? "sim" : "não"}
                  </span>
                  {user.activeSessionCount > 0 ? (
                    <span className="mt-0.5 block text-xs text-muted-foreground">
                      {user.activeSessionCount} sessão(ões)
                    </span>
                  ) : null}
                </td>
                <td>{languageWithFlag(user.preferredLanguage)}</td>
                <td>{fmtDate(user.createdAt)}</td>
                <td>{fmtDate(user.lastAccessAt)}</td>
                <td>{user.meetingCount}</td>
                <td>{user.minutesUsed.toFixed(1)}</td>
                <td>{user.spentUsd.toFixed(4)}</td>
                <td>
                  {user.monthlyMeetingSecondsLimit == null
                    ? "plano"
                    : `${Math.round(user.monthlyMeetingSecondsLimit / 60)} min`}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

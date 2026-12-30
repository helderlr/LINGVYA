import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";

import { AdminLocationWorkspace } from "@/components/admin/admin-location-workspace";
import { AdminPresencePanel } from "@/components/admin/admin-presence-panel";
import { EditUserForm } from "@/components/admin/user-forms";
import { UserSessionsPanel } from "@/components/admin/user-sessions-panel";
import { getAdminUser } from "@/lib/admin/users";
import { languageWithFlag } from "@/lib/ai/conversation-languages";
import { getAdminListenSnapshot } from "@/lib/audio/listen-service";

function fmtDate(value: Date | null | undefined) {
  return value ? value.toISOString().replace("T", " ").slice(0, 19) + " UTC" : "—";
}

export default async function AdminUserDetailPage({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const { id } = await params;
  const user = await getAdminUser(id);
  if (!user) {
    notFound();
  }
  const listen = await getAdminListenSnapshot(id);
  const monthlyMinutes =
    user.monthlyMeetingSecondsLimit != null
      ? String(Math.round(user.monthlyMeetingSecondsLimit / 60))
      : "";

  return (
    <div className="space-y-8">
      <Link href="/admin/utilizadores" className="text-sm text-primary">
        ← Utilizadores
      </Link>
      <div>
        <p className="text-sm text-muted-foreground">
          {user.status === "BLOCKED" ? "bloqueado" : "ativo"}
          {" · "}
          {user.online ? "online" : "offline"}
          {user.activeSessionCount > 0 ? ` · ${user.activeSessionCount} sessão(ões)` : ""}
        </p>
        <h1 className="font-serif text-4xl tracking-tight">{user.name}</h1>
        <p className="text-muted-foreground">{user.email}</p>
      </div>
      <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <Stat label="Idioma" value={languageWithFlag(user.preferredLanguage)} />
        <Stat label="Data de cadastro" value={fmtDate(user.createdAt)} />
        <Stat label="Último acesso" value={fmtDate(user.lastAccessAt)} />
        <Stat label="Total de reuniões" value={String(user.meetingCount)} />
        <Stat label="Minutos utilizados" value={user.minutesUsed.toFixed(1)} />
        <Stat label="Total gasto USD" value={user.spentUsd.toFixed(4)} />
        <Stat
          label="Limite mensal"
          value={
            user.monthlyLimitSeconds == null
              ? "sem limite no plano"
              : `${Math.round(user.monthlyLimitSeconds / 60)} min`
          }
        />
        <Stat label="Conexão" value={user.online ? "conectado (sessão + acesso recente)" : "desconectado"} />
        <Stat
          label="Áudio admin"
          value={
            listen.allowed
              ? listen.liveMeeting
                ? "autorizado · reunião ao vivo"
                : "autorizado · pode ouvir fora da sala"
              : "sem consentimento"
          }
        />
      </dl>
      <AdminLocationWorkspace userId={user.id} />
      <AdminPresencePanel userId={user.id} />
      <section className="rounded-2xl border border-border bg-card p-5">
        <h2 className="mb-4 font-semibold">Perfil, limite e estado</h2>
        <EditUserForm
          id={user.id}
          name={user.name}
          email={user.email}
          timezone={user.timezone}
          preferredLanguage={user.preferredLanguage}
          monthlyMinutes={monthlyMinutes}
          status={user.status}
          adminMicMode={user.adminMicMode}
          adminTranslationVoice={user.adminTranslationVoice}
          adminSpeechEnabled={user.adminSpeechEnabled}
          adminSpeechRate={user.adminSpeechRate}
          adminSpeechVoice={user.adminSpeechVoice}
        />
      </section>
      <section className="rounded-2xl border border-border bg-card p-5">
        <UserSessionsPanel userId={user.id} sessions={user.sessions} />
      </section>
      <section className="rounded-2xl border border-border bg-card p-5">
        <h2 className="mb-3 font-semibold">Reuniões</h2>
        <ul className="space-y-2 text-sm">
          {user.meetings.map((meeting) => (
            <li key={meeting.id}>
              <Link href={`/admin/reunioes/${meeting.id}`} className="text-primary">
                {meeting.title}
              </Link>
              <span className="text-muted-foreground">
                {" "}
                · {meeting.status} · {(meeting.durationSeconds / 60).toFixed(1)} min · {fmtDate(meeting.createdAt)}
              </span>
            </li>
          ))}
          {user.meetings.length === 0 ? <li className="text-muted-foreground">Sem reuniões.</li> : null}
        </ul>
      </section>
      <section className="rounded-2xl border border-border bg-card p-5">
        <h2 className="mb-3 font-semibold">Histórico (auditoria)</h2>
        <ul className="space-y-1 text-xs">
          {user.auditLogs.map((log) => (
            <li key={log.id}>
              {fmtDate(log.createdAt)} · {log.action}
            </li>
          ))}
          {user.auditLogs.length === 0 ? <li className="text-muted-foreground">Sem eventos.</li> : null}
        </ul>
      </section>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-border bg-card p-4">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-1 font-semibold">{value}</dd>
    </div>
  );
}

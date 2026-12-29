import Link from "next/link";
import { connection } from "next/server";

import { MeetingList } from "@/components/history/meeting-list";
import { StartBidirectionalButton } from "@/components/meeting/start-bidirectional-button";
import { Button } from "@/components/ui/button";
import { ensureUser } from "@/lib/auth/session";
import { formatDuration } from "@/lib/format";
import { listMeetings, meetingStatsForUser } from "@/lib/meetings/service";

export default async function DashboardPage() {
  await connection();
  const user = await ensureUser();
  const [recent, stats] = await Promise.all([
    listMeetings(user.id, { limit: 3 }),
    meetingStatsForUser(user.id),
  ]);

  return (
    <div className="space-y-8">
      <section className="space-y-4">
        <p className="text-sm font-medium text-primary">Início</p>
        <h1 className="max-w-xl font-serif text-4xl leading-tight tracking-tight">
          Olá, {user.name.split(" ")[0]}.
        </h1>
        <p className="max-w-xl text-base leading-7 text-muted-foreground">
          Escolha os idiomas, abra a sala e grave o áudio localmente. A tradução em tempo real entra na
          próxima etapa.
        </p>
        <div className="flex flex-wrap gap-3">
          <Button asChild size="lg">
            <Link href="/reunioes/nova">Nova reunião</Link>
          </Button>
          <StartBidirectionalButton />
        </div>
      </section>

      <section aria-label="Resumo da conta" className="grid grid-cols-2 gap-3">
        <article className="rounded-2xl border border-border bg-card p-4">
          <p className="text-sm text-muted-foreground">Reuniões</p>
          <p className="mt-2 text-3xl font-semibold tabular-nums">{stats.count}</p>
        </article>
        <article className="rounded-2xl border border-border bg-card p-4">
          <p className="text-sm text-muted-foreground">Minutos registrados</p>
          <p className="mt-2 text-3xl font-semibold tabular-nums">
            {formatDuration(stats.durationSeconds)}
          </p>
        </article>
      </section>

      <section className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">Recentes</h2>
          <Link href="/historico" className="text-sm text-primary underline-offset-4 hover:underline">
            Ver histórico
          </Link>
        </div>
        {recent.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Nenhuma reunião ainda. Crie a primeira em Nova reunião.
          </p>
        ) : (
          <MeetingList meetings={recent} />
        )}
      </section>
    </div>
  );
}

import type { Metadata } from "next";
import { connection } from "next/server";

import { HistoryBrowser } from "@/components/history/history-browser";
import { ensureUser } from "@/lib/auth/session";
import { listMeetings } from "@/lib/meetings/service";

export const metadata: Metadata = {
  title: "Histórico",
};

export default async function HistoryPage() {
  await connection();
  const user = await ensureUser();
  const meetings = await listMeetings(user.id, { limit: 100 });

  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <p className="text-sm font-medium text-primary">Histórico</p>
        <h1 className="font-serif text-4xl tracking-tight">Suas reuniões</h1>
        <p className="text-sm leading-6 text-muted-foreground">
          Somente as reuniões da sua conta aparecem aqui.
        </p>
      </header>
      <HistoryBrowser meetings={meetings} />
    </div>
  );
}

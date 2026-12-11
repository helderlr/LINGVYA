import type { Metadata } from "next";
import { Suspense } from "react";

import { LiveRoomLoader } from "@/components/meeting/live-room-loader";

export const metadata: Metadata = {
  title: "Sala ao vivo",
};

export default function LiveMeetingPage() {
  return (
    <Suspense
      fallback={<p className="p-6 text-sm text-muted-foreground">Abrindo a sala…</p>}
    >
      <LiveRoomLoader />
    </Suspense>
  );
}

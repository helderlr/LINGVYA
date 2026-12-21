"use client";

import { useEffect, useRef } from "react";

import { AudioListenBanner } from "@/components/meeting/audio-listen-banner";
import { useAdminAudioRelay } from "@/hooks/use-admin-audio-relay";
import { useListenMeetingStream } from "@/hooks/listen-stream-context";
import { useWakeLock } from "@/hooks/use-wake-lock";

export function AudioListenHost({ floating = false }: { floating?: boolean }) {
  const roomStream = useListenMeetingStream();
  const relay = useAdminAudioRelay(roomStream, true);
  const sawListenRef = useRef(false);
  const listening = Boolean(
    relay.session && (relay.session.status === "REQUESTED" || relay.session.status === "ACTIVE"),
  );
  useWakeLock(relay.session?.status === "ACTIVE");

  useEffect(() => {
    if (listening) {
      sawListenRef.current = true;
      return;
    }
    if (sawListenRef.current && !relay.noticeSeen) {
      sawListenRef.current = false;
      void relay.acknowledgeNotice();
    }
  }, [listening, relay.acknowledgeNotice, relay.noticeSeen]);

  if (relay.noticeSeen || !listening) {
    return null;
  }

  return (
    <div className={floating ? "fixed inset-x-3 top-3 z-50 md:left-auto md:right-4 md:w-[28rem]" : "mb-4"}>
      <AudioListenBanner
        session={relay.session}
        busy={relay.busy}
        uploading={relay.uploading}
        uploadCount={relay.uploadCount}
        lastUploadError={relay.lastUploadError}
        onBlock={() => void relay.block()}
        onAcknowledge={() => void relay.acknowledgeNotice()}
      />
    </div>
  );
}

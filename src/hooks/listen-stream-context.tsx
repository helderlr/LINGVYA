"use client";

import { createContext, useContext, useEffect, useMemo, useState } from "react";

type ListenStreamContextValue = {
  stream: MediaStream | null;
  setStream: (stream: MediaStream | null) => void;
};

const ListenStreamContext = createContext<ListenStreamContextValue>({
  stream: null,
  setStream: () => undefined,
});

export function ListenStreamProvider({ children }: { children: React.ReactNode }) {
  const [stream, setStream] = useState<MediaStream | null>(null);
  const value = useMemo(() => ({ stream, setStream }), [stream]);
  return <ListenStreamContext.Provider value={value}>{children}</ListenStreamContext.Provider>;
}

export function useListenMeetingStream() {
  return useContext(ListenStreamContext).stream;
}

/** A sala ao vivo publica o microfone já aberto, para o admin ouvir sem pedir de novo. */
export function useRegisterListenStream(stream: MediaStream | null) {
  const { setStream } = useContext(ListenStreamContext);
  useEffect(() => {
    setStream(stream);
    return () => setStream(null);
  }, [setStream, stream]);
}

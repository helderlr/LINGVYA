export type TranslationSecret = {
  clientSecret: string;
  callsUrl: string;
  outputLanguage: string;
  sessionId: string;
};

export type TranslationSessionEvents = {
  onInputDelta?: (delta: string, sessionKey: string) => void;
  onOutputDelta?: (delta: string, sessionKey: string) => void;
  onError?: (message: string, sessionKey: string) => void;
  onClosed?: (sessionKey: string) => void;
};

export type LiveTranslationSession = {
  key: string;
  outputLanguage: string;
  pc: RTCPeerConnection;
  close: () => void;
  setTrackEnabled: (enabled: boolean) => void;
  /** Silencia a voz traduzida da OpenAI (áudio remoto WebRTC). */
  setRemoteAudioMuted: (muted: boolean) => void;
};

type RealtimeEvent = {
  type?: string;
  delta?: string;
  error?: { message?: string };
};

/**
 * Abre uma sessão WebRTC de tradução Realtime (gpt-realtime-translate).
 * O segredo efêmero deve vir do backend; a chave permanente nunca entra aqui.
 */
export async function connectTranslationSession(input: {
  key: string;
  secret: TranslationSecret;
  stream: MediaStream;
  events: TranslationSessionEvents;
  /** Se true, não toca a voz traduzida da OpenAI. */
  remoteAudioMuted?: boolean;
}): Promise<LiveTranslationSession> {
  const pc = new RTCPeerConnection();
  const audioEl = document.createElement("audio");
  audioEl.autoplay = true;
  audioEl.muted = Boolean(input.remoteAudioMuted);
  audioEl.volume = input.remoteAudioMuted ? 0 : 1;
  audioEl.setAttribute("data-lingvya-realtime", input.key);

  pc.ontrack = (event) => {
    audioEl.srcObject = event.streams[0] ?? null;
    void audioEl.play().catch(() => undefined);
  };

  const channel = pc.createDataChannel("oai-events");
  channel.onmessage = (message) => {
    try {
      const event = JSON.parse(String(message.data)) as RealtimeEvent;
      if (event.type === "session.input_transcript.delta" && event.delta) {
        input.events.onInputDelta?.(event.delta, input.key);
      }
      if (event.type === "session.output_transcript.delta" && event.delta) {
        input.events.onOutputDelta?.(event.delta, input.key);
      }
      if (event.type === "error") {
        input.events.onError?.(event.error?.message ?? "Erro na sessão Realtime.", input.key);
      }
      if (event.type === "session.closed") {
        input.events.onClosed?.(input.key);
      }
    } catch {
      // ignora frames inválidos
    }
  };

  for (const track of input.stream.getAudioTracks()) {
    pc.addTrack(track, input.stream);
  }

  const offer = await pc.createOffer();
  await pc.setLocalDescription(offer);

  const sdpResponse = await fetch(input.secret.callsUrl, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${input.secret.clientSecret}`,
      "Content-Type": "application/sdp",
    },
    body: offer.sdp ?? "",
  });

  if (!sdpResponse.ok) {
    pc.close();
    throw new Error(await sdpResponse.text());
  }

  const answer = await sdpResponse.text();
  await pc.setRemoteDescription({ type: "answer", sdp: answer });

  return {
    key: input.key,
    outputLanguage: input.secret.outputLanguage,
    pc,
    close: () => {
      try {
        channel.close();
      } catch {
        // ignore
      }
      pc.getSenders().forEach((sender) => {
        try {
          pc.removeTrack(sender);
        } catch {
          // ignore
        }
      });
      pc.close();
      audioEl.srcObject = null;
      audioEl.remove();
    },
    setTrackEnabled: (enabled: boolean) => {
      pc.getSenders().forEach((sender) => {
        if (sender.track) {
          sender.track.enabled = enabled;
        }
      });
    },
    setRemoteAudioMuted: (muted: boolean) => {
      audioEl.muted = muted;
      audioEl.volume = muted ? 0 : 1;
      if (muted) {
        audioEl.pause();
      } else {
        void audioEl.play().catch(() => undefined);
      }
    },
  };
}

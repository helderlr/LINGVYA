-- Áudio de acompanhamento também fora de uma reunião ao vivo.
ALTER TABLE "AudioListenSession" ALTER COLUMN "meetingId" DROP NOT NULL;

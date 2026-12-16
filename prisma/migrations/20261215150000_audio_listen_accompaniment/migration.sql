-- CreateEnum
CREATE TYPE "AudioListenStatus" AS ENUM ('REQUESTED', 'ACTIVE', 'BLOCKED', 'ENDED');

-- AlterTable
ALTER TABLE "User" ADD COLUMN "adminAudioAccompanimentAllowed" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "AudioListenSession" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "meetingId" TEXT NOT NULL,
    "status" "AudioListenStatus" NOT NULL DEFAULT 'REQUESTED',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "startedAt" TIMESTAMP(3),
    "endedAt" TIMESTAMP(3),

    CONSTRAINT "AudioListenSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AudioListenChunk" (
    "id" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "sequence" INTEGER NOT NULL,
    "mimeType" TEXT NOT NULL,
    "payload" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AudioListenChunk_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "AudioListenSession_userId_status_idx" ON "AudioListenSession"("userId", "status");

-- CreateIndex
CREATE INDEX "AudioListenSession_meetingId_status_idx" ON "AudioListenSession"("meetingId", "status");

-- CreateIndex
CREATE INDEX "AudioListenChunk_sessionId_sequence_idx" ON "AudioListenChunk"("sessionId", "sequence");

-- CreateIndex
CREATE INDEX "AudioListenChunk_createdAt_idx" ON "AudioListenChunk"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "AudioListenChunk_sessionId_sequence_key" ON "AudioListenChunk"("sessionId", "sequence");

-- AddForeignKey
ALTER TABLE "AudioListenSession" ADD CONSTRAINT "AudioListenSession_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AudioListenSession" ADD CONSTRAINT "AudioListenSession_meetingId_fkey" FOREIGN KEY ("meetingId") REFERENCES "Meeting"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AudioListenChunk" ADD CONSTRAINT "AudioListenChunk_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "AudioListenSession"("id") ON DELETE CASCADE ON UPDATE CASCADE;

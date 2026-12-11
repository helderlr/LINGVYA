-- CreateEnum
CREATE TYPE "AudioSyncStatus" AS ENUM ('IDLE', 'SYNCING', 'COMPLETE', 'INCOMPLETE');

-- AlterTable
ALTER TABLE "Meeting" ADD COLUMN "audioSyncStatus" "AudioSyncStatus" NOT NULL DEFAULT 'IDLE';

-- AlterTable
ALTER TABLE "AudioFile" ADD COLUMN "clientPartId" TEXT,
ADD COLUMN "attemptCount" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "lastError" TEXT,
ADD COLUMN "confirmedAt" TIMESTAMP(3),
ADD COLUMN "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- CreateIndex
CREATE INDEX "AudioFile_meetingId_clientPartId_idx" ON "AudioFile"("meetingId", "clientPartId");

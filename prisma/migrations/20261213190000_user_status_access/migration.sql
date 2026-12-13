-- CreateEnum
CREATE TYPE "UserAccountStatus" AS ENUM ('ACTIVE', 'BLOCKED');

-- AlterTable
ALTER TABLE "User" ADD COLUMN "status" "UserAccountStatus" NOT NULL DEFAULT 'ACTIVE';
ALTER TABLE "User" ADD COLUMN "lastAccessAt" TIMESTAMP(3);
ALTER TABLE "User" ADD COLUMN "monthlyMeetingSecondsLimit" INTEGER;

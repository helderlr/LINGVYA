-- CreateTable
CREATE TABLE "Plan" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "monthlyMeetingSecondsLimit" INTEGER,
    "monthlyAiTokensLimit" INTEGER,
    "monthlyStorageBytesLimit" BIGINT,
    "monthlyExportCountLimit" INTEGER,
    "monthlyShareLinkLimit" INTEGER,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Plan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UserEntitlement" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "planId" TEXT NOT NULL,
    "periodStart" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "UserEntitlement_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Plan_code_key" ON "Plan"("code");

-- CreateIndex
CREATE UNIQUE INDEX "UserEntitlement_userId_key" ON "UserEntitlement"("userId");

-- CreateIndex
CREATE INDEX "UserEntitlement_planId_idx" ON "UserEntitlement"("planId");

-- AddForeignKey
ALTER TABLE "UserEntitlement" ADD CONSTRAINT "UserEntitlement_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserEntitlement" ADD CONSTRAINT "UserEntitlement_planId_fkey" FOREIGN KEY ("planId") REFERENCES "Plan"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Seed planos internos (sem cobrança)
INSERT INTO "Plan" ("id", "code", "name", "monthlyMeetingSecondsLimit", "monthlyAiTokensLimit", "monthlyStorageBytesLimit", "monthlyExportCountLimit", "monthlyShareLinkLimit", "active", "createdAt", "updatedAt")
VALUES
  ('plan_internal_test', 'internal_test', 'Teste interno', NULL, NULL, NULL, NULL, NULL, true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('plan_free', 'free', 'Gratuito (limites de teste)', 36000, 500000, 524288000, 100, 50, true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);

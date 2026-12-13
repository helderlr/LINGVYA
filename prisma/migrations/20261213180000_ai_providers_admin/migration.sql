-- CreateEnum
CREATE TYPE "BillingUnit" AS ENUM ('HOUR', 'MINUTE', 'SECOND', 'REQUEST', 'TOKEN', 'AUDIO_MINUTE', 'INFRA_HOUR');

-- CreateEnum
CREATE TYPE "CostKind" AS ENUM ('ESTIMATED', 'PROVIDER_REPORTED', 'INTERNAL', 'CONFIRMED');

-- CreateEnum
CREATE TYPE "RecurrenceKind" AS ENUM ('ONCE', 'WEEKLY');

-- CreateEnum
CREATE TYPE "FeatureKind" AS ENUM ('TRANSCRIPTION', 'TRANSLATION', 'REALTIME_AUDIO', 'LANGUAGE_ID', 'SPEAKER_ID');

-- CreateTable
CREATE TABLE "AiProviderConfig" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "serviceType" TEXT NOT NULL,
    "executionMode" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT false,
    "priority" INTEGER NOT NULL DEFAULT 100,
    "model" TEXT,
    "params" JSONB,
    "lastTestAt" TIMESTAMP(3),
    "lastTestOk" BOOLEAN,
    "lastError" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AiProviderConfig_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProviderCredential" (
    "id" TEXT NOT NULL,
    "providerCode" TEXT NOT NULL,
    "ciphertext" TEXT NOT NULL,
    "lastFour" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "updatedById" TEXT,

    CONSTRAINT "ProviderCredential_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProviderPrice" (
    "id" TEXT NOT NULL,
    "providerId" TEXT NOT NULL,
    "serviceModel" TEXT NOT NULL,
    "unit" "BillingUnit" NOT NULL,
    "priceUsd" DECIMAL(20,8) NOT NULL,
    "extraUsd" DECIMAL(20,8) NOT NULL DEFAULT 0,
    "marginPct" DECIMAL(8,4) NOT NULL DEFAULT 0,
    "validFrom" TIMESTAMP(3) NOT NULL,
    "validTo" TIMESTAMP(3),
    "active" BOOLEAN NOT NULL DEFAULT true,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProviderPrice_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FeatureProviderBinding" (
    "id" TEXT NOT NULL,
    "feature" "FeatureKind" NOT NULL,
    "providerCode" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FeatureProviderBinding_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExchangeRate" (
    "id" TEXT NOT NULL,
    "usdBrl" DECIMAL(12,6) NOT NULL,
    "source" TEXT NOT NULL,
    "capturedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ExchangeRate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CostRecord" (
    "id" TEXT NOT NULL,
    "idempotencyKey" TEXT NOT NULL,
    "userId" TEXT,
    "meetingId" TEXT,
    "providerId" TEXT,
    "feature" TEXT NOT NULL,
    "kind" "CostKind" NOT NULL,
    "unit" "BillingUnit" NOT NULL,
    "quantity" DECIMAL(20,6) NOT NULL,
    "usdAmount" DECIMAL(20,8) NOT NULL,
    "brlAmount" DECIMAL(20,8) NOT NULL,
    "fxUsdBrl" DECIMAL(12,6) NOT NULL,
    "model" TEXT,
    "metadata" JSONB,
    "occurredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CostRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UsageSchedule" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "userId" TEXT,
    "startsAt" TIMESTAMP(3) NOT NULL,
    "endsAt" TIMESTAMP(3) NOT NULL,
    "timezone" TEXT NOT NULL DEFAULT 'America/Sao_Paulo',
    "maxDurationMin" INTEGER,
    "recurrence" "RecurrenceKind" NOT NULL DEFAULT 'ONCE',
    "weekdays" JSONB NOT NULL DEFAULT '[]',
    "preferredProvider" TEXT,
    "budgetUsd" DECIMAL(20,8),
    "usageLimit" DECIMAL(20,6),
    "notifyPercents" JSONB NOT NULL DEFAULT '[80,100]',
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "UsageSchedule_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "AiProviderConfig_code_key" ON "AiProviderConfig"("code");
CREATE UNIQUE INDEX "ProviderCredential_providerCode_key" ON "ProviderCredential"("providerCode");
CREATE INDEX "ProviderPrice_providerId_active_idx" ON "ProviderPrice"("providerId", "active");
CREATE UNIQUE INDEX "FeatureProviderBinding_feature_key" ON "FeatureProviderBinding"("feature");
CREATE INDEX "ExchangeRate_capturedAt_idx" ON "ExchangeRate"("capturedAt");
CREATE UNIQUE INDEX "CostRecord_idempotencyKey_key" ON "CostRecord"("idempotencyKey");
CREATE INDEX "CostRecord_occurredAt_idx" ON "CostRecord"("occurredAt");
CREATE INDEX "CostRecord_userId_occurredAt_idx" ON "CostRecord"("userId", "occurredAt");
CREATE INDEX "CostRecord_providerId_occurredAt_idx" ON "CostRecord"("providerId", "occurredAt");
CREATE INDEX "UsageSchedule_startsAt_endsAt_idx" ON "UsageSchedule"("startsAt", "endsAt");
CREATE INDEX "UsageSchedule_userId_idx" ON "UsageSchedule"("userId");

ALTER TABLE "ProviderPrice" ADD CONSTRAINT "ProviderPrice_providerId_fkey" FOREIGN KEY ("providerId") REFERENCES "AiProviderConfig"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CostRecord" ADD CONSTRAINT "CostRecord_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "CostRecord" ADD CONSTRAINT "CostRecord_providerId_fkey" FOREIGN KEY ("providerId") REFERENCES "AiProviderConfig"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "UsageSchedule" ADD CONSTRAINT "UsageSchedule_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

INSERT INTO "AiProviderConfig" ("id", "code", "name", "serviceType", "executionMode", "active", "priority", "model", "updatedAt")
VALUES
  ('prov_openai_realtime', 'openai-realtime', 'OpenAI Realtime', 'Tradução/transcrição ao vivo', 'api_externa', true, 10, 'gpt-realtime-translate', CURRENT_TIMESTAMP),
  ('prov_openai_audio', 'openai-audio', 'OpenAI Audio API', 'Transcrição/tradução de arquivo', 'api_externa', false, 20, 'whisper-1', CURRENT_TIMESTAMP),
  ('prov_whisper', 'whisper', 'Whisper', 'Transcrição (whisper-1)', 'api_externa', false, 30, 'whisper-1', CURRENT_TIMESTAMP),
  ('prov_google_speech', 'google-speech', 'Google Cloud Speech-to-Text', 'Transcrição', 'api_externa', false, 40, 'latest_long', CURRENT_TIMESTAMP),
  ('prov_deepgram', 'deepgram', 'Deepgram', 'Transcrição em streaming', 'api_externa', false, 50, 'nova-2', CURRENT_TIMESTAMP),
  ('prov_moonshine', 'moonshine', 'Moonshine AI', 'Transcrição local/própria', 'processamento_proprio', false, 60, 'moonshine-base', CURRENT_TIMESTAMP);

INSERT INTO "FeatureProviderBinding" ("id", "feature", "providerCode", "updatedAt")
VALUES
  ('bind_transcription', 'TRANSCRIPTION', 'openai-realtime', CURRENT_TIMESTAMP),
  ('bind_translation', 'TRANSLATION', 'openai-realtime', CURRENT_TIMESTAMP),
  ('bind_realtime', 'REALTIME_AUDIO', 'openai-realtime', CURRENT_TIMESTAMP),
  ('bind_lang', 'LANGUAGE_ID', 'google-speech', CURRENT_TIMESTAMP),
  ('bind_spk', 'SPEAKER_ID', 'deepgram', CURRENT_TIMESTAMP);

INSERT INTO "ExchangeRate" ("id", "usdBrl", "source", "capturedAt", "createdAt")
VALUES ('fx_manual_seed', 5.000000, 'manual', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);

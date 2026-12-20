-- CreateTable
CREATE TABLE "system_health" (
    "id" UUID NOT NULL,
    "key" TEXT NOT NULL,
    "lastSeenAt" TIMESTAMPTZ(3) NOT NULL,
    "detail" JSONB,

    CONSTRAINT "system_health_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "system_health_key_key" ON "system_health"("key");

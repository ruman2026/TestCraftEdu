-- PRD M.12 resource samples. Grants come from the default privileges set in 0007_roles.
CREATE TABLE "resource_sample" (
    "id" UUID NOT NULL,
    "sampledAt" TIMESTAMPTZ(3) NOT NULL,
    "service" TEXT NOT NULL,
    "intervalSeconds" INTEGER NOT NULL,
    "cpuPercent" DOUBLE PRECISION NOT NULL,
    "memBytes" BIGINT NOT NULL,
    "memLimitBytes" BIGINT NOT NULL,

    CONSTRAINT "resource_sample_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "resource_sample_sampledAt_idx" ON "resource_sample"("sampledAt");
CREATE INDEX "resource_sample_service_sampledAt_idx" ON "resource_sample"("service", "sampledAt");

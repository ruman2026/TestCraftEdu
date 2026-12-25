import {
  createPrismaClient,
  DEFAULT_STUDENT_PLANS,
  uuidv7,
  writeAudit,
  type FeatureKey,
  type PrismaClient,
} from '@hsc/db';
import { baseEnvSchema, parseEnv } from '@hsc/runtime';

/**
 * Ops script: `pnpm db:seed-plans` (docs/DEPLOYMENT.md). Seeds the default student plans and their feature limits
 * (PRD I.1, I.2). INSERT-ONLY: a plan or limit that exists is left exactly as it is, so re-running never undoes an
 * admin's price or limit change. Explicit UUIDv7 ids (no database default, PRD D.1). One transaction.
 * It never seeds a bKash receiving number: that is a founder decision (Q7) and an admin action (ADM-19).
 */
export interface PlanSeedResult {
  plansCreated: number;
  plansExisting: number;
  limitsCreated: number;
}

export async function seedPlans(prisma: PrismaClient): Promise<PlanSeedResult> {
  return prisma.$transaction(async (tx) => {
    let plansCreated = 0;
    let plansExisting = 0;
    let limitsCreated = 0;
    for (const p of DEFAULT_STUDENT_PLANS) {
      let plan = await tx.plan.findUnique({ where: { code: p.code }, select: { id: true } });
      if (plan) plansExisting++;
      else {
        // `one_free_plan_per_audience`: if an admin already made another plan the active Free one, do not collide.
        if (p.isFree) {
          const other = await tx.plan.findFirst({
            where: { audience: 'STUDENT', isFree: true, status: 'ACTIVE' },
            select: { id: true },
          });
          if (other) {
            plansExisting++;
            continue;
          }
        }
        plan = await tx.plan.create({
          data: {
            id: uuidv7(),
            code: p.code,
            audience: 'STUDENT',
            nameBn: p.nameBn,
            nameEn: p.nameEn,
            priceBdt: p.priceBdt,
            durationDays: p.durationDays,
            rank: p.rank,
            isFree: p.isFree,
            isPurchasable: !p.isFree,
            status: 'ACTIVE',
            sortOrder: p.sortOrder,
          },
          select: { id: true },
        });
        plansCreated++;
      }
      for (const [featureKey, l] of Object.entries(p.limits)) {
        const r = await tx.planFeatureLimit.createMany({
          data: [
            {
              planId: plan.id,
              featureKey: featureKey as FeatureKey,
              limitValue: l.limitValue,
              period: l.period,
              enabled: l.enabled,
            },
          ],
          skipDuplicates: true,
        });
        limitsCreated += r.count;
      }
    }
    if (plansCreated + limitsCreated > 0)
      await writeAudit(tx, {
        actorId: null,
        actorRole: null,
        action: 'plans.seed',
        entityType: 'Plan',
        entityId: 'student-plans',
        after: { plansCreated, limitsCreated },
      });
    return { plansCreated, plansExisting, limitsCreated };
  });
}

async function main(): Promise<void> {
  const env = parseEnv(baseEnvSchema, process.env);
  const prisma = createPrismaClient(env.DATABASE_URL, 2);
  try {
    const r = await seedPlans(prisma);
    console.log(
      `plans: ${r.plansCreated} created, ${r.plansExisting} already present; limits: ${r.limitsCreated} created`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

if (process.argv[1] && /seed-plans\.(ts|js|mjs)$/.test(process.argv[1].replace(/\\/g, '/'))) {
  main().catch((e: unknown) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  });
}

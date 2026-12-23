import { createPrismaClient, uuidv7, writeAudit, type PrismaClient } from '@hsc/db';
import { baseEnvSchema, parseEnv } from '@hsc/runtime';
import {
  CHAPTERS,
  CURRICULUM,
  EXAM_BODIES,
  LEVEL,
  STUDY_GROUP,
  SUBJECTS,
  TOPICS,
} from './academic-seed-data';

/**
 * Ops script: `pnpm db:seed-academic` (docs/DEPLOYMENT.md). Seeds the HSC Science tree down to papers, chapters
 * and the founder-approved topics, and the exam bodies (PRD D.2).
 *
 * INSERT-ONLY for everything except topics: a row that already exists is left exactly as it is, so re-running the
 * seed never undoes an admin's rename, reorder or status change. TOPICS are the one exception (founder decision):
 * they are upserted by (chapterId, slug), so a re-run refreshes nameBn, nameEn and sortOrder from the seed file.
 * A topic's slug and status are never changed, and topics not in the seed are never touched. Explicit UUIDv7 ids
 * (the column has no database default, PRD D.1). One transaction: all or nothing.
 */
export interface SeedResult {
  created: number;
  existing: number;
  /** Topics whose nameBn / nameEn / sortOrder were refreshed from the seed file. */
  updated: number;
}

export async function seedAcademic(prisma: PrismaClient): Promise<SeedResult> {
  return prisma.$transaction(
    async (tx) => {
      let created = 0;
      let existing = 0;
      let updated = 0;
      /** Find by natural key; create only when missing. Never updates. */
      const ensure = async <T>(
        find: () => Promise<T | null>,
        make: () => Promise<T>,
      ): Promise<T> => {
        const hit = await find();
        if (hit) {
          existing++;
          return hit;
        }
        created++;
        return make();
      };

      const level = await ensure(
        () => tx.level.findUnique({ where: { code: LEVEL.code } }),
        () => tx.level.create({ data: { id: uuidv7(), ...LEVEL, sortOrder: 1 } }),
      );
      const curriculum = await ensure(
        () =>
          tx.curriculumVersion.findUnique({
            where: { levelId_code: { levelId: level.id, code: CURRICULUM.code } },
          }),
        () =>
          tx.curriculumVersion.create({ data: { id: uuidv7(), levelId: level.id, ...CURRICULUM } }),
      );
      const group = await ensure(
        () =>
          tx.studyGroup.findUnique({
            where: { levelId_code: { levelId: level.id, code: STUDY_GROUP.code } },
          }),
        () =>
          tx.studyGroup.create({
            data: { id: uuidv7(), levelId: level.id, ...STUDY_GROUP, sortOrder: 1 },
          }),
      );

      for (const [i, s] of SUBJECTS.entries()) {
        const subject = await ensure(
          () =>
            tx.subject.findUnique({
              where: {
                curriculumVersionId_code: { curriculumVersionId: curriculum.id, code: s.code },
              },
            }),
          () =>
            tx.subject.create({
              data: {
                id: uuidv7(),
                curriculumVersionId: curriculum.id,
                code: s.code,
                slug: s.slug,
                nameBn: s.nameBn,
                nameEn: s.nameEn,
                sortOrder: i + 1,
              },
            }),
        );
        await ensure(
          () =>
            tx.subjectGroup.findUnique({
              where: { subjectId_groupId: { subjectId: subject.id, groupId: group.id } },
            }),
          () =>
            tx.subjectGroup.create({
              data: { subjectId: subject.id, groupId: group.id, isCompulsory: s.isCompulsory },
            }),
        );
        for (const [j, p] of s.papers.entries()) {
          const paper = await ensure(
            () =>
              tx.paper.findUnique({
                where: { subjectId_paperNo: { subjectId: subject.id, paperNo: p.paperNo } },
              }),
            () =>
              tx.paper.create({
                data: { id: uuidv7(), subjectId: subject.id, ...p, sortOrder: j + 1 },
              }),
          );
          for (const c of CHAPTERS[s.code]?.[p.paperNo] ?? []) {
            const chapter = await ensure(
              () =>
                tx.chapter.findUnique({
                  where: { paperId_chapterNo: { paperId: paper.id, chapterNo: c.chapterNo } },
                }),
              () =>
                tx.chapter.create({
                  data: {
                    id: uuidv7(),
                    paperId: paper.id,
                    chapterNo: c.chapterNo,
                    slug: `chapter-${c.chapterNo}`,
                    nameBn: c.nameBn,
                    nameEn: c.nameEn,
                    sortOrder: c.chapterNo,
                    status: 'ACTIVE',
                  },
                }),
            );
            for (const t of TOPICS[s.code]?.[p.paperNo]?.[c.chapterNo] ?? []) {
              const hit = await tx.topic.findUnique({
                where: { chapterId_slug: { chapterId: chapter.id, slug: t.slug } },
              });
              if (!hit) {
                await tx.topic.create({
                  data: {
                    id: uuidv7(),
                    chapterId: chapter.id,
                    slug: t.slug,
                    nameBn: t.nameBn,
                    nameEn: t.nameEn,
                    sortOrder: t.sortOrder,
                    status: 'ACTIVE',
                  },
                });
                created++;
              } else if (
                hit.nameBn !== t.nameBn ||
                hit.nameEn !== t.nameEn ||
                hit.sortOrder !== t.sortOrder
              ) {
                await tx.topic.update({
                  where: { id: hit.id },
                  data: { nameBn: t.nameBn, nameEn: t.nameEn, sortOrder: t.sortOrder },
                });
                updated++;
              } else existing++;
            }
          }
        }
      }

      for (const [i, b] of EXAM_BODIES.entries()) {
        await ensure(
          () =>
            tx.examBody.findUnique({
              where: { type_code: { type: 'EDUCATION_BOARD', code: b.code } },
            }),
          () =>
            tx.examBody.create({
              data: { id: uuidv7(), type: 'EDUCATION_BOARD', ...b, sortOrder: i + 1 },
            }),
        );
      }

      if (created > 0 || updated > 0) {
        await writeAudit(tx, {
          actorId: null, // ops script: no signed-in actor
          actorRole: null,
          action: 'academic.seed',
          entityType: 'AcademicSeed',
          entityId: 'hsc-science',
          after: { created, existing, updated },
        });
      }
      return { created, existing, updated };
    },
    { timeout: 60_000 },
  );
}

async function main(): Promise<void> {
  const env = parseEnv(baseEnvSchema, process.env);
  const prisma = createPrismaClient(env.DATABASE_URL, 2);
  try {
    const r = await seedAcademic(prisma);
    console.log(
      `academic seed: ${r.created} created, ${r.updated} updated, ${r.existing} already present`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

if (process.argv[1] && /seed-academic\.(ts|js|mjs)$/.test(process.argv[1].replace(/\\/g, '/'))) {
  main().catch((e: unknown) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  });
}

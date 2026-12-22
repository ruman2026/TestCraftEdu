import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createPrismaClient, wipeAcademicForTests } from '@hsc/db';
import { seedAcademic } from './seed-academic';
import { EXAM_BODIES, SUBJECTS } from './academic-seed-data';

const prisma = createPrismaClient(process.env['TEST_DATABASE_URL'] ?? '', 2);
afterAll(async () => {
  await wipeAcademicForTests(prisma);
  await prisma.$disconnect();
});
beforeEach(async () => {
  await wipeAcademicForTests(prisma);
});

const counts = async () => ({
  level: await prisma.level.count(),
  curriculum: await prisma.curriculumVersion.count(),
  group: await prisma.studyGroup.count(),
  subject: await prisma.subject.count(),
  subjectGroup: await prisma.subjectGroup.count(),
  paper: await prisma.paper.count(),
  chapter: await prisma.chapter.count(),
  topic: await prisma.topic.count(),
  body: await prisma.examBody.count(),
});

describe('academic seed (P1-S3)', () => {
  it('creates the HSC Science tree down to 81 chapters, with no topics, and 10 exam bodies', async () => {
    const r = await seedAcademic(prisma);
    expect(r.existing).toBe(0);
    expect(await counts()).toEqual({
      level: 1,
      curriculum: 1,
      group: 1,
      subject: 5,
      subjectGroup: 5,
      paper: 9,
      chapter: 81,
      topic: 0,
      body: 10,
    });
    const cv = await prisma.curriculumVersion.findFirstOrThrow();
    expect(cv).toMatchObject({ code: 'NCTB_2013', effectiveFromYear: 2013, effectiveToYear: null });
    const ict = await prisma.subject.findFirstOrThrow({
      where: { code: 'ICT' },
      include: { papers: true },
    });
    expect(ict.papers.map((p) => [p.paperNo, p.slug])).toEqual([[0, 'single']]);
    const links = await prisma.subjectGroup.findMany({ include: { subject: true } });
    expect(Object.fromEntries(links.map((l) => [l.subject.code, l.isCompulsory]))).toEqual({
      PHY: true,
      CHEM: true,
      ICT: true,
      HMATH: false,
      BIO: false,
    });
    const all = await prisma.examBody.findUniqueOrThrow({ where: { slug: 'all-boards' } });
    expect(all).toMatchObject({ code: 'ALL_BOARDS', type: 'EDUCATION_BOARD', nameBn: 'সকল বোর্ড' });
    expect((await prisma.examBody.findUniqueOrThrow({ where: { slug: 'dhaka' } })).code).toBe(
      'DHA',
    );
    const perPaper = await prisma.paper.findMany({
      include: { subject: true, _count: { select: { chapters: true } } },
    });
    expect(
      Object.fromEntries(
        perPaper.map((p) => [`${p.subject.code}-${p.paperNo}`, p._count.chapters]),
      ),
    ).toEqual({
      'PHY-1': 10,
      'PHY-2': 11,
      'CHEM-1': 5,
      'CHEM-2': 5,
      'HMATH-1': 10,
      'HMATH-2': 10,
      'BIO-1': 12,
      'BIO-2': 12,
      'ICT-0': 6,
    });
    const ch = await prisma.chapter.findFirstOrThrow({
      where: { paper: { subject: { code: 'PHY' }, paperNo: 1 }, chapterNo: 1 },
    });
    expect(ch).toMatchObject({ slug: 'chapter-1', sortOrder: 1, status: 'ACTIVE' });
    expect(SUBJECTS).toHaveLength(5);
    expect(EXAM_BODIES).toHaveLength(10);
  });

  it('is idempotent and INSERT-ONLY: a second run changes nothing and keeps an admin rename', async () => {
    await seedAcademic(prisma);
    const before = await counts();
    await prisma.subject.updateMany({
      where: { code: 'PHY' },
      data: { nameBn: 'পরিবর্তিত', sortOrder: 99, status: 'HIDDEN' },
    });
    await prisma.examBody.updateMany({ where: { code: 'DHA' }, data: { nameEn: 'Dhaka Board' } });
    const audits = await prisma.auditLog.count({ where: { action: 'academic.seed' } });

    const r = await seedAcademic(prisma);
    expect(r.created).toBe(0);
    expect(await counts()).toEqual(before);
    const phy = await prisma.subject.findFirstOrThrow({ where: { code: 'PHY' } });
    expect(phy).toMatchObject({ nameBn: 'পরিবর্তিত', sortOrder: 99, status: 'HIDDEN' });
    expect((await prisma.examBody.findFirstOrThrow({ where: { code: 'DHA' } })).nameEn).toBe(
      'Dhaka Board',
    );
    expect(await prisma.auditLog.count({ where: { action: 'academic.seed' } })).toBe(audits); // nothing created, nothing logged
  });

  it('only fills what is missing', async () => {
    await seedAcademic(prisma);
    await prisma.examBody.deleteMany({ where: { code: 'SYL' } });
    await prisma.chapter.deleteMany({
      where: { paper: { subject: { code: 'ICT' } }, chapterNo: 6 },
    });
    const r = await seedAcademic(prisma);
    expect(r.created).toBe(2);
    expect(await prisma.chapter.count()).toBe(81);
    expect(await prisma.examBody.count()).toBe(10);
  });

  it('ids are UUIDv7', async () => {
    await seedAcademic(prisma);
    const ids = (await prisma.paper.findMany({ select: { id: true } })).map((p) => p.id);
    for (const id of ids) expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab]/);
  });
});

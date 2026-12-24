import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createPrismaClient, uuidv7, wipeAcademicForTests } from '@hsc/db';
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
  it('creates the HSC Science tree down to 81 chapters, 663 topics (PHY, CHEM, HMATH, ICT, BIO), and 10 exam bodies', async () => {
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
      topic: 663,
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
    // every chapter now has topics (FK ON DELETE RESTRICT): delete BIO 2nd Paper chapter 12's topics, then the chapter
    const bio2Ch12 = { paper: { subject: { code: 'BIO' }, paperNo: 2 }, chapterNo: 12 };
    await prisma.topic.deleteMany({ where: { chapter: bio2Ch12 } });
    await prisma.chapter.deleteMany({ where: bio2Ch12 });
    const r = await seedAcademic(prisma);
    expect(r.created).toBe(8); // 1 exam body + 1 chapter + 6 topics
    expect(r.updated).toBe(0);
    expect(await prisma.chapter.count()).toBe(81);
    expect(await prisma.examBody.count()).toBe(10);
    expect(await prisma.topic.count()).toBe(663);
    expect(await prisma.topic.count({ where: { chapter: bio2Ch12 } })).toBe(6);
  });

  it('seeds the approved PHY paper 1 topics (chapters 1-10) per chapter, in order, ACTIVE and NFC', async () => {
    await seedAcademic(prisma);
    const chapters = await prisma.chapter.findMany({
      where: { paper: { subject: { code: 'PHY' }, paperNo: 1 } },
      include: { topics: { orderBy: { sortOrder: 'asc' } } },
      orderBy: { chapterNo: 'asc' },
    });
    expect(chapters.map((c) => c.topics.length)).toEqual([6, 9, 8, 10, 8, 8, 8, 8, 9, 8]);
    for (const c of chapters) {
      expect(c.topics.map((t) => t.sortOrder)).toEqual(c.topics.map((_, i) => i + 1));
      for (const t of c.topics) {
        expect(t.status).toBe('ACTIVE');
        expect(t.slug).toMatch(/^[a-z0-9-]{2,60}$/);
        expect(t.nameBn).toBe(t.nameBn.normalize('NFC'));
        expect(t.nameEn).toBe(t.nameEn.normalize('NFC'));
      }
    }
    expect(chapters[0]?.topics[0]).toMatchObject({
      slug: 'fundamentals-scientific-method',
      nameEn: 'Fundamentals, Scientific Method & Scientists',
    });
  });

  it('seeds the approved PHY paper 2 topics (chapters 1-11) per chapter, in order, ACTIVE and NFC', async () => {
    await seedAcademic(prisma);
    const chapters = await prisma.chapter.findMany({
      where: { paper: { subject: { code: 'PHY' }, paperNo: 2 } },
      include: { topics: { orderBy: { sortOrder: 'asc' } } },
      orderBy: { chapterNo: 'asc' },
    });
    expect(chapters.map((c) => c.topics.length)).toEqual([8, 9, 9, 8, 7, 8, 7, 8, 7, 8, 6]);
    for (const c of chapters) {
      expect(c.topics.map((t) => t.sortOrder)).toEqual(c.topics.map((_, i) => i + 1));
      for (const t of c.topics) {
        expect(t.status).toBe('ACTIVE');
        expect(t.slug).toMatch(/^[a-z0-9-]{2,60}$/);
        expect(t.nameBn).toBe(t.nameBn.normalize('NFC'));
        expect(t.nameEn).toBe(t.nameEn.normalize('NFC'));
      }
    }
    expect(chapters[0]?.topics[0]).toMatchObject({
      slug: 'fundamentals-zeroth-law-thermometry',
      nameEn: 'Fundamentals, Zeroth Law & Thermometry',
    });
    expect(chapters[4]?.topics[6]).toMatchObject({ slug: 'transformer-power-transmission' });
    expect(
      await prisma.topic.count({ where: { chapter: { paper: { subject: { code: 'PHY' } } } } }),
    ).toBe(167);
  });

  it('seeds the approved CHEM paper 1 topics (chapters 1-5) per chapter, in order, ACTIVE and NFC', async () => {
    await seedAcademic(prisma);
    const chapters = await prisma.chapter.findMany({
      where: { paper: { subject: { code: 'CHEM' }, paperNo: 1 } },
      include: { topics: { orderBy: { sortOrder: 'asc' } } },
      orderBy: { chapterNo: 'asc' },
    });
    expect(chapters.map((c) => c.topics.length)).toEqual([6, 11, 10, 9, 6]);
    for (const c of chapters) {
      expect(c.topics.map((t) => t.sortOrder)).toEqual(c.topics.map((_, i) => i + 1));
      for (const t of c.topics) {
        expect(t.status).toBe('ACTIVE');
        expect(t.slug).toMatch(/^[a-z0-9-]{2,60}$/);
        expect(t.nameBn).toBe(t.nameBn.normalize('NFC'));
        expect(t.nameEn).toBe(t.nameEn.normalize('NFC'));
      }
    }
    expect(chapters[0]?.topics[0]).toMatchObject({
      slug: 'fundamentals-lab-safety-ppe',
      nameEn: 'Fundamentals, Lab Safety & PPE',
    });
    expect(chapters[4]?.topics[5]).toMatchObject({ slug: 'glass-toilet-cleaners-soaps' });
    expect(
      await prisma.topic.count({
        where: { chapter: { paper: { subject: { code: 'CHEM' }, paperNo: 1 } } },
      }),
    ).toBe(42);
  });

  it('seeds the approved CHEM paper 2 topics (chapters 1-5) per chapter, in order, ACTIVE and NFC', async () => {
    await seedAcademic(prisma);
    const chapters = await prisma.chapter.findMany({
      where: { paper: { subject: { code: 'CHEM' }, paperNo: 2 } },
      include: { topics: { orderBy: { sortOrder: 'asc' } } },
      orderBy: { chapterNo: 'asc' },
    });
    expect(chapters.map((c) => c.topics.length)).toEqual([9, 12, 8, 8, 7]);
    for (const c of chapters) {
      expect(c.topics.map((t) => t.sortOrder)).toEqual(c.topics.map((_, i) => i + 1));
      for (const t of c.topics) {
        expect(t.status).toBe('ACTIVE');
        expect(t.slug).toMatch(/^[a-z0-9-]{2,60}$/);
        expect(t.nameBn).toBe(t.nameBn.normalize('NFC'));
        expect(t.nameEn).toBe(t.nameEn.normalize('NFC'));
      }
    }
    expect(chapters[0]?.topics.map((t) => t.slug)).toEqual([
      'fundamentals-atmosphere-layers',
      'boyle-charles-avogadro-laws',
      'dalton-partial-pressure-graham',
      'kinetic-theory-rms-velocity',
      'real-gas-van-der-waals',
      'acid-base-theories-conjugate',
      'greenhouse-ozone-acid-rain',
      'water-quality-do-bod-cod',
      'heavy-metals-pollution-flue-gas',
    ]);
    expect(chapters[4]?.topics[6]).toMatchObject({ slug: 'recycling-nanotechnology-industry' });
    expect(
      await prisma.topic.count({ where: { chapter: { paper: { subject: { code: 'CHEM' } } } } }),
    ).toBe(86);
  });

  it('seeds the approved HMATH paper 1 topics (chapters 1-10) per chapter, in order, ACTIVE and NFC', async () => {
    await seedAcademic(prisma);
    const chapters = await prisma.chapter.findMany({
      where: { paper: { subject: { code: 'HMATH' }, paperNo: 1 } },
      include: { topics: { orderBy: { sortOrder: 'asc' } } },
      orderBy: { chapterNo: 'asc' },
    });
    expect(chapters.map((c) => c.topics.length)).toEqual([8, 7, 11, 9, 8, 6, 8, 7, 11, 9]);
    for (const c of chapters) {
      expect(c.topics.map((t) => t.sortOrder)).toEqual(c.topics.map((_, i) => i + 1));
      for (const t of c.topics) {
        expect(t.status).toBe('ACTIVE');
        expect(t.slug).toMatch(/^[a-z0-9-]{2,60}$/);
        expect(t.nameBn).toBe(t.nameBn.normalize('NFC'));
        expect(t.nameEn).toBe(t.nameEn.normalize('NFC'));
      }
    }
    expect(chapters[0]?.topics.map((t) => t.slug)).toEqual([
      'fundamentals-matrix-types',
      'matrix-algebra-transpose',
      'matrix-multiplication-powers',
      'determinant-evaluation-properties',
      'singular-nonsingular-matrices',
      'adjoint-inverse-matrix',
      'linear-systems-cramers-rule',
      'determinant-equations-identities',
    ]);
    expect(chapters[4]?.topics[7]).toMatchObject({ slug: 'selection-arrangement-grouping' });
    expect(chapters[5]?.topics.map((t) => t.slug)).toEqual([
      'angle-measurement-radian-degree',
      'arc-length-sector-area',
      'trigonometric-ratios-quadrants',
      'trigonometric-identities-simplification',
      'trigonometric-graphs-periodicity',
      'trigonometric-domain-range',
    ]);
    expect(chapters[9]?.topics[8]).toMatchObject({ slug: 'area-under-between-curves' });
    // the same slug may exist in different chapters (unique per chapter only)
    expect(chapters[1]?.topics[0]).toMatchObject({ slug: 'fundamentals-vector-types' });
    expect(
      await prisma.topic.count({
        where: { chapter: { paper: { subject: { code: 'HMATH' }, paperNo: 1 } } },
      }),
    ).toBe(84);
  });

  it('seeds the approved HMATH paper 2 topics (chapters 1-10) per chapter, in order, ACTIVE and NFC', async () => {
    await seedAcademic(prisma);
    const chapters = await prisma.chapter.findMany({
      where: { paper: { subject: { code: 'HMATH' }, paperNo: 2 } },
      include: { topics: { orderBy: { sortOrder: 'asc' } } },
      orderBy: { chapterNo: 'asc' },
    });
    expect(chapters.map((c) => c.topics.length)).toEqual([7, 6, 9, 9, 8, 10, 8, 8, 9, 8]);
    for (const c of chapters) {
      expect(c.topics.map((t) => t.sortOrder)).toEqual(c.topics.map((_, i) => i + 1));
      for (const t of c.topics) {
        expect(t.status).toBe('ACTIVE');
        expect(t.slug).toMatch(/^[a-z0-9-]{2,60}$/);
        expect(t.nameBn).toBe(t.nameBn.normalize('NFC'));
        expect(t.nameEn).toBe(t.nameEn.normalize('NFC'));
      }
    }
    expect(chapters[0]?.topics.map((t) => t.slug)).toEqual([
      'fundamentals-real-number-axioms',
      'intervals-number-line-representation',
      'upper-lower-bounds-supremum-infimum',
      'absolute-value-properties-equations',
      'absolute-value-inequalities',
      'linear-quadratic-rational-inequalities',
      'mean-inequalities-am-gm',
    ]);
    expect(chapters[4]?.topics[7]).toMatchObject({
      slug: 'convergence-validity-partial-fractions',
    });
    expect(chapters[5]?.topics.map((t) => t.slug)).toEqual([
      'fundamentals-conics-eccentricity',
      'parabola-standard-elements',
      'parabola-shifted-vertex-general',
      'parabola-parametric-tangent-distance',
      'ellipse-standard-eccentricity',
      'ellipse-shifted-center-equation',
      'ellipse-parametric-tangent-auxiliary',
      'hyperbola-standard-eccentricity',
      'hyperbola-shifted-center-equation',
      'hyperbola-asymptotes-rectangular',
    ]);
    expect(chapters[9]?.topics[7]).toMatchObject({ slug: 'probability-using-combinatorics' });
    expect(
      await prisma.topic.count({
        where: { chapter: { paper: { subject: { code: 'HMATH' }, paperNo: 2 } } },
      }),
    ).toBe(82);
    expect(
      await prisma.topic.count({ where: { chapter: { paper: { subject: { code: 'HMATH' } } } } }),
    ).toBe(166);
  });

  it('seeds the approved ICT topics (chapters 1-6, single paper) per chapter, in order, ACTIVE and NFC', async () => {
    await seedAcademic(prisma);
    const chapters = await prisma.chapter.findMany({
      where: { paper: { subject: { code: 'ICT' }, paperNo: 0 } },
      include: { topics: { orderBy: { sortOrder: 'asc' } } },
      orderBy: { chapterNo: 'asc' },
    });
    expect(chapters.map((c) => c.topics.length)).toEqual([9, 10, 11, 8, 10, 8]);
    for (const c of chapters) {
      expect(c.topics.map((t) => t.sortOrder)).toEqual(c.topics.map((_, i) => i + 1));
      for (const t of c.topics) {
        expect(t.status).toBe('ACTIVE');
        expect(t.slug).toMatch(/^[a-z0-9-]{2,60}$/);
        expect(t.nameBn).toBe(t.nameBn.normalize('NFC'));
        expect(t.nameEn).toBe(t.nameEn.normalize('NFC'));
        expect(t.nameBn).not.toContain('$');
      }
    }
    expect(chapters[0]?.topics.map((t) => t.slug)).toEqual([
      'fundamentals-ict-global-village',
      'global-village-communication-sectors',
      'virtual-reality-simulation',
      'artificial-intelligence-robotics',
      'cryosurgery-medical-ict',
      'biometrics-identification',
      'bioinformatics-genetic-engineering',
      'nanotechnology-space-exploration',
      'ict-ethics-cybercrime-bangladesh',
    ]);
    expect(chapters[3]?.topics.map((t) => t.slug)).toEqual([
      'fundamentals-web-design-static-dynamic',
      'website-structures-publishing',
      'html-basics-structure-tags-attributes',
      'html-text-formatting-font',
      'html-lists-ordered-unordered',
      'html-hyperlinks-navigation',
      'html-images-multimedia',
      'html-tables-and-forms',
    ]);
    expect(chapters[5]?.topics[7]).toMatchObject({ slug: 'database-security-encryption' });
    expect(
      await prisma.topic.count({ where: { chapter: { paper: { subject: { code: 'ICT' } } } } }),
    ).toBe(56);
    // every seeded topic belongs to PHY, CHEM, HMATH, ICT or BIO
    expect(
      await prisma.topic.count({
        where: {
          NOT: {
            OR: [
              { chapter: { paper: { subject: { code: 'PHY' } } } },
              { chapter: { paper: { subject: { code: 'CHEM' } } } },
              { chapter: { paper: { subject: { code: 'HMATH' } } } },
              { chapter: { paper: { subject: { code: 'ICT' } } } },
              { chapter: { paper: { subject: { code: 'BIO' } } } },
            ],
          },
        },
      }),
    ).toBe(0);
    expect(await prisma.topic.count()).toBe(663);
  });

  it('seeds the approved Biology 1st Paper topics (chapters 1-12) per chapter, in order, ACTIVE and NFC', async () => {
    await seedAcademic(prisma);
    const chapters = await prisma.chapter.findMany({
      where: { paper: { subject: { code: 'BIO' }, paperNo: 1 } },
      include: { topics: { orderBy: { sortOrder: 'asc' } } },
      orderBy: { chapterNo: 'asc' },
    });
    expect(chapters.map((c) => c.topics.length)).toEqual([11, 7, 8, 9, 8, 6, 8, 7, 10, 6, 7, 6]);
    for (const c of chapters) {
      expect(c.topics.map((t) => t.sortOrder)).toEqual(c.topics.map((_, i) => i + 1));
      for (const t of c.topics) {
        expect(t.status).toBe('ACTIVE');
        expect(t.slug).toMatch(/^[a-z0-9-]{2,40}$/);
        expect(t.nameBn).toBe(t.nameBn.normalize('NFC'));
        expect(t.nameEn).toBe(t.nameEn.normalize('NFC'));
        expect(t.nameBn).not.toContain('$');
      }
    }
    expect(chapters[0]?.topics.map((t) => t.slug)).toEqual([
      'fundamentals-cell-theory-types',
      'cell-wall-plasma-membrane',
      'ribosome-er-golgi-lysosome',
      'mitochondria-plastid',
      'centriole-cytoskeleton-vacuole',
      'nucleus-chromosome-structure',
      'dna-structure-replication',
      'rna-types-structure',
      'transcription-rna-processing',
      'genetic-code-translation',
      'gene-operon-central-dogma',
    ]);
    expect(chapters[6]?.topics.map((t) => t.slug)).toEqual([
      'gymnosperms-fundamentals-features',
      'cycas-structure-reproduction',
      'angiosperms-fundamentals-groups',
      'inflorescence-floral-morphology',
      'aestivation-placentation-fruits',
      'floral-formula-diagram',
      'poaceae-family-traits-examples',
      'malvaceae-family-traits-examples',
    ]);
    expect(chapters[11]?.topics.at(-1)).toMatchObject({ slug: 'conservation-in-situ-ex-situ' });
    expect(
      await prisma.topic.count({
        where: { chapter: { paper: { subject: { code: 'BIO' }, paperNo: 1 } } },
      }),
    ).toBe(93);
  });

  it('seeds the approved Biology 2nd Paper topics (chapters 1-12) per chapter, in order, ACTIVE and NFC', async () => {
    await seedAcademic(prisma);
    const chapters = await prisma.chapter.findMany({
      where: { paper: { subject: { code: 'BIO' }, paperNo: 2 } },
      include: { topics: { orderBy: { sortOrder: 'asc' } } },
      orderBy: { chapterNo: 'asc' },
    });
    expect(chapters.map((c) => c.topics.length)).toEqual([9, 10, 8, 9, 7, 7, 8, 9, 7, 6, 9, 6]);
    for (const c of chapters) {
      expect(c.topics.map((t) => t.sortOrder)).toEqual(c.topics.map((_, i) => i + 1));
      for (const t of c.topics) {
        expect(t.status).toBe('ACTIVE');
        expect(t.slug).toMatch(/^[a-z0-9-]{2,40}$/);
        expect(t.nameBn).toBe(t.nameBn.normalize('NFC'));
        expect(t.nameEn).toBe(t.nameEn.normalize('NFC'));
        expect(t.nameBn).not.toContain('$');
      }
    }
    expect(chapters[0]?.topics.map((t) => t.slug)).toEqual([
      'animal-diversity-taxonomy-basics',
      'classification-bases-symmetry-coelom',
      'porifera-cnidaria-platyhelminthes',
      'nematoda-mollusca-annelida',
      'arthropoda-echinodermata',
      'chordata-urochordata-cephalochordata',
      'vertebrata-agnatha-fishes',
      'amphibia-reptilia',
      'aves-mammalia',
    ]);
    expect(chapters[11]?.topics.at(-1)).toMatchObject({
      slug: 'social-behavior-honeybee-altruism',
    });
    expect(
      await prisma.topic.count({
        where: { chapter: { paper: { subject: { code: 'BIO' }, paperNo: 2 } } },
      }),
    ).toBe(95);
    expect(
      await prisma.topic.count({ where: { chapter: { paper: { subject: { code: 'BIO' } } } } }),
    ).toBe(188);
    // all 81 chapters now have seeded topics
    expect(await prisma.chapter.count()).toBe(81);
    expect(await prisma.chapter.count({ where: { topics: { none: {} } } })).toBe(0);
    expect(await prisma.topic.count()).toBe(663);
  });

  it('upserts topics by (chapterId, slug): a re-run restores names and order, never duplicates or touches others', async () => {
    await seedAcademic(prisma);
    const ch1 = await prisma.chapter.findFirstOrThrow({
      where: { paper: { subject: { code: 'PHY' }, paperNo: 1 }, chapterNo: 1 },
    });
    const ch2 = await prisma.chapter.findFirstOrThrow({
      where: { paper: { subject: { code: 'PHY' }, paperNo: 1 }, chapterNo: 2 },
    });
    const target = await prisma.topic.findUniqueOrThrow({
      where: { chapterId_slug: { chapterId: ch1.id, slug: 'units-dimensions-prefixes' } },
    });
    await prisma.topic.update({
      where: { id: target.id },
      data: { nameBn: 'ভুল', nameEn: 'Wrong', sortOrder: 40, status: 'HIDDEN' },
    });
    // an unrelated extra topic (not in the seed) and an untouched sibling
    const extra = await prisma.topic.create({
      data: {
        id: uuidv7(),
        chapterId: ch2.id,
        slug: 'admin-added',
        nameBn: 'যোগ',
        nameEn: 'Added',
        sortOrder: 99,
      },
    });
    const sibling = await prisma.topic.findUniqueOrThrow({
      where: { chapterId_slug: { chapterId: ch1.id, slug: 'measurement-errors-accuracy' } },
    });
    const r = await seedAcademic(prisma);
    expect(r).toMatchObject({ created: 0, updated: 1 });
    const fixed = await prisma.topic.findUniqueOrThrow({ where: { id: target.id } });
    expect(fixed).toMatchObject({
      nameBn: 'মৌলিক-লব্ধ একক, মাত্রা ও উপসর্গ',
      nameEn: 'Units, Dimensions & Metric Prefixes',
      sortOrder: 2,
      status: 'HIDDEN', // status is an admin decision, never reset by the seed
    });
    expect(await prisma.topic.count()).toBe(664);
    expect((await prisma.topic.findUniqueOrThrow({ where: { id: extra.id } })).nameEn).toBe(
      'Added',
    );
    const sibling2 = await prisma.topic.findUniqueOrThrow({ where: { id: sibling.id } });
    expect(sibling2.updatedAt).toEqual(sibling.updatedAt); // unchanged rows are not rewritten
    // a deleted topic is recreated; a third run is a no-op
    await prisma.topic.delete({ where: { id: sibling.id } });
    expect(await seedAcademic(prisma)).toMatchObject({ created: 1, updated: 0 });
    expect(await seedAcademic(prisma)).toMatchObject({ created: 0, updated: 0 });
  });

  it('ids are UUIDv7', async () => {
    await seedAcademic(prisma);
    const ids = (await prisma.paper.findMany({ select: { id: true } })).map((p) => p.id);
    for (const id of ids) expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab]/);
  });
});

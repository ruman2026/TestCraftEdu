import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createPrismaClient, generateReferenceCode, uuidv7, wipeAcademicForTests } from './index';

const prisma = createPrismaClient(process.env['TEST_DATABASE_URL'] ?? '', 6);
afterAll(async () => {
  await wipeAcademicForTests(prisma);
  await prisma.$disconnect();
});

const names = (n: string) => ({ nameBn: `বাংলা ${n}`, nameEn: n });

async function tree() {
  const level = await prisma.level.create({
    data: { id: uuidv7(), code: 'HSC', slug: 'hsc', ...names('HSC') },
  });
  const cv = await prisma.curriculumVersion.create({
    data: {
      id: uuidv7(),
      levelId: level.id,
      code: 'NCTB_2013',
      effectiveFromYear: 2013,
      ...names('Cur'),
    },
  });
  const group = await prisma.studyGroup.create({
    data: { id: uuidv7(), levelId: level.id, code: 'SCIENCE', ...names('Science') },
  });
  const subject = await prisma.subject.create({
    data: {
      id: uuidv7(),
      curriculumVersionId: cv.id,
      code: 'PHY',
      slug: 'physics',
      ...names('Physics'),
    },
  });
  const paper = await prisma.paper.create({
    data: { id: uuidv7(), subjectId: subject.id, paperNo: 1, slug: '1st-paper', ...names('P1') },
  });
  const chapter = await prisma.chapter.create({
    data: { id: uuidv7(), paperId: paper.id, chapterNo: 1, slug: 'ch-1', ...names('Ch1') },
  });
  const topic = await prisma.topic.create({
    data: { id: uuidv7(), chapterId: chapter.id, slug: 'topic-a', ...names('TopicA') },
  });
  return { level, cv, group, subject, paper, chapter, topic };
}

beforeEach(async () => {
  await wipeAcademicForTests(prisma);
});

describe('unique keys and formats (PRD D.2)', () => {
  it('rejects duplicate codes, slugs and numbers among siblings', async () => {
    const t = await tree();
    await expect(
      prisma.paper.create({
        data: { id: uuidv7(), subjectId: t.subject.id, paperNo: 1, slug: 'other', ...names('x') },
      }),
    ).rejects.toThrow(); // (subjectId, paperNo)
    await expect(
      prisma.chapter.create({
        data: { id: uuidv7(), paperId: t.paper.id, chapterNo: 2, slug: 'ch-1', ...names('x') },
      }),
    ).rejects.toThrow(); // (paperId, slug)
    await expect(
      prisma.topic.create({
        data: { id: uuidv7(), chapterId: t.chapter.id, slug: 'topic-a', ...names('x') },
      }),
    ).rejects.toThrow();
    await expect(
      prisma.subject.create({
        data: {
          id: uuidv7(),
          curriculumVersionId: t.cv.id,
          code: 'PHY',
          slug: 'p2',
          ...names('x'),
        },
      }),
    ).rejects.toThrow();
  });

  it('ExamBody.slug is unique across types (the /board/[body] URL has no type segment)', async () => {
    await prisma.examBody.create({
      data: {
        id: uuidv7(),
        type: 'EDUCATION_BOARD',
        code: 'DHA',
        slug: 'dhaka',
        ...names('Dhaka'),
      },
    });
    await expect(
      prisma.examBody.create({
        data: { id: uuidv7(), type: 'UNIVERSITY', code: 'DHAKA_U', slug: 'dhaka', ...names('DU') },
      }),
    ).rejects.toThrow();
    // same code under a different type is fine (unique is (type, code))
    await prisma.examBody.create({
      data: {
        id: uuidv7(),
        type: 'UNIVERSITY',
        code: 'DHA',
        slug: 'dhaka-university',
        ...names('DU'),
      },
    });
  });

  it('rejects bad slugs, codes, chapter numbers and blank names', async () => {
    const t = await tree();
    const bad = (data: object) =>
      prisma.subject.create({
        data: {
          id: uuidv7(),
          curriculumVersionId: t.cv.id,
          ...names('x'),
          code: 'OK',
          slug: 'ok',
          ...data,
        },
      });
    await expect(bad({ slug: 'Physics' })).rejects.toThrow(/subject_slug_format/);
    await expect(bad({ slug: 'a--b' })).rejects.toThrow(/subject_slug_format/);
    await expect(bad({ slug: 'পদার্থ' })).rejects.toThrow(/subject_slug_format/);
    await expect(bad({ code: 'phy' })).rejects.toThrow(/subject_code_format/);
    await expect(bad({ nameEn: '  ' })).rejects.toThrow(/subject_names_present/);
    await expect(
      prisma.chapter.create({
        data: { id: uuidv7(), paperId: t.paper.id, chapterNo: 0, slug: 'zero', ...names('x') },
      }),
    ).rejects.toThrow(/chapter_no_range/);
    await expect(
      prisma.curriculumVersion.create({
        data: {
          id: uuidv7(),
          levelId: t.level.id,
          code: 'OLD',
          effectiveFromYear: 2020,
          effectiveToYear: 2019,
          ...names('x'),
        },
      }),
    ).rejects.toThrow(/curriculum_year_order/);
  });

  it('allows only one current curriculum (effectiveToYear NULL) per level', async () => {
    const t = await tree();
    await expect(
      prisma.curriculumVersion.create({
        data: {
          id: uuidv7(),
          levelId: t.level.id,
          code: 'NEXT',
          effectiveFromYear: 2030,
          ...names('x'),
        },
      }),
    ).rejects.toThrow(/curriculum_one_current_per_level/);
    await prisma.curriculumVersion.update({
      where: { id: t.cv.id },
      data: { effectiveToYear: 2029 },
    });
    await prisma.curriculumVersion.create({
      data: {
        id: uuidv7(),
        levelId: t.level.id,
        code: 'NEXT',
        effectiveFromYear: 2030,
        ...names('x'),
      },
    });
  });
});

describe('immutable keys (founder decision Q4)', () => {
  it.each([
    [
      'level.code',
      (t: Awaited<ReturnType<typeof tree>>) =>
        prisma.level.update({ where: { id: t.level.id }, data: { code: 'SSC' } }),
    ],
    [
      'level.slug',
      (t: Awaited<ReturnType<typeof tree>>) =>
        prisma.level.update({ where: { id: t.level.id }, data: { slug: 'ssc' } }),
    ],
    [
      'subject.code',
      (t: Awaited<ReturnType<typeof tree>>) =>
        prisma.subject.update({ where: { id: t.subject.id }, data: { code: 'PHYS' } }),
    ],
    [
      'subject.slug',
      (t: Awaited<ReturnType<typeof tree>>) =>
        prisma.subject.update({ where: { id: t.subject.id }, data: { slug: 'phys' } }),
    ],
    [
      'paper.paperNo',
      (t: Awaited<ReturnType<typeof tree>>) =>
        prisma.paper.update({ where: { id: t.paper.id }, data: { paperNo: 2 } }),
    ],
    [
      'chapter.chapterNo',
      (t: Awaited<ReturnType<typeof tree>>) =>
        prisma.chapter.update({ where: { id: t.chapter.id }, data: { chapterNo: 9 } }),
    ],
    [
      'topic.slug',
      (t: Awaited<ReturnType<typeof tree>>) =>
        prisma.topic.update({ where: { id: t.topic.id }, data: { slug: 'zzz' } }),
    ],
    [
      'studygroup.code',
      (t: Awaited<ReturnType<typeof tree>>) =>
        prisma.studyGroup.update({ where: { id: t.group.id }, data: { code: 'ARTS' } }),
    ],
  ])('rejects changing %s', async (_name, run) => {
    const t = await tree();
    await expect(run(t)).rejects.toThrow(/ACADEMIC_KEY_IMMUTABLE/);
  });

  it('rejects re-parenting a node (would bypass insert-time triggers and change URLs)', async () => {
    const t = await tree();
    const p2 = await prisma.paper.create({
      data: {
        id: uuidv7(),
        subjectId: t.subject.id,
        paperNo: 2,
        slug: '2nd-paper',
        ...names('P2'),
      },
    });
    await expect(
      prisma.chapter.update({ where: { id: t.chapter.id }, data: { paperId: p2.id } }),
    ).rejects.toThrow(/ACADEMIC_KEY_IMMUTABLE/);
  });

  it('still allows names, order and status to change', async () => {
    const t = await tree();
    const s = await prisma.subject.update({
      where: { id: t.subject.id },
      data: { nameBn: 'নতুন', nameEn: 'Renamed', sortOrder: 7, status: 'ARCHIVED' },
    });
    expect(s).toMatchObject({ nameEn: 'Renamed', sortOrder: 7, status: 'ARCHIVED' });
    await prisma.subject.update({ where: { id: t.subject.id }, data: { status: 'ACTIVE' } });
  });
});

describe('paper numbering: single paper vs numbered papers', () => {
  it('a single paper (0) cannot coexist with numbered papers, in either order', async () => {
    const t = await tree(); // subject has paper 1
    await expect(
      prisma.paper.create({
        data: { id: uuidv7(), subjectId: t.subject.id, paperNo: 0, slug: 'single', ...names('S') },
      }),
    ).rejects.toThrow(/PAPER_SINGLE_EXCLUSIVE/);
    const ict = await prisma.subject.create({
      data: {
        id: uuidv7(),
        curriculumVersionId: t.cv.id,
        code: 'ICT',
        slug: 'ict',
        ...names('ICT'),
      },
    });
    await prisma.paper.create({
      data: { id: uuidv7(), subjectId: ict.id, paperNo: 0, slug: 'single', ...names('S') },
    });
    await expect(
      prisma.paper.create({
        data: { id: uuidv7(), subjectId: ict.id, paperNo: 1, slug: '1st-paper', ...names('P1') },
      }),
    ).rejects.toThrow(/PAPER_SINGLE_EXCLUSIVE/);
  });

  it('two concurrent inserts (single + 1st) cannot both succeed', async () => {
    const t = await tree();
    const empty = await prisma.subject.create({
      data: {
        id: uuidv7(),
        curriculumVersionId: t.cv.id,
        code: 'RACE',
        slug: 'race',
        ...names('Race'),
      },
    });
    for (let round = 0; round < 5; round++) {
      await prisma.paper.deleteMany({ where: { subjectId: empty.id } });
      const results = await Promise.allSettled([
        prisma.paper.create({
          data: { id: uuidv7(), subjectId: empty.id, paperNo: 0, slug: 'single', ...names('S') },
        }),
        prisma.paper.create({
          data: { id: uuidv7(), subjectId: empty.id, paperNo: 1, slug: '1st-paper', ...names('P') },
        }),
      ]);
      expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    }
  });
});

describe('SubjectGroup', () => {
  it('links a subject only to a group of the same level', async () => {
    const t = await tree();
    await prisma.subjectGroup.create({
      data: { subjectId: t.subject.id, groupId: t.group.id, isCompulsory: true },
    });
    const ssc = await prisma.level.create({
      data: { id: uuidv7(), code: 'SSC', slug: 'ssc', ...names('SSC') },
    });
    const sscGroup = await prisma.studyGroup.create({
      data: { id: uuidv7(), levelId: ssc.id, code: 'SCIENCE', ...names('Science') },
    });
    await expect(
      prisma.subjectGroup.create({ data: { subjectId: t.subject.id, groupId: sscGroup.id } }),
    ).rejects.toThrow(/SUBJECT_GROUP_LEVEL_MISMATCH/);
    await expect(
      prisma.subjectGroup.create({ data: { subjectId: t.subject.id, groupId: t.group.id } }),
    ).rejects.toThrow(); // PK (subjectId, groupId)
  });
});

describe('SyllabusVariant and items', () => {
  async function variant() {
    const t = await tree();
    const v = await prisma.syllabusVariant.create({
      data: {
        id: uuidv7(),
        curriculumVersionId: t.cv.id,
        code: 'SHORT_2022',
        appliesToExamYears: [2022, 2023],
        ...names('Short'),
      },
    });
    return { ...t, v };
  }

  it('stores chapters and topics; rejects duplicates, including the whole-chapter (null topic) case', async () => {
    const t = await variant();
    await prisma.syllabusVariantItem.create({
      data: { id: uuidv7(), variantId: t.v.id, chapterId: t.chapter.id },
    });
    await expect(
      prisma.syllabusVariantItem.create({
        data: { id: uuidv7(), variantId: t.v.id, chapterId: t.chapter.id },
      }),
    ).rejects.toThrow(); // COALESCE(topicId) unique: two NULL topics collide
    await prisma.syllabusVariantItem.create({
      data: { id: uuidv7(), variantId: t.v.id, chapterId: t.chapter.id, topicId: t.topic.id },
    });
    await expect(
      prisma.syllabusVariantItem.create({
        data: { id: uuidv7(), variantId: t.v.id, chapterId: t.chapter.id, topicId: t.topic.id },
      }),
    ).rejects.toThrow();
  });

  it('rejects a topic that is not in the item chapter (composite foreign key)', async () => {
    const t = await variant();
    const ch2 = await prisma.chapter.create({
      data: { id: uuidv7(), paperId: t.paper.id, chapterNo: 2, slug: 'ch-2', ...names('Ch2') },
    });
    await expect(
      prisma.syllabusVariantItem.create({
        data: { id: uuidv7(), variantId: t.v.id, chapterId: ch2.id, topicId: t.topic.id },
      }),
    ).rejects.toThrow(/foreign key/i);
  });

  it('rejects a chapter from another curriculum version', async () => {
    const t = await variant();
    await prisma.curriculumVersion.update({
      where: { id: t.cv.id },
      data: { effectiveToYear: 2020 },
    });
    const cv2 = await prisma.curriculumVersion.create({
      data: {
        id: uuidv7(),
        levelId: t.level.id,
        code: 'NEW',
        effectiveFromYear: 2021,
        ...names('New'),
      },
    });
    const s2 = await prisma.subject.create({
      data: {
        id: uuidv7(),
        curriculumVersionId: cv2.id,
        code: 'PHY',
        slug: 'physics',
        ...names('P'),
      },
    });
    const p2 = await prisma.paper.create({
      data: { id: uuidv7(), subjectId: s2.id, paperNo: 1, slug: '1st-paper', ...names('P1') },
    });
    const c2 = await prisma.chapter.create({
      data: { id: uuidv7(), paperId: p2.id, chapterNo: 1, slug: 'ch-1', ...names('C') },
    });
    await expect(
      prisma.syllabusVariantItem.create({
        data: { id: uuidv7(), variantId: t.v.id, chapterId: c2.id },
      }),
    ).rejects.toThrow(/VARIANT_ITEM_CURRICULUM_MISMATCH/);
  });

  it('items are frozen (delete and re-insert to change)', async () => {
    const t = await variant();
    const item = await prisma.syllabusVariantItem.create({
      data: { id: uuidv7(), variantId: t.v.id, chapterId: t.chapter.id },
    });
    await expect(
      prisma.syllabusVariantItem.update({ where: { id: item.id }, data: { topicId: t.topic.id } }),
    ).rejects.toThrow(/ACADEMIC_KEY_IMMUTABLE/);
  });
});

describe('deletes are restricted and the User.groupId foreign key', () => {
  it('cannot delete a node that has children or references', async () => {
    const t = await tree();
    await expect(prisma.paper.delete({ where: { id: t.paper.id } })).rejects.toThrow(); // has chapters
    await expect(prisma.subject.delete({ where: { id: t.subject.id } })).rejects.toThrow();
    await expect(prisma.level.delete({ where: { id: t.level.id } })).rejects.toThrow();
    await prisma.topic.delete({ where: { id: t.topic.id } }); // leaf with nothing pointing at it
  });

  it('User.groupId must reference a StudyGroup, and a group in use cannot be deleted', async () => {
    const t = await tree();
    const id = uuidv7();
    await expect(
      prisma.user.create({
        data: {
          id,
          displayName: 'T',
          email: `${id}@example.com`,
          referenceCode: generateReferenceCode(),
          groupId: uuidv7(),
        },
      }),
    ).rejects.toThrow(/foreign key/i);
    await prisma.user.create({
      data: {
        id,
        displayName: 'T',
        email: `${id}@example.com`,
        referenceCode: generateReferenceCode(),
        groupId: t.group.id,
      },
    });
    await expect(prisma.studyGroup.delete({ where: { id: t.group.id } })).rejects.toThrow();
    await prisma.user.delete({ where: { id } });
  });
});

import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createImportBatchForTests,
  createPrismaClient,
  generatePublicCode,
  generateReferenceCode,
  uuidv7,
  wipeAcademicForTests,
  wipeQuestionsForTests,
} from './index';

// P1-S5 database constraints (PRD D.4; B.1 acceptance criteria 3-5; N.4.1 fixes #9 and #10).
const prisma = createPrismaClient(process.env['TEST_DATABASE_URL'] ?? '', 6);
const H = 'a'.repeat(64);
const names = (n: string) => ({ nameBn: `বাংলা ${n}`, nameEn: n });
let authorId = '';

async function cleanAll() {
  await wipeQuestionsForTests(prisma);
  await wipeAcademicForTests(prisma);
  await prisma.user.deleteMany({ where: { email: 'q-links@example.com' } });
}

beforeEach(async () => {
  await cleanAll();
  authorId = uuidv7();
  await prisma.user.create({
    data: {
      id: authorId,
      displayName: 'L',
      email: 'q-links@example.com',
      referenceCode: generateReferenceCode(),
    },
  });
});
afterAll(async () => {
  await cleanAll();
  await prisma.$disconnect();
});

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
      ...names('C'),
    },
  });
  const subject = await prisma.subject.create({
    data: {
      id: uuidv7(),
      curriculumVersionId: cv.id,
      code: 'PHY',
      slug: 'physics',
      ...names('Phy'),
    },
  });
  const paper = await prisma.paper.create({
    data: { id: uuidv7(), subjectId: subject.id, paperNo: 1, slug: 'p1', ...names('P1') },
  });
  const paper2 = await prisma.paper.create({
    data: { id: uuidv7(), subjectId: subject.id, paperNo: 2, slug: 'p2', ...names('P2') },
  });
  const ch1 = await prisma.chapter.create({
    data: { id: uuidv7(), paperId: paper.id, chapterNo: 1, slug: 'c1', ...names('C1') },
  });
  const ch2 = await prisma.chapter.create({
    data: { id: uuidv7(), paperId: paper.id, chapterNo: 2, slug: 'c2', ...names('C2') },
  });
  const topic1 = await prisma.topic.create({
    data: { id: uuidv7(), chapterId: ch1.id, slug: 't1', ...names('T1') },
  });
  const dhaka = await prisma.examBody.create({
    data: { id: uuidv7(), type: 'EDUCATION_BOARD', code: 'DHA', slug: 'dhaka', ...names('Dhaka') },
  });
  const comilla = await prisma.examBody.create({
    data: {
      id: uuidv7(),
      type: 'EDUCATION_BOARD',
      code: 'COM',
      slug: 'comilla',
      ...names('Comilla'),
    },
  });
  const allBoards = await prisma.examBody.create({
    data: {
      id: uuidv7(),
      type: 'EDUCATION_BOARD',
      code: 'ALL_BOARDS',
      slug: 'all-boards',
      ...names('All'),
    },
  });
  const variant = await prisma.syllabusVariant.create({
    data: {
      id: uuidv7(),
      curriculumVersionId: cv.id,
      code: 'SHORT_2022',
      appliesToExamYears: [2022],
      ...names('Short'),
    },
  });
  return {
    level,
    cv,
    subject,
    paper,
    paper2,
    ch1,
    ch2,
    topic1,
    dhaka,
    comilla,
    allBoards,
    variant,
  };
}
type Tree = Awaited<ReturnType<typeof tree>>;

async function newQuestion(type: 'MCQ' | 'CQ' = 'MCQ') {
  const q = await prisma.question.create({
    data: {
      id: uuidv7(),
      publicCode: generatePublicCode(),
      type,
      importKey: `k-${uuidv7()}`.slice(0, 40),
      createdById: authorId,
    },
  });
  const v = await prisma.$transaction(async (tx) => {
    const ver = await tx.questionVersion.create({
      data: {
        id: uuidv7(),
        questionId: q.id,
        versionNo: 1,
        language: 'BN',
        stemSource: 's',
        stemHtml: '<p>s</p>',
        searchText: 's',
        duplicateHash: H,
        versionHash: H,
        mcqFormat: type === 'MCQ' ? 'STANDARD' : null,
        defaultMarks: type === 'MCQ' ? '1.00' : '1.00',
        changeKind: 'INITIAL',
        createdById: authorId,
      },
    });
    if (type === 'MCQ') {
      const ids = [1, 2].map(() => uuidv7());
      await tx.mcqOption.createMany({
        data: ids.map((id, i) => ({
          id,
          questionVersionId: ver.id,
          position: i + 1,
          bodySource: 'o',
          bodyHtml: 'o',
          searchText: 'o',
        })),
      });
      await tx.mcqAnswerKey.create({
        data: { questionVersionId: ver.id, correctOptionId: ids[0] as string },
      });
    } else {
      await tx.cqSubQuestion.create({
        data: {
          id: uuidv7(),
          questionVersionId: ver.id,
          label: 'KA',
          position: 1,
          promptSource: 'p',
          promptHtml: 'p',
          marks: '1.00',
        },
      });
    }
    return ver;
  });
  await prisma.question.update({ where: { id: q.id }, data: { currentVersionId: v.id } });
  return { q, v };
}

function source(t: Tree, over: Record<string, unknown> = {}) {
  return prisma.examSource.create({
    data: {
      id: uuidv7(),
      examBodyId: t.dhaka.id,
      levelId: t.level.id,
      curriculumVersionId: t.cv.id,
      examKind: 'HSC_BOARD',
      examYear: 2025,
      subjectId: t.subject.id,
      paperId: t.paper.id,
      section: 'MCQ',
      ...over,
    },
  });
}

function appearance(
  questionId: string,
  printedVersionId: string,
  examSourceId: string,
  sortKey: number,
  over: Record<string, unknown> = {},
) {
  return prisma.questionAppearance.create({
    data: {
      id: uuidv7(),
      questionId,
      printedVersionId,
      examSourceId,
      questionNumberLabel: String(sortKey),
      sortKey,
      createdById: authorId,
      ...over,
    },
  });
}

describe('mappings (acceptance criterion 3)', () => {
  it('a question maps to two chapters, or to none', async () => {
    const t = await tree();
    const a = await newQuestion();
    const b = await newQuestion();
    await prisma.questionAcademicMapping.createMany({
      data: [
        {
          id: uuidv7(),
          questionId: a.q.id,
          chapterId: t.ch1.id,
          isPrimary: true,
          source: 'EDITOR',
        },
        { id: uuidv7(), questionId: a.q.id, chapterId: t.ch2.id, source: 'EDITOR' },
      ],
    });
    expect(await prisma.questionAcademicMapping.count({ where: { questionId: a.q.id } })).toBe(2);
    expect(await prisma.questionAcademicMapping.count({ where: { questionId: b.q.id } })).toBe(0);
    const needsChapter = await prisma.question.findMany({
      where: { mappings: { none: {} } },
      select: { id: true },
    });
    expect(needsChapter.map((x) => x.id)).toEqual([b.q.id]);
  });

  it('rejects a duplicate (question, chapter, topic) including the NULL-topic form', async () => {
    const t = await tree();
    const a = await newQuestion();
    const row = (topicId: string | null) =>
      prisma.questionAcademicMapping.create({
        data: { id: uuidv7(), questionId: a.q.id, chapterId: t.ch1.id, topicId, source: 'IMPORT' },
      });
    await row(null);
    await expect(row(null)).rejects.toThrow(/mapping_unique/);
    await row(t.topic1.id);
    await expect(row(t.topic1.id)).rejects.toThrow(/mapping_unique/);
  });

  it('allows one primary mapping per question only', async () => {
    const t = await tree();
    const a = await newQuestion();
    await prisma.questionAcademicMapping.create({
      data: {
        id: uuidv7(),
        questionId: a.q.id,
        chapterId: t.ch1.id,
        isPrimary: true,
        source: 'EDITOR',
      },
    });
    await expect(
      prisma.questionAcademicMapping.create({
        data: {
          id: uuidv7(),
          questionId: a.q.id,
          chapterId: t.ch2.id,
          isPrimary: true,
          source: 'EDITOR',
        },
      }),
    ).rejects.toThrow(/mapping_one_primary/);
  });

  it('rejects a topic that belongs to a different chapter', async () => {
    const t = await tree();
    const a = await newQuestion();
    await expect(
      prisma.questionAcademicMapping.create({
        data: {
          id: uuidv7(),
          questionId: a.q.id,
          chapterId: t.ch2.id,
          topicId: t.topic1.id,
          source: 'EDITOR',
        },
      }),
    ).rejects.toThrow(/topicId_chapterId_fkey/);
  });
});

describe('appearances (acceptance criterion 4)', () => {
  it('lists three appearances across two boards and two years; the same appearance twice is rejected', async () => {
    const t = await tree();
    const a = await newQuestion();
    const s1 = await source(t, { examYear: 2024 });
    const s2 = await source(t, { examYear: 2025 });
    const s3 = await source(t, { examYear: 2025, examBodyId: t.comilla.id });
    await appearance(a.q.id, a.v.id, s1.id, 5);
    await appearance(a.q.id, a.v.id, s2.id, 7);
    await appearance(a.q.id, a.v.id, s3.id, 9);
    const rows = await prisma.questionAppearance.findMany({
      where: { questionId: a.q.id },
      include: { examSource: true },
    });
    expect(rows).toHaveLength(3);
    expect(new Set(rows.map((r) => r.examSource.examBodyId)).size).toBe(2);
    expect(new Set(rows.map((r) => r.examSource.examYear)).size).toBe(2);
    await expect(appearance(a.q.id, a.v.id, s1.id, 6)).rejects.toThrow(
      /QuestionAppearance_examSourceId_questionId_key/,
    );
  });

  it('keeps one question per sort position, but a reorder can swap inside one transaction', async () => {
    const t = await tree();
    const a = await newQuestion();
    const b = await newQuestion();
    const s = await source(t);
    const aa = await appearance(a.q.id, a.v.id, s.id, 1);
    const bb = await appearance(b.q.id, b.v.id, s.id, 2);
    await expect(appearance((await newQuestion()).q.id, a.v.id, s.id, 1)).rejects.toThrow();
    await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SET CONSTRAINTS "QuestionAppearance_examSourceId_sortKey_key" DEFERRED`;
      await tx.questionAppearance.update({ where: { id: aa.id }, data: { sortKey: 2 } });
      await tx.questionAppearance.update({ where: { id: bb.id }, data: { sortKey: 1 } });
    });
    expect(
      (await prisma.questionAppearance.findUniqueOrThrow({ where: { id: aa.id } })).sortKey,
    ).toBe(2);
  });

  it('refuses a printed version of another question, a type/section mismatch, and an archived source', async () => {
    const t = await tree();
    const mcq = await newQuestion('MCQ');
    const other = await newQuestion('MCQ');
    const cq = await newQuestion('CQ');
    const mcqSource = await source(t, { section: 'MCQ' });
    await expect(appearance(mcq.q.id, other.v.id, mcqSource.id, 1)).rejects.toThrow(
      /APPEARANCE_INCONSISTENT/,
    );
    await expect(appearance(cq.q.id, cq.v.id, mcqSource.id, 1)).rejects.toThrow(
      /APPEARANCE_INCONSISTENT/,
    );
    const combined = await source(t, { section: 'COMBINED', examYear: 2023 });
    await appearance(cq.q.id, cq.v.id, combined.id, 1);
    await appearance(mcq.q.id, mcq.v.id, combined.id, 2);
    await prisma.examSource.update({ where: { id: mcqSource.id }, data: { status: 'ARCHIVED' } });
    await expect(appearance(mcq.q.id, mcq.v.id, mcqSource.id, 3)).rejects.toThrow(
      /EXAMSOURCE_ARCHIVED/,
    );
  });

  it("never changes an appearance's question or source", async () => {
    const t = await tree();
    const a = await newQuestion();
    const s = await source(t);
    const s2 = await source(t, { examYear: 2020 });
    const ap = await appearance(a.q.id, a.v.id, s.id, 1);
    await expect(
      prisma.questionAppearance.update({ where: { id: ap.id }, data: { examSourceId: s2.id } }),
    ).rejects.toThrow(/APPEARANCE_KEY_IMMUTABLE/);
  });
});

describe('exam sources (fix #9)', () => {
  it('blocks a board paper with a set code and a second board source for the same paper', async () => {
    const t = await tree();
    await expect(source(t, { setCode: 'KA' })).rejects.toThrow(/board_paper_no_set/);
    await expect(source(t, { examKind: 'SSC_BOARD', setCode: 'KA' })).rejects.toThrow(
      /board_paper_no_set/,
    );
    await source(t);
    await expect(source(t)).rejects.toThrow(/examsource_natural_key/);
    // Non-board kinds may carry sets; each set is its own source.
    await source(t, { examKind: 'TEST_EXAM', setCode: 'KA' });
    await source(t, { examKind: 'TEST_EXAM', setCode: 'KHA' });
    await expect(source(t, { examKind: 'TEST_EXAM', setCode: 'KA' })).rejects.toThrow(
      /examsource_natural_key/,
    );
  });

  it('ALL_BOARDS carries a combined paper and is distinct from a named board', async () => {
    const t = await tree();
    await source(t, { examBodyId: t.allBoards.id, examYear: 2018 });
    await source(t, { examBodyId: t.dhaka.id, examYear: 2018 });
    expect(await prisma.examSource.count()).toBe(2);
  });

  it('keeps paper, curriculum, level and short syllabus consistent with the subject', async () => {
    const t = await tree();
    const otherSubject = await prisma.subject.create({
      data: {
        id: uuidv7(),
        curriculumVersionId: t.cv.id,
        code: 'CHE',
        slug: 'chem',
        ...names('Che'),
      },
    });
    const chemPaper = await prisma.paper.create({
      data: { id: uuidv7(), subjectId: otherSubject.id, paperNo: 1, slug: 'p1', ...names('CP') },
    });
    await expect(source(t, { paperId: chemPaper.id })).rejects.toThrow(/EXAMSOURCE_INCONSISTENT/);
    const level2 = await prisma.level.create({
      data: { id: uuidv7(), code: 'SSC', slug: 'ssc', ...names('SSC') },
    });
    await expect(source(t, { levelId: level2.id })).rejects.toThrow(/EXAMSOURCE_INCONSISTENT/);
    const cv2 = await prisma.curriculumVersion.create({
      data: {
        id: uuidv7(),
        levelId: level2.id,
        code: 'SSC_2010',
        effectiveFromYear: 2000,
        ...names('X'),
      },
    });
    await expect(source(t, { curriculumVersionId: cv2.id })).rejects.toThrow(
      /EXAMSOURCE_INCONSISTENT/,
    );
    const foreignVariant = await prisma.syllabusVariant.create({
      data: {
        id: uuidv7(),
        curriculumVersionId: cv2.id,
        code: 'FOREIGN_VAR',
        appliesToExamYears: [],
        ...names('V'),
      },
    });
    await expect(source(t, { syllabusVariantId: foreignVariant.id })).rejects.toThrow(
      /EXAMSOURCE_INCONSISTENT/,
    );
    const ok = await source(t, { syllabusVariantId: t.variant.id });
    expect(ok.syllabusVariantId).toBe(t.variant.id);
  });

  it("freezes a source's identity once it has appearances, but not its citation or status", async () => {
    const t = await tree();
    const a = await newQuestion();
    const s = await source(t);
    await prisma.examSource.update({ where: { id: s.id }, data: { examYear: 2026 } }); // no appearances yet
    await appearance(a.q.id, a.v.id, s.id, 1);
    await expect(
      prisma.examSource.update({ where: { id: s.id }, data: { examYear: 2027 } }),
    ).rejects.toThrow(/EXAMSOURCE_KEY_IMMUTABLE/);
    await prisma.examSource.update({
      where: { id: s.id },
      data: { citation: 'scan-1', expectedQuestionCount: 25, status: 'ARCHIVED' },
    });
  });

  it('rejects blank set codes and a non-positive expected count', async () => {
    const t = await tree();
    await expect(source(t, { examKind: 'TEST_EXAM', setCode: '  ' })).rejects.toThrow(
      /examsource_text_not_blank/,
    );
    await expect(source(t, { expectedQuestionCount: 0 })).rejects.toThrow(
      /examsource_expected_count_positive/,
    );
  });
});

describe('families (acceptance criterion 5; fix #10)', () => {
  async function family(qs: string[], rep: string | null = qs[0] ?? null) {
    const f = await prisma.questionFamily.create({
      data: { id: uuidv7(), familyKey: `fam-${uuidv7()}`.slice(0, 40), createdById: authorId },
    });
    // Explicit createdAt, 1s apart in list order: members created in the same millisecond would otherwise
    // fall back to the random part of their UUIDv7 ids for the "oldest member" tie-break.
    const base = Date.now() - qs.length * 1000;
    for (const [i, q] of qs.entries()) {
      await prisma.familyMember.create({
        data: {
          id: uuidv7(),
          familyId: f.id,
          questionId: q,
          variantType: 'REWORDED',
          addedById: authorId,
          createdAt: new Date(base + i * 1000),
        },
      });
    }
    if (rep)
      await prisma.questionFamily.update({
        where: { id: f.id },
        data: { representativeQuestionId: rep },
      });
    return f;
  }
  const release = (qid: string) =>
    prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT release_family_member(${qid}::uuid)`;
      await tx.familyMember.delete({ where: { questionId: qid } });
    });

  it('a question cannot be in two families', async () => {
    const a = await newQuestion();
    await family([a.q.id]);
    const f2 = await prisma.questionFamily.create({
      data: { id: uuidv7(), familyKey: `fam-${uuidv7()}`.slice(0, 40), createdById: authorId },
    });
    await expect(
      prisma.familyMember.create({
        data: {
          id: uuidv7(),
          familyId: f2.id,
          questionId: a.q.id,
          variantType: 'REWORDED',
          addedById: authorId,
        },
      }),
    ).rejects.toThrow(/FamilyMember_questionId_key/);
  });

  it('the representative must be a member of its own family', async () => {
    const a = await newQuestion();
    const b = await newQuestion();
    const f = await family([a.q.id], null);
    await expect(
      prisma.questionFamily.update({
        where: { id: f.id },
        data: { representativeQuestionId: b.q.id },
      }),
    ).rejects.toThrow(/FAMILY_REPRESENTATIVE_NOT_MEMBER/);
    await expect(
      prisma.questionFamily.create({
        data: {
          id: uuidv7(),
          familyKey: `fam-${uuidv7()}`.slice(0, 40),
          representativeQuestionId: a.q.id,
          createdById: authorId,
        },
      }),
    ).rejects.toThrow(/FAMILY_REPRESENTATIVE_NOT_MEMBER/);
  });

  it('deleting or moving the representative directly is refused', async () => {
    const a = await newQuestion();
    const b = await newQuestion();
    const f = await family([a.q.id, b.q.id], a.q.id);
    const f2 = await family([], null);
    await expect(prisma.familyMember.delete({ where: { questionId: a.q.id } })).rejects.toThrow(
      /FAMILY_REPRESENTATIVE_REMOVAL/,
    );
    await expect(
      prisma.familyMember.update({ where: { questionId: a.q.id }, data: { familyId: f2.id } }),
    ).rejects.toThrow(/FAMILY_REPRESENTATIVE_REMOVAL/);
    await expect(
      prisma.familyMember.update({
        where: { questionId: b.q.id },
        data: { questionId: (await newQuestion()).q.id },
      }),
    ).rejects.toThrow(/FAMILY_MEMBER_QUESTION_IMMUTABLE/);
    expect(
      (await prisma.questionFamily.findUniqueOrThrow({ where: { id: f.id } }))
        .representativeQuestionId,
    ).toBe(a.q.id);
  });

  it('removing the representative reassigns to the member with most verified appearances, then clears on the last', async () => {
    const t = await tree();
    const a = await newQuestion();
    const b = await newQuestion();
    const c = await newQuestion();
    const f = await family([a.q.id, b.q.id, c.q.id], a.q.id);
    const s1 = await source(t, { examYear: 2024 });
    const s2 = await source(t, { examYear: 2025 });
    await appearance(c.q.id, c.v.id, s1.id, 1, { verificationStatus: 'VERIFIED' });
    await appearance(c.q.id, c.v.id, s2.id, 1, { verificationStatus: 'HUMAN_CHECKED' });
    await appearance(b.q.id, b.v.id, s1.id, 2, { verificationStatus: 'VERIFIED' });
    await appearance(b.q.id, b.v.id, s2.id, 2); // unverified: does not count
    await release(a.q.id);
    const rep = () =>
      prisma.questionFamily
        .findUniqueOrThrow({ where: { id: f.id } })
        .then((x) => x.representativeQuestionId);
    expect(await rep()).toBe(c.q.id);
    expect(await prisma.question.count({ where: { id: a.q.id } })).toBe(1); // the question is untouched
    await release(c.q.id);
    expect(await rep()).toBe(b.q.id);
    await release(b.q.id);
    expect(await rep()).toBeNull();
    expect(await prisma.familyMember.count({ where: { familyId: f.id } })).toBe(0);
  });

  it('ties go to the oldest member; releasing a non-member is a no-op', async () => {
    const a = await newQuestion();
    const b = await newQuestion();
    const c = await newQuestion();
    const f = await family([a.q.id, b.q.id, c.q.id], a.q.id);
    await release(a.q.id);
    expect(
      (await prisma.questionFamily.findUniqueOrThrow({ where: { id: f.id } }))
        .representativeQuestionId,
    ).toBe(b.q.id);
    await prisma.$executeRaw`SELECT release_family_member(${(await newQuestion()).q.id}::uuid)`;
  });
});

describe('rollback_delete_question (PRD E.8 step 6)', () => {
  it('deletes a published, mapped, appearing, family question and its whole history', async () => {
    const t = await tree();
    const a = await newQuestion();
    const keep = await newQuestion();
    await prisma.question.update({ where: { id: a.q.id }, data: { status: 'PUBLISHED' } });
    const batch = await createImportBatchForTests(prisma, authorId);
    await prisma.questionAcademicMapping.create({
      data: {
        id: uuidv7(),
        questionId: a.q.id,
        chapterId: t.ch1.id,
        isPrimary: true,
        source: 'IMPORT',
      },
    });
    const s = await source(t);
    await appearance(a.q.id, a.v.id, s.id, 1, { importBatchId: batch });
    const f = await prisma.questionFamily.create({
      data: { id: uuidv7(), familyKey: `fam-${uuidv7()}`.slice(0, 40), createdById: authorId },
    });
    for (const q of [a.q.id, keep.q.id]) {
      await prisma.familyMember.create({
        data: {
          id: uuidv7(),
          familyId: f.id,
          questionId: q,
          variantType: 'REWORDED',
          addedById: authorId,
        },
      });
    }
    await prisma.questionFamily.update({
      where: { id: f.id },
      data: { representativeQuestionId: a.q.id },
    });
    await prisma.questionSearch.create({
      data: {
        questionId: a.q.id,
        currentVersionId: a.v.id,
        type: 'MCQ',
        searchText: 's',
        isPublic: false,
      },
    });

    await prisma.$transaction(
      (tx) => tx.$executeRaw`SELECT rollback_delete_question(${a.q.id}::uuid, ${batch}::uuid)`,
    );

    expect(await prisma.question.count({ where: { id: a.q.id } })).toBe(0);
    expect(await prisma.questionVersion.count({ where: { questionId: a.q.id } })).toBe(0);
    expect(await prisma.questionAppearance.count()).toBe(0);
    expect(await prisma.questionAcademicMapping.count()).toBe(0);
    expect(await prisma.questionSearch.count({ where: { questionId: a.q.id } })).toBe(0);
    expect(
      (await prisma.questionFamily.findUniqueOrThrow({ where: { id: f.id } }))
        .representativeQuestionId,
    ).toBe(keep.q.id);
    // The bypass is transaction-local: history is immutable again afterwards.
    await expect(
      prisma.questionVersion.deleteMany({ where: { questionId: keep.q.id } }),
    ).rejects.toThrow(/immutable/);
  });

  it('leaves appearances from other batches alone, so the delete fails and rolls back', async () => {
    const t = await tree();
    const a = await newQuestion();
    const s = await source(t);
    await appearance(a.q.id, a.v.id, s.id, 1, {
      importBatchId: await createImportBatchForTests(prisma, authorId),
    });
    await expect(
      prisma.$transaction(
        (tx) => tx.$executeRaw`SELECT rollback_delete_question(${a.q.id}::uuid, ${uuidv7()}::uuid)`,
      ),
    ).rejects.toThrow();
    expect(await prisma.question.count({ where: { id: a.q.id } })).toBe(1);
    expect(await prisma.questionVersion.count({ where: { questionId: a.q.id } })).toBe(1);
  });

  it('is not executable by PUBLIC', async () => {
    const rows = await prisma.$queryRaw<{ acl: string | null }[]>`
      SELECT proacl::text AS acl FROM pg_proc WHERE proname = 'rollback_delete_question'`;
    expect(rows[0]?.acl ?? '').not.toMatch(/^\{=X|,=X/);
  });
});

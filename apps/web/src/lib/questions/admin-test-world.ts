import { uuidv7, type Role } from '@hsc/db';
import type { CqContent, McqContent } from '@hsc/content-format';
import { makeUser, testPrisma } from '@/lib/auth/test-helpers';
import { createQuestion, type QuestionActor } from './service';

// Test support for the P2-S9a content-admin suites (editor, bulk, duplicates, RBAC): a small academic tree, actors with
// roles and subject assignments, and content builders. Never imported by application code.

const prisma = testPrisma();
const names = (n: string) => ({ nameBn: `বাংলা ${n}`, nameEn: n });

export async function adminTree() {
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
  const mk = async (code: string, slug: string) => {
    const subject = await prisma.subject.create({
      data: { id: uuidv7(), curriculumVersionId: cv.id, code, slug, ...names(code) },
    });
    const paper = await prisma.paper.create({
      data: { id: uuidv7(), subjectId: subject.id, paperNo: 1, slug: 'p1', ...names('P1') },
    });
    const ch1 = await prisma.chapter.create({
      data: { id: uuidv7(), paperId: paper.id, chapterNo: 1, slug: 'c1', ...names('C1') },
    });
    const ch2 = await prisma.chapter.create({
      data: { id: uuidv7(), paperId: paper.id, chapterNo: 2, slug: 'c2', ...names('C2') },
    });
    const topic = await prisma.topic.create({
      data: { id: uuidv7(), chapterId: ch1.id, slug: 't1', ...names('T1') },
    });
    return { subject, paper, ch1, ch2, topic };
  };
  const phy = await mk('PHY', 'physics');
  const che = await mk('CHE', 'chemistry');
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
  return { level, cv, phy, che, dhaka, comilla };
}
export type AdminTree = Awaited<ReturnType<typeof adminTree>>;

export async function actorWith(roles: Role[], subjectIds: string[] = []): Promise<QuestionActor> {
  const user = await makeUser(testPrisma(), { roles });
  if (subjectIds.length > 0)
    await testPrisma().editorSubjectAssignment.createMany({
      data: subjectIds.map((subjectId) => ({ userId: user.id, subjectId })),
    });
  return { user: { ...user, editorSubjectIds: subjectIds }, ipHash: null };
}

export const mcq = (o: Partial<McqContent> = {}): McqContent => ({
  type: 'MCQ',
  language: 'BN',
  stem: 'সরল ছন্দিত গতির পর্যায়কাল কোনটি? $T = 2\\pi\\sqrt{m/k}$',
  mcqFormat: 'STANDARD',
  difficulty: 'EASY',
  options: [{ text: 'ক) $T$' }, { text: 'খ) $2T$' }, { text: 'গ) $T/2$' }, { text: 'ঘ) $4T$' }],
  correctOption: 1,
  explanation: { tier: 1, concept: 'পর্যায়কাল হলো এক দোলনের সময়।', origin: 'HUMAN' },
  ...o,
});

export const cq = (stem = 'একটি বস্তু চলছে।'): CqContent => ({
  type: 'CQ',
  language: 'BN',
  stem,
  subQuestions: [
    { label: 'KA', prompt: 'বেগ কী?', marks: 1, answer: { text: 'সরণের হার', origin: 'HUMAN' } },
    {
      label: 'KHA',
      prompt: 'ত্বরণ ব্যাখ্যা করো।',
      marks: 2,
      answer: { text: 'বেগের হার', origin: 'HUMAN' },
    },
    { label: 'GA', prompt: 'নির্ণয় করো।', marks: 3 },
    { label: 'GHA', prompt: 'বিশ্লেষণ করো।', marks: 4 },
  ],
});

export async function newQuestion(
  actor: QuestionActor,
  content: McqContent | CqContent = mcq(),
  over: Partial<Parameters<typeof createQuestion>[2]> = {},
) {
  const r = await createQuestion(testPrisma(), actor, { content, ...over });
  if (!r.ok) throw new Error(`create failed: ${r.error} ${JSON.stringify(r.issues)}`);
  return r;
}

/** A submitted attempt on `questionId` pinned to `versionId`, the shape a student's finished exam has. */
export async function submittedAttemptOn(
  userId: string,
  questionId: string,
  versionId: string,
  status: 'SUBMITTED' | 'IN_PROGRESS' = 'SUBMITTED',
) {
  const p = testPrisma();
  const exam = await p.exam.create({
    data: {
      id: uuidv7(),
      kind: 'CUSTOM',
      title: 't',
      ownerType: 'STUDENT',
      createdById: userId,
      durationSeconds: 600,
      status: 'PUBLISHED',
    },
  });
  const now = new Date();
  const attempt = await p.examAttempt.create({
    data: {
      id: uuidv7(),
      examId: exam.id,
      userId,
      attemptNo: 1,
      status,
      startedAt: now,
      deadlineAt: new Date(now.getTime() + 600_000),
      ...(status === 'SUBMITTED' ? { submittedAt: now, submitSource: 'USER' as const } : {}),
      activeDeviceId: 'dev',
      activeDeviceSince: now,
    },
  });
  const options = await p.mcqOption.findMany({
    where: { questionVersionId: versionId },
    select: { id: true },
  });
  const item = await p.attemptItem.create({
    data: {
      id: uuidv7(),
      attemptId: attempt.id,
      position: 1,
      questionId,
      questionVersionId: versionId,
      optionOrder: options.map((o) => o.id),
      marks: '1',
      negativeMarks: '0',
    },
  });
  return { examId: exam.id, attemptId: attempt.id, itemId: item.id };
}

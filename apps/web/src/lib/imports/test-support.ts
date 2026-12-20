import { uuidv7, wipeAcademicForTests, wipeQuestionsForTests } from '@hsc/db';
import type { AuthUser } from '@/lib/auth/authorize';
import { makeUser, testPrisma, wipeUsers } from '@/lib/auth/test-helpers';
import { beginCommit, createBatch, runCommit, runValidation } from './batch';

// Shared builders for the import integration tests (real PostgreSQL).
export const prisma = testPrisma();
const names = (n: string) => ({ nameBn: `বাংলা ${n}`, nameEn: n });

/** Live binding: tests read the current admin after `resetWorld()`. */
export let admin: AuthUser;

export async function tree() {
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
      ...names('Physics'),
    },
  });
  const paper = await prisma.paper.create({
    data: { id: uuidv7(), subjectId: subject.id, paperNo: 1, slug: 'p1', ...names('P1') },
  });
  const ch1 = await prisma.chapter.create({
    data: { id: uuidv7(), paperId: paper.id, chapterNo: 1, slug: 'c1', ...names('C1') },
  });
  await prisma.chapter.create({
    data: { id: uuidv7(), paperId: paper.id, chapterNo: 2, slug: 'c2', ...names('C2') },
  });
  await prisma.topic.create({
    data: { id: uuidv7(), chapterId: ch1.id, slug: 'kinetic-energy', ...names('KE') },
  });
  await prisma.examBody.create({
    data: { id: uuidv7(), type: 'EDUCATION_BOARD', code: 'DHA', slug: 'dhaka', ...names('Dhaka') },
  });
  return { subject, paper, ch1 };
}

export async function wipe() {
  await wipeQuestionsForTests(prisma);
  await wipeUsers(prisma);
  await wipeAcademicForTests(prisma);
}

/** Empty database + the academic tree + a Content Admin (call from beforeEach). */
export async function resetWorld() {
  await wipe();
  await tree();
  admin = await makeUser(prisma, { roles: ['CONTENT_ADMIN'] });
}

export const mcq = (n: number, over: Record<string, unknown> = {}) => ({
  importKey: `hsc-phy1-dha2025-mcq-${String(n).padStart(2, '0')}`,
  type: 'MCQ',
  language: 'BN',
  stem: `প্রশ্ন নম্বর ${n}: একটি বস্তুর গতিশক্তি নির্ণয় করো ($m = ${n}\\,\\text{kg}$)।`,
  options: [
    { text: '$3\\,\\text{J}$' },
    { text: '$6\\,\\text{J}$' },
    { text: '$9\\,\\text{J}$' },
    { text: '$18\\,\\text{J}$' },
  ],
  answer: { correctOption: 3, keySource: 'BOOK_KEY' },
  explanation: { tier: 1, concept: `ধারণা ${n}`, origin: 'HUMAN' },
  ...over,
});
export const cq = (n: number, over: Record<string, unknown> = {}) => ({
  importKey: `hsc-phy1-dha2025-cq-${String(n).padStart(2, '0')}`,
  type: 'CQ',
  language: 'BN',
  stem: `উদ্দীপক ${n}: একটি কণা বৃত্তাকার পথে ঘুরছে।`,
  subQuestions: [
    { label: 'KA', prompt: 'কেন্দ্রমুখী বল কী?', marks: 1 },
    { label: 'KHA', prompt: 'ব্যাখ্যা করো।', marks: 2 },
    { label: 'GA', prompt: 'গণনা করো।', marks: 3 },
    { label: 'GHA', prompt: 'বিশ্লেষণ করো।', marks: 4 },
  ],
  ...over,
});
export const appearance = (q: number, over: Record<string, unknown> = {}) => ({
  body: 'DHA',
  examKind: 'HSC_BOARD',
  year: 2025,
  subject: 'PHY',
  paper: 1,
  section: 'MCQ',
  set: null,
  questionNumber: String(q),
  sortKey: q,
  citation: `HSC 2025 Dhaka Physics 1st Paper MCQ, Q${q}`,
  ...over,
});
export const mapping = {
  subject: 'PHY',
  paper: 1,
  chapter: 1,
  topic: 'kinetic-energy',
  primary: true,
};
export const file = (records: unknown[], extra: Record<string, unknown> = {}) => ({
  schemaVersion: '1.0',
  mode: 'UPSERT',
  batchLabel: 'test',
  records,
  ...extra,
});

export async function upload(doc: unknown, user = admin) {
  const r = await createBatch(prisma, user, {
    fileName: 'test.json',
    bytes: Buffer.from(JSON.stringify(doc)),
  });
  if (!r.ok) throw new Error(`upload failed: ${r.error}`);
  await runValidation(prisma, r.batchId);
  return r;
}
export async function commit(batchId: string, user = admin) {
  const b = await beginCommit(prisma, user, batchId);
  if (!b.ok) throw new Error(`begin failed: ${b.error}`);
  await runCommit(prisma, batchId);
  return prisma.importBatch.findUniqueOrThrow({
    where: { id: batchId },
    select: { status: true, counts: true },
  });
}
export async function importFile(doc: unknown) {
  const r = await upload(doc);
  const batch = await commit(r.batchId);
  return { ...r, batch };
}
export const rowsOf = (batchId: string) =>
  prisma.importRow.findMany({ where: { batchId }, orderBy: { rowIndex: 'asc' } });
export const actions = async (batchId: string) => (await rowsOf(batchId)).map((r) => r.action);
export const codes = (row: { messages: unknown }) =>
  (row.messages as Array<{ code: string }>).map((m) => m.code);

/** Row counts of every content table, plus every hash: B.1 criterion 1 compares these before and after. */
export async function snapshot() {
  const versions = await prisma.questionVersion.findMany({
    orderBy: [{ questionId: 'asc' }, { versionNo: 'asc' }],
    select: { questionId: true, versionNo: true, duplicateHash: true, versionHash: true },
  });
  return {
    questions: await prisma.question.count(),
    versions,
    options: await prisma.mcqOption.count(),
    subQuestions: await prisma.cqSubQuestion.count(),
    mappings: await prisma.questionAcademicMapping.count(),
    appearances: await prisma.questionAppearance.count(),
    sources: await prisma.examSource.count(),
    families: await prisma.familyMember.count(),
    stimuli: await prisma.stimulusGroup.count(),
  };
}

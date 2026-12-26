import {
  appearance,
  cq,
  file,
  importFile,
  mapping,
  mcq,
  prisma,
  resetWorld,
} from '@/lib/imports/test-support';

// Test support only (never imported by app code): a small published world for the public browse and reveal
// tests, imported through the real import path. Every answer-bearing string carries the marker "GOLD-" so a leak
// test can search serialized output for it.

export const MARK = 'GOLD-';
const STIM = 'stim-public-test';

const rich = (n: number) => ({
  tier: 1,
  concept: `${MARK}CONCEPT-${n}`,
  reasoning: `${MARK}REASONING-${n}`,
  optionNotes: [1, 2, 3, 4].map((i) => `${MARK}NOTE-${n}-${i}`),
  origin: 'HUMAN',
});
const published = (n: number, over: Record<string, unknown> = {}) =>
  mcq(n, {
    publish: true,
    mappings: [mapping],
    appearances: [appearance(n)],
    explanation: rich(n),
    ...over,
  });

/** Question numbers by role. Appearance sortKey = number. MCQ source: 1..21 + 25 public. */
export const PLAIN = Array.from({ length: 18 }, (_, i) => i + 1);
export const BLOCK = [19, 20, 21];
export const DRAFT = 22;
export const SAMPLE = 23;
export const EXAM_ONLY = 24;
export const LAST = 25;
export const PUBLIC_MCQ = [...PLAIN, ...BLOCK, LAST];

export function worldDoc() {
  const records = [
    ...PLAIN.map((n) => published(n)),
    ...BLOCK.map((n, i) => published(n, { stimulus: { stimulusKey: STIM, order: i + 1 } })),
    published(DRAFT, { publish: false }),
    published(SAMPLE, { isSample: true }),
    published(EXAM_ONLY, { examOnly: true }),
    published(LAST),
    cq(1, {
      publish: true,
      mappings: [mapping],
      appearances: [appearance(1, { section: 'CQ' })],
      subQuestions: [
        {
          label: 'KA',
          prompt: 'কেন্দ্রমুখী বল কী?',
          marks: 1,
          answer: { text: `${MARK}CQ-KA`, origin: 'HUMAN' },
        },
        {
          label: 'KHA',
          prompt: 'ব্যাখ্যা করো।',
          marks: 2,
          answer: { text: `${MARK}CQ-KHA`, origin: 'HUMAN' },
        },
        {
          label: 'GA',
          prompt: 'গণনা করো।',
          marks: 3,
          answer: { text: `${MARK}CQ-GA`, origin: 'HUMAN' },
        },
        {
          label: 'GHA',
          prompt: 'বিশ্লেষণ করো।',
          marks: 4,
          answer: { text: `${MARK}CQ-GHA`, origin: 'HUMAN' },
        },
      ],
    }),
  ];
  return file(records, {
    stimuli: [{ stimulusKey: STIM, body: 'নিচের উদ্দীপকটি পড়ো এবং প্রশ্নগুলোর উত্তর দাও।' }],
  });
}

/**
 * Open every chapter to everyone (P2-S10a): the free preview default becomes 100%. The browse, reveal and practice suites
 * test the public read side against a fully open world; the preview gating itself is tested in gating.int.test.ts, which
 * sets its own percentages. A suite that clears `AppSetting` between tests calls this again afterwards.
 */
export const openChapters = () =>
  prisma.appSetting.upsert({
    where: { key: 'defaultFreeChapterPreviewPercent' },
    create: { key: 'defaultFreeChapterPreviewPercent', value: 100 },
    update: { value: 100 },
  });

/** Import the world; returns publicCode by question number (MCQ) and for the CQ. Chapters start fully open. */
export async function buildPublicWorld() {
  await resetWorld();
  await openChapters();
  const r = await importFile(worldDoc());
  if (r.batch.status !== 'COMMITTED') {
    const bad = await prisma.importRow.findMany({
      where: { batchId: r.batchId, action: 'ERROR' },
      select: { rowIndex: true, messages: true },
    });
    throw new Error(`world import ${r.batch.status}: ${JSON.stringify(bad)}`);
  }
  const rows = await prisma.question.findMany({ select: { importKey: true, publicCode: true } });
  const code = (key: string) => rows.find((q) => q.importKey === key)?.publicCode as string;
  const mcqCode = (n: number) => code(`hsc-phy1-dha2025-mcq-${String(n).padStart(2, '0')}`);
  return { mcqCode, cqCode: code('hsc-phy1-dha2025-cq-01') };
}

/* eslint-disable @typescript-eslint/no-explicit-any -- tests poke at loosely typed JSON records */
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import ExcelJS from 'exceljs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Batch } from '../lib/batch';
import {
  OpenAiCompatSolver,
  extractJson,
  runPool,
  solverFromEnv,
  type Solver,
} from '../lib/solver';
import { applyReviewRows, readReviewSheet } from './apply-review';
import { compareBatch } from './compare';
import { lintBatch } from './lint';
import { buildReport, chooseSample } from './report';
import { solveBatch } from './solve';

let dir: string;
beforeAll(async () => void (dir = await mkdtemp(join(tmpdir(), 'cc2-'))));
afterAll(async () => rm(dir, { recursive: true, force: true }));

// ───────── fixtures ─────────
const mcq = (key: string, over: Record<string, unknown> = {}): any => ({
  importKey: key,
  type: 'MCQ',
  language: 'BN',
  stem: 'বলের একক কী?',
  options: [{ text: 'নিউটন' }, { text: 'জুল' }, { text: 'ওয়াট' }, { text: 'পাস্কাল' }],
  answer: { correctOption: 1, keySource: 'BOOK_KEY' },
  explanation: { tier: 1, origin: 'HUMAN', concept: 'SECRET-EXPLANATION-TEXT' },
  ...over,
});
const cq = (key: string, answerText: string | null, over: Record<string, unknown> = {}): any => ({
  importKey: key,
  type: 'CQ',
  language: 'BN',
  stem: 'উদ্দীপক: একটি বস্তুর ভর ২ kg।',
  subQuestions: [
    {
      label: 'KA',
      prompt: 'বল কী?',
      marks: 1,
      ...(answerText ? { answer: { text: answerText, origin: 'HUMAN', sourceRef: 'পৃ. ১' } } : {}),
    },
    {
      label: 'KHA',
      prompt: 'বেগ কত?',
      marks: 2,
      answer: { text: 'SECRET-CQ-ANSWER 5 m/s', origin: 'HUMAN' },
    },
  ],
  ...over,
});
const batch = (...records: any[]): Batch =>
  ({ schemaVersion: '1.0', mode: 'CREATE_ONLY', records }) as Batch;

class FakeSolver implements Solver {
  prompts: string[] = [];
  constructor(
    readonly label: string,
    private readonly reply: (user: string) => unknown,
  ) {}
  async complete(req: { system: string; user: string }): Promise<string> {
    this.prompts.push(req.user);
    const r = this.reply(req.user);
    if (r instanceof Error) throw r;
    return '```json\n' + JSON.stringify(r) + '\n```';
  }
}
const mcqReply = (answer: number, confidence = 'HIGH', numericResult: number | null = null) => ({
  answer,
  confidence,
  solution: 'ধাপ',
  numericResult,
});

/** Records with a prepared solve state (what `solve` would have written). */
const withSolve = (rec: any, solve: any): any => (
  (rec._cli = { ...(rec._cli ?? {}), solve: { promptVersion: 'x', ...solve } }),
  rec
);
const m = (answer: number, confidence = 'HIGH', numericResult: number | null = null) => ({
  answer,
  confidence,
  solution: '',
  numericResult,
  model: 'fake',
});
const status = (b: Batch, i = 0) => (b.records[i] as any).triage.status as string;
const codes = (b: Batch, i = 0) => ((b.records[i] as any).triage.codes ?? []) as string[];

// ───────── provider layer ─────────
describe('OpenAI-compatible solver', () => {
  const ok = (text: string) =>
    new Response(JSON.stringify({ choices: [{ message: { content: text } }] }), { status: 200 });
  const cfg = { baseUrl: 'https://example.test/v1/', apiKey: 'sk-secret', model: 'm1' };

  it('posts to {base}/chat/completions with a bearer key and returns the text', async () => {
    let seen: any;
    const s = new OpenAiCompatSolver(
      cfg,
      {},
      (async (url: string, init: any) => ((seen = { url, init }), ok('hi'))) as any,
    );
    expect(await s.complete({ system: 's', user: 'u' })).toBe('hi');
    expect(seen.url).toBe('https://example.test/v1/chat/completions');
    expect(seen.init.headers.authorization).toBe('Bearer sk-secret');
    expect(s.label).toBe('openai-compat:m1');
  });

  it('retries 429 (honouring Retry-After) and 5xx with backoff, then succeeds', async () => {
    const waits: number[] = [];
    const replies = [
      new Response('', { status: 429, headers: { 'retry-after': '2' } }),
      new Response('', { status: 503 }),
      ok('done'),
    ];
    const s = new OpenAiCompatSolver(
      cfg,
      { sleep: async (ms) => void waits.push(ms), baseDelayMs: 100 },
      (async () => replies.shift()!) as any,
    );
    expect(await s.complete({ system: '', user: '' })).toBe('done');
    expect(waits).toEqual([2000, 200]);
  });

  it('retries network errors, never retries a 400, gives up after maxRetries, and never leaks the key', async () => {
    let n = 0;
    const flaky = new OpenAiCompatSolver(cfg, { sleep: async () => {} }, (async () =>
      n++ === 0 ? Promise.reject(new Error('boom')) : ok('x')) as any);
    expect(await flaky.complete({ system: '', user: '' })).toBe('x');

    let calls = 0;
    const bad = new OpenAiCompatSolver(
      cfg,
      { sleep: async () => {} },
      (async () => (calls++, new Response('sk-secret in body', { status: 400 }))) as any,
    );
    await expect(bad.complete({ system: '', user: '' })).rejects.toThrow('HTTP 400');
    expect(calls).toBe(1);

    calls = 0;
    const down = new OpenAiCompatSolver(
      cfg,
      { sleep: async () => {}, maxRetries: 2 },
      (async () => (calls++, new Response('', { status: 500 }))) as any,
    );
    const err = await down.complete({ system: '', user: '' }).catch((e) => e as Error);
    expect(calls).toBe(3);
    expect(String((err as Error).message)).not.toContain('sk-secret');
  });

  it('solverFromEnv reads AI_* / AI_DOUBLE_* and explains what is missing', () => {
    const env = {
      AI_BASE_URL: 'https://a/v1',
      AI_API_KEY: 'k',
      AI_MODEL: 'big',
      AI_DOUBLE_BASE_URL: 'https://b/v1',
      AI_DOUBLE_API_KEY: 'k2',
      AI_DOUBLE_MODEL: 'small',
    };
    expect(solverFromEnv('primary', 'openai-compat', env).label).toBe('openai-compat:big');
    expect(solverFromEnv('double', 'openai-compat', env).label).toBe('openai-compat:small');
    expect(() => solverFromEnv('primary', 'openai-compat', { AI_MODEL: 'x' })).toThrow(
      'AI_BASE_URL',
    );
    expect(() => solverFromEnv('double', 'openai-compat', { AI_MODEL: 'x' })).toThrow(
      'AI_DOUBLE_MODEL',
    );
    expect(
      solverFromEnv('primary', 'anthropic', { AI_MODEL: 'claude-x', ANTHROPIC_API_KEY: 'k' }).label,
    ).toBe('anthropic:claude-x');
    expect(() => solverFromEnv('primary', 'anthropic', { AI_MODEL: 'claude-x' })).toThrow(
      'ANTHROPIC_API_KEY',
    );
  });

  it('runPool bounds concurrency and paces with delay', async () => {
    let live = 0;
    let peak = 0;
    const sleeps: number[] = [];
    await runPool(
      [1, 2, 3, 4, 5],
      { concurrency: 2, delayMs: 50, sleep: async (ms) => void sleeps.push(ms) },
      async () => {
        peak = Math.max(peak, ++live);
        await new Promise((r) => setTimeout(r, 5));
        live--;
      },
    );
    expect(peak).toBe(2);
    expect(sleeps.length).toBeGreaterThan(0);
    expect(sleeps.every((x) => x === 50)).toBe(true);
  });

  it('extractJson tolerates fences and chatter', () => {
    expect(extractJson('sure!\n```json\n{"a":1}\n```')).toEqual({ a: 1 });
    expect(() => extractJson('no json')).toThrow();
  });
});

// ───────── solve ─────────
describe('solve', () => {
  it('never sends the key, explanation or CQ answers; covers MCQ and every CQ sub-question', async () => {
    const b = batch(mcq('mcq-key-0001'), cq('cq-key-00001', 'SECRET-CQ-ANSWER-KA'));
    const fake = new FakeSolver('fake:m', (u) =>
      u.includes('Options:') ? mcqReply(1) : { answer: 'উত্তর', keyFacts: [], confidence: 'HIGH' },
    );
    const r = await solveBatch(b, { primary: fake });
    expect(r).toMatchObject({ solved: 2, failed: 0 });
    expect(fake.prompts).toHaveLength(3); // 1 MCQ + 2 CQ sub-questions
    const all = fake.prompts.join('\n');
    expect(all).not.toMatch(/SECRET|correctOption|keySource|BOOK_KEY/);
    expect(all).toContain('নিউটন');
    expect(all).toContain('বেগ কত?');
    // CQ sub-question prompts carry only the stimulus and that sub-question, not its sibling
    expect(fake.prompts.find((p) => p.includes('বল কী?'))).not.toContain('বেগ কত?');
    expect(((b.records[1] as any)._cli.solve.cq as any[]).map((c) => c.label)).toEqual([
      'KA',
      'KHA',
    ]);
    expect((b.cli as any).modelLabels).toEqual(['fake:m']);
    expect((b.cli as any).promptVersion).toContain('solve-mcq/1');
  });

  it('includes the passage for a stimulus MCQ', async () => {
    const b = batch(mcq('mcq-stim-0001', { stimulus: { stimulusKey: 'stim-0001', order: 1 } }));
    (b as any).stimuli = [{ stimulusKey: 'stim-0001', body: 'PASSAGE-BODY' }];
    const fake = new FakeSolver('fake:m', () => mcqReply(1));
    await solveBatch(b, { primary: fake });
    expect(fake.prompts[0]).toContain('PASSAGE-BODY');
  });

  it('--double runs the second solver only for calculation / chemistry', async () => {
    const calc = mcq('mcq-calc-0001', { options: [{ text: '5 m/s' }, { text: '6 m/s' }] });
    const fact = mcq('mcq-fact-0001');
    const b = batch(calc, fact);
    const first = new FakeSolver('p:a', (u) =>
      u.includes('5 m/s') ? mcqReply(1, 'HIGH', 5) : mcqReply(1),
    );
    const second = new FakeSolver('p:b', () => mcqReply(1));
    await solveBatch(b, { primary: first, double: second });
    expect(second.prompts).toHaveLength(1);
    expect((b.records[0] as any)._cli.solve.double.model).toBe('p:b');
    expect((b.records[1] as any)._cli.solve.double).toBeUndefined();
    expect((b.cli as any).modelLabels).toEqual(['p:a', 'p:b']);
  });

  it('records a failure per record, keeps going, and retries only failures next time', async () => {
    const b = batch(mcq('mcq-ok-000001'), mcq('mcq-bad-00001', { stem: 'BAD' }));
    let fail = true;
    const fake = new FakeSolver('f', (u) =>
      u.includes('BAD') && fail ? new Error('HTTP 500') : mcqReply(1),
    );
    const r1 = await solveBatch(b, { primary: fake });
    expect(r1).toMatchObject({ solved: 1, failed: 1 });
    fail = false;
    const r2 = await solveBatch(b, { primary: fake });
    expect(r2).toMatchObject({ solved: 1, skipped: 1, failed: 0 });
    expect(fake.prompts.filter((p) => p.includes('বলের একক')).length).toBe(1); // the good record was not re-asked
  });

  it('rejects an out-of-range answer', async () => {
    const b = batch(mcq('mcq-range-0001'));
    const r = await solveBatch(b, { primary: new FakeSolver('f', () => mcqReply(9)) });
    expect(r.failed).toBe(1);
  });
});

// ───────── compare (PRD F.4) ─────────
describe('compare', () => {
  it('keyed + AI agrees HIGH → GREEN; agrees MEDIUM → YELLOW', () => {
    const b = batch(
      withSolve(mcq('mcq-a-000001'), { mcq: m(1) }),
      withSolve(mcq('mcq-b-000001'), { mcq: m(1, 'MEDIUM') }),
    );
    compareBatch(b);
    expect(status(b, 0)).toBe('GREEN');
    expect(status(b, 1)).toBe('YELLOW');
    expect((b.records[0] as any).triage).toMatchObject({ aiAnswer: 1, aiConfidence: 'HIGH' });
  });

  it('acceptance #8: AI ≠ book key → KEY_MISMATCH, RED', () => {
    const b = batch(withSolve(mcq('mcq-k-000001'), { mcq: m(2) }));
    compareBatch(b);
    expect(status(b)).toBe('RED');
    expect(codes(b)).toContain('KEY_MISMATCH');
  });

  it('keyed: a disagreeing double solve is RED too; agreeing doubles stay GREEN', () => {
    const b = batch(
      withSolve(mcq('mcq-d-000001'), { mcq: m(1), double: m(3) }),
      withSolve(mcq('mcq-e-000001'), { mcq: m(1), double: m(1) }),
    );
    compareBatch(b);
    expect(status(b, 0)).toBe('RED');
    expect(status(b, 1)).toBe('GREEN');
  });

  it('NO_REFERENCE_KEY: HIGH → YELLOW; LOW, MEDIUM or double disagreement → RED; the placeholder key is ignored', () => {
    const none = (k: string) => mcq(k, { answer: { correctOption: 1, keySource: 'NONE' } });
    const b = batch(
      withSolve(none('mcq-n1-00001'), { mcq: m(2) }), // AI says 2 HIGH; placeholder 1 must NOT cause KEY_MISMATCH
      withSolve(none('mcq-n2-00001'), { mcq: m(2, 'LOW') }),
      withSolve(none('mcq-n3-00001'), { mcq: m(2), double: m(3) }),
      withSolve(none('mcq-n4-00001'), { mcq: m(2, 'MEDIUM') }),
    );
    compareBatch(b);
    expect([0, 1, 2, 3].map((i) => status(b, i))).toEqual(['YELLOW', 'RED', 'RED', 'RED']);
    expect(codes(b, 0)).toEqual(['NO_REFERENCE_KEY']);
    expect(codes(b, 0)).not.toContain('KEY_MISMATCH');
    expect(codes(b, 2)).toContain('DOUBLE_DISAGREE');
  });

  it('CALC_MISMATCH when the recomputed number differs from the chosen option', () => {
    const rec = mcq('mcq-c-000001', { options: [{ text: '5 m/s' }, { text: '6 m/s' }] });
    const b = batch(withSolve(rec, { mcq: m(1, 'HIGH', 7.5) }));
    compareBatch(b);
    expect(codes(b)).toContain('CALC_MISMATCH');
    expect(status(b)).toBe('RED');
    const ok = batch(
      withSolve(mcq('mcq-c-000002', { options: [{ text: '5 m/s' }, { text: '6' }] }), {
        mcq: m(1, 'HIGH', 5),
      }),
    );
    compareBatch(ok);
    expect(status(ok)).toBe('GREEN');
  });

  it("deterministic reds from validate/normalize stay Red; other commands' yellow codes stop Green", () => {
    const a = withSolve(mcq('mcq-r-000001'), { mcq: m(1) });
    a.triage = { status: 'RED', codes: ['BIJOY_DETECTED'] };
    const y = withSolve(mcq('mcq-y-000001'), { mcq: m(1) });
    y.triage = { status: 'NOT_RUN', codes: ['LABEL_NORMALIZED'] };
    const b = batch(a, y);
    compareBatch(b);
    expect([status(b, 0), status(b, 1)]).toEqual(['RED', 'YELLOW']);
    expect(codes(b, 0)).toContain('BIJOY_DETECTED');
  });

  it('a record that was not solved is NOT_RUN (never Green)', () => {
    const b = batch(mcq('mcq-u-000001'));
    compareBatch(b);
    expect(status(b)).toBe('NOT_RUN');
    expect(codes(b)).toContain('NOT_SOLVED');
  });

  it('a named human can resolve an AI red, never a deterministic one', () => {
    const a = withSolve(mcq('mcq-h-000001'), { mcq: m(2) });
    a._cli.review = { decision: 'CONFIRM', by: 'রহিম', at: 'now' };
    const d = withSolve(mcq('mcq-h-000002'), { mcq: m(2) });
    d._cli.review = { decision: 'CONFIRM', by: 'রহিম', at: 'now' };
    d.triage = { status: 'RED', codes: ['KATEX_PARSE'] };
    const b = batch(a, d);
    compareBatch(b);
    expect([status(b, 0), status(b, 1)]).toEqual(['YELLOW', 'RED']);
  });

  describe('CQ sub-questions', () => {
    const sub = (label: string, answer: string, o: any = {}) => ({
      label,
      answer,
      keyFacts: [],
      numericResult: null,
      confidence: 'HIGH',
      model: 'f',
      ...o,
    });
    it('agreement → GREEN; missing key facts → CQ_SUBQ_DISAGREE (Yellow); wrong final value → CQ_CALC_MISMATCH (Red)', () => {
      const good = withSolve(cq('cq-g-0000001', 'নিউটনের সূত্র'), {
        cq: [sub('KA', '', { keyFacts: ['নিউটনের সূত্র'] }), sub('KHA', '', { numericResult: 5 })],
      });
      good.subQuestions[1].answer.sourceRef = 'পৃ. ২';
      const disagree = withSolve(cq('cq-d-0000001', 'অন্য কিছু'), {
        cq: [sub('KA', '', { keyFacts: ['নিউটনের সূত্র', 'বল'] }), sub('KHA', '')],
      });
      disagree.subQuestions[1].answer.sourceRef = 'পৃ. ২';
      const calc = withSolve(cq('cq-c-0000001', 'ঠিক'), {
        cq: [sub('KA', ''), sub('KHA', '', { numericResult: 9 })],
      });
      const b = batch(good, disagree, calc);
      compareBatch(b);
      expect(status(b, 0)).toBe('GREEN');
      expect(codes(b, 1)).toContain('CQ_SUBQ_DISAGREE');
      expect(status(b, 1)).toBe('YELLOW');
      expect(codes(b, 2)).toContain('CQ_CALC_MISMATCH');
      expect(status(b, 2)).toBe('RED');
    });

    it('an answer with no sourceRef is CQ_ANSWER_UNREFERENCED (Yellow); an unsolved sub-question blocks Green', () => {
      const a = withSolve(cq('cq-u-0000001', 'উত্তর'), { cq: [sub('KA', ''), sub('KHA', '')] });
      const part = withSolve(cq('cq-p-0000001', 'উত্তর'), { cq: [sub('KA', '')] });
      const b = batch(a, part);
      compareBatch(b);
      expect(codes(b, 0)).toContain('CQ_ANSWER_UNREFERENCED');
      expect(status(b, 0)).toBe('YELLOW');
      expect(status(b, 1)).not.toBe('GREEN');
    });
  });
});

// ───────── lint ─────────
describe('lint', () => {
  const lintOne = (rec: any) => {
    const b = batch(rec);
    lintBatch(b);
    return { b, msgs: (b.records[0] as any)._cli.lint as Array<{ code: string; level: string }> };
  };

  it('flags filler phrases and over-long reasoning as warnings → LINT_WARNING', () => {
    const { b, msgs } = lintOne(
      mcq('mcq-l-000001', {
        explanation: {
          tier: 1,
          origin: 'HUMAN',
          concept: 'Obviously, F = ma.',
          reasoning: 'ক'.repeat(1300),
        },
      }),
    );
    expect(msgs.map((x) => x.code)).toEqual(
      expect.arrayContaining(['FILLER_PHRASE', 'EXPLANATION_TOO_LONG']),
    );
    expect(codes(b)).toContain('LINT_WARNING');
  });

  it('Tier 2 without a note for every option is an error → LINT_ERROR', () => {
    const { b, msgs } = lintOne(
      mcq('mcq-l-000002', {
        explanation: { tier: 2, origin: 'HUMAN', optionNotes: ['ঠিক', null, 'ভুল'] },
      }),
    );
    expect(msgs.find((x) => x.code === 'TIER2_NOTES_MISSING')?.level).toBe('ERROR');
    expect(codes(b)).toContain('LINT_ERROR');
  });

  it('unbalanced equation → UNBALANCED_EQUATION (Red); balanced, ionic and unparseable ones are left alone', () => {
    const bad = lintOne(mcq('mcq-l-000003', { stem: 'বিক্রিয়া $\\ce{H2 + O2 -> H2O}$' }));
    expect(codes(bad.b)).toContain('UNBALANCED_EQUATION');
    expect((bad.b.records[0] as any).triage.status).toBe('RED');
    for (const eq of [
      '2H2 + O2 -> 2H2O',
      'Fe2(SO4)3 + 6NaOH -> 2Fe(OH)3 + 3Na2SO4',
      'CuSO4.5H2O -> CuSO4 + 5H2O',
      'Ag+ + Cl- -> AgCl',
      'N2 + 3H2 <=> 2NH3',
    ]) {
      expect(codes(lintOne(mcq('mcq-l-000004', { stem: `$\\ce{${eq}}$` })).b)).not.toContain(
        'UNBALANCED_EQUATION',
      );
    }
  });

  it('flags one unit written two ways, and CQ marks off the ক1/খ2/গ3/ঘ4 pattern', () => {
    expect(
      lintOne(mcq('mcq-l-000005', { stem: 'বেগ 5 m/s এবং 3 ms^{-1}' })).msgs.map((x) => x.code),
    ).toContain('UNIT_INCONSISTENT');
    const c = cq('cq-l-0000001', 'x');
    c.subQuestions[0].marks = 3;
    expect(lintOne(c).msgs.map((x) => x.code)).toContain('CQ_MARKS_PATTERN');
  });

  it('a re-run drops codes that were fixed', () => {
    const rec = mcq('mcq-l-000006', { stem: '$\\ce{H2 + O2 -> H2O}$' });
    const b = batch(rec);
    lintBatch(b);
    expect((rec as any).triage.status).toBe('RED');
    rec.stem = '$\\ce{2H2 + O2 -> 2H2O}$';
    lintBatch(b);
    expect(codes(b)).not.toContain('UNBALANCED_EQUATION');
    expect((rec as any).triage.status).toBe('NOT_RUN');
  });
});

// ───────── report + sampling (F.8) ─────────
describe('report', () => {
  const greens = (n: number, mk = (k: string) => mcq(k)) =>
    batch(
      ...Array.from({ length: n }, (_, i) =>
        withSolve(mk(`mcq-g-${String(i).padStart(5, '0')}`), { mcq: m(1) }),
      ),
    );

  it('sampling is seeded and reproducible, takes ceil(rate × n) per group, and only from Green', () => {
    const b = greens(40);
    compareBatch(b);
    const s1 = chooseSample(b, { seed: 7 });
    expect([...s1].sort()).toEqual([...chooseSample(b, { seed: 7 })].sort());
    expect(s1.size).toBe(2); // factual 5% of 40
    expect([...chooseSample(b, { seed: 8 })].sort()).not.toEqual([...s1].sort());
    const calc = greens(20, (k) => mcq(k, { stem: '$\\ce{2H2 + O2 -> 2H2O}$' }));
    compareBatch(calc);
    expect(chooseSample(calc, { seed: 1 }).size).toBe(2); // chemistry 10% of 20
    expect(chooseSample(calc, { seed: 1, fullCheck: true }).size).toBe(20);
    const red = batch(withSolve(mcq('mcq-r-000001'), { mcq: m(2) }));
    compareBatch(red);
    expect(chooseSample(red, { seed: 1 }).size).toBe(0);
  });

  it('writes a coloured sheet with reasons, review columns, must_check, and hides placeholder keys', async () => {
    const none = withSolve(
      mcq('mcq-n-000001', { answer: { correctOption: 1, keySource: 'NONE' } }),
      { mcq: m(2) },
    );
    const b = batch(
      withSolve(mcq('mcq-ok-00001'), { mcq: m(1) }),
      withSolve(mcq('mcq-bad-0001'), { mcq: m(3) }),
      none,
    );
    compareBatch(b);
    const wb = await buildReport(b, { seed: 1, factualRate: 1 });
    const path = join(dir, 'triage.xlsx');
    await wb.xlsx.writeFile(path);
    const back = new ExcelJS.Workbook();
    await back.xlsx.readFile(path);
    const ws = back.getWorksheet('triage')!;
    const header = (ws.getRow(1).values as string[]).slice(1);
    expect(header).toEqual(
      expect.arrayContaining(['decision', 'fixed_key', 'checked_by', 'importKey']),
    );
    const rows = new Map<string, ExcelJS.Row>();
    ws.eachRow((r, n) => n > 1 && rows.set(String(r.getCell(1).value), r));
    const argb = (k: string) => (rows.get(k)!.getCell(3).fill as any).fgColor.argb;
    expect(argb('mcq-bad-0001')).toBe('FFFFC7CE');
    expect(argb('mcq-n-000001')).toBe('FFFFEB9C');
    expect(argb('mcq-ok-00001')).toBe('FFC6EFCE');
    expect(String(rows.get('mcq-bad-0001')!.getCell(5).value)).toContain(
      'differs from the book key',
    );
    expect(String(rows.get('mcq-ok-00001')!.getCell(4).value)).toContain('sample');
    expect(rows.get('mcq-n-000001')!.getCell(8).value ?? '').toBe(''); // placeholder key not shown
    expect(String(rows.get('mcq-n-000001')!.getCell(4).value)).toContain('owner must confirm');
    expect(ws.getRow(2).getCell(1).value).toBe('mcq-bad-0001'); // Red first
  });
});

// ───────── apply-review ─────────
describe('apply-review', () => {
  const row = (importKey: string, decision: string, o: any = {}) => ({
    importKey,
    decision,
    fixedKey: '',
    checkedBy: 'রহিম',
    rowNo: 2,
    ...o,
  });
  const solved = () => {
    const none = withSolve(
      mcq('mcq-n-000001', {
        answer: { correctOption: 1, keySource: 'NONE' },
        triage: { status: 'NOT_RUN', codes: ['NO_REFERENCE_KEY'] },
      }),
      { mcq: m(2, 'LOW') },
    );
    const mismatch = withSolve(mcq('mcq-m-000001'), { mcq: m(3) });
    return batch(none, mismatch, mcq('mcq-x-000001'));
  };

  it('owner states the answer for a keyless record: keySource becomes TEAM, humanCheckedBy is set, status follows', () => {
    const b = solved();
    compareBatch(b);
    expect(status(b, 0)).toBe('RED');
    applyReviewRows(
      b,
      [row('mcq-n-000001', 'confirm', { fixedKey: 'খ' })],
      new Date('2026-01-01T00:00:00Z'),
    );
    compareBatch(b);
    const r = b.records[0] as any;
    expect(r.answer).toEqual({ correctOption: 2, keySource: 'TEAM' });
    expect(r.triage.humanCheckedBy).toBe('রহিম');
    expect(r.triage.humanCheckedAt).toBe('2026-01-01T00:00:00.000Z');
    expect(r.triage.codes ?? []).not.toContain('NO_REFERENCE_KEY');
    expect(r.triage.status).toBe('YELLOW'); // the AI agrees with the owner's key but was LOW-confidence
  });

  it('confirm keeps the book key and downgrades the AI red to Yellow; reject removes the record', () => {
    const b = solved();
    compareBatch(b);
    const res = applyReviewRows(b, [
      row('mcq-m-000001', 'confirm'),
      row('mcq-x-000001', 'reject', { checkedBy: '' }),
    ]);
    compareBatch(b);
    expect(res).toMatchObject({ confirmed: 1, fixed: 0, rejected: ['mcq-x-000001'] });
    expect(b.records.map((r: any) => r.importKey)).toEqual(['mcq-n-000001', 'mcq-m-000001']);
    expect(status(b, 1)).toBe('YELLOW');
    expect((b.records[1] as any).answer.correctOption).toBe(1);
  });

  it('changes nothing when any row is invalid', () => {
    const b = solved();
    const before = JSON.stringify(b);
    for (const bad of [
      [row('mcq-m-000001', 'confirm'), row('nope', 'confirm')],
      [row('mcq-m-000001', 'confirm', { checkedBy: '' })],
      [row('mcq-n-000001', 'confirm')], // no key and none given
      [row('mcq-m-000001', 'fix')],
      [row('mcq-m-000001', 'fix', { fixedKey: '9' })],
      [row('mcq-m-000001', 'maybe')],
    ])
      expect(() => applyReviewRows(b, bad)).toThrow('not applied');
    expect(JSON.stringify(b)).toBe(before);
  });

  it('round-trips through the xlsx written by report', async () => {
    const b = solved();
    compareBatch(b);
    const wb = await buildReport(b, { seed: 1 });
    const ws = wb.getWorksheet('triage')!;
    const head = (ws.getRow(1).values as string[]).slice(1);
    ws.eachRow((r, n) => {
      if (n > 1 && r.getCell(1).value === 'mcq-m-000001') {
        r.getCell(head.indexOf('decision') + 1).value = 'fix';
        r.getCell(head.indexOf('fixed_key') + 1).value = '৩';
        r.getCell(head.indexOf('checked_by') + 1).value = 'করিম';
      }
    });
    const path = join(dir, 'reviewed.xlsx');
    await wb.xlsx.writeFile(path);
    applyReviewRows(b, await readReviewSheet(path));
    compareBatch(b);
    expect((b.records[1] as any).answer).toEqual({ correctOption: 3, keySource: 'TEAM' });
    expect(status(b, 1)).toBe('GREEN');
  });
});

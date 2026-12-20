import { describe, expect, it } from 'vitest';
import { HASH_FORMAT_VERSION, canonicalJson } from './hash';
import { prepareQuestionVersion, type CqContent, type McqContent } from './prepare';
import { stimulusContentHash } from './stimulus';

const mcq = (o: Partial<McqContent> = {}): McqContent => ({
  type: 'MCQ',
  language: 'BN',
  stem: 'সরল ছন্দিত গতির পর্যায়কাল কোনটি? $T = 2\\pi\\sqrt{\\frac{m}{k}}$',
  mcqFormat: 'STANDARD',
  difficulty: 'EASY',
  options: [{ text: 'ক) $T$' }, { text: 'খ) $2T$' }, { text: 'গ) $T/2$' }, { text: 'ঘ) $4T$' }],
  correctOption: 1,
  explanation: { tier: 1, concept: 'পর্যায়কাল হলো একটি পূর্ণ দোলনের সময়।', origin: 'HUMAN' },
  ...o,
});

const cq = (o: Partial<CqContent> = {}): CqContent => ({
  type: 'CQ',
  language: 'BN',
  stem: 'একটি বস্তু $5\\ \\text{m/s}$ বেগে চলছে।',
  subQuestions: [
    { label: 'KA', prompt: 'বেগ কী?', marks: 1, answer: { text: 'সরণের হার', origin: 'HUMAN' } },
    { label: 'KHA', prompt: 'ত্বরণ ব্যাখ্যা করো।', marks: 2 },
    { label: 'GA', prompt: 'গতিশক্তি নির্ণয় করো।', marks: 3 },
    { label: 'GHA', prompt: 'বিশ্লেষণ করো।', marks: 4 },
  ],
  ...o,
});

const ok = (c: McqContent | CqContent) => {
  const r = prepareQuestionVersion(c);
  expect(r.issues).toEqual([]);
  return r.version!;
};

describe('prepareQuestionVersion: MCQ', () => {
  it('normalizes, strips option labels, renders and computes both hashes', () => {
    const v = ok(mcq());
    expect(v.options.map((o) => o.source)).toEqual(['$T$', '$2T$', '$T/2$', '$4T$']);
    expect(v.stem.html).toContain('class="katex"');
    expect(v.defaultMarks).toBe('1.00');
    expect(v.duplicateHash).toMatch(/^[0-9a-f]{64}$/);
    expect(v.versionHash).toMatch(/^[0-9a-f]{64}$/);
    expect(v.searchText).toContain('পর্যায়কাল');
  });

  it('is deterministic (same input, same hashes) and NFC-equivalent input hashes alike', () => {
    expect(ok(mcq()).versionHash).toBe(ok(mcq()).versionHash);
    const a = ok(mcq({ stem: 'য\u09BC বল' }));
    const b = ok(mcq({ stem: '\u09DF বল' }));
    expect(a.versionHash).toBe(b.versionHash);
    expect(a.duplicateHash).toBe(b.duplicateHash);
  });

  it('duplicateHash ignores key, explanation and marks; reordering options keeps it', () => {
    const base = ok(mcq());
    expect(ok(mcq({ correctOption: 3 })).duplicateHash).toBe(base.duplicateHash);
    expect(ok(mcq({ explanation: null })).duplicateHash).toBe(base.duplicateHash);
    expect(ok(mcq({ marks: 2 })).duplicateHash).toBe(base.duplicateHash);
    const reordered = mcq({ options: [...mcq().options].reverse(), correctOption: 4 });
    expect(ok(reordered).duplicateHash).toBe(base.duplicateHash);
  });

  it('versionHash changes for an answer-key-only or explanation-only change (PRD E.7, fix #5)', () => {
    const base = ok(mcq()).versionHash;
    expect(ok(mcq({ correctOption: 2 })).versionHash).not.toBe(base);
    expect(
      ok(mcq({ explanation: { tier: 1, concept: 'অন্য ব্যাখ্যা।', origin: 'HUMAN' } })).versionHash,
    ).not.toBe(base);
    expect(ok(mcq({ difficulty: 'HARD' })).versionHash).not.toBe(base);
    expect(ok(mcq({ stimulusContentHash: 'a'.repeat(64) })).versionHash).not.toBe(base);
  });

  it('versionHash ignores provenance metadata (origin, generator, source ref)', () => {
    const base = ok(mcq()).versionHash;
    const changed = mcq({
      explanation: {
        tier: 1,
        concept: 'পর্যায়কাল হলো একটি পূর্ণ দোলনের সময়।',
        origin: 'AI_DRAFTED',
        generatorLabel: 'model-x',
        sourceRef: 'p.12',
      },
    });
    expect(ok(changed).versionHash).toBe(base);
  });

  it('names the failing field for a broken formula (PRD B.1 criterion 6)', () => {
    const r = prepareQuestionVersion(mcq({ options: [{ text: 'এক' }, { text: '$\\frac{a$' }] }));
    expect(r.version).toBeNull();
    expect(r.issues).toMatchObject([
      { path: 'options[1].text', code: 'KATEX_ERROR', snippet: '\\frac{a' },
    ]);
  });

  it('checks option count, correct option range, empty fields and marks', () => {
    const codes = (c: McqContent) => prepareQuestionVersion(c).issues.map((i) => i.code);
    expect(codes(mcq({ options: [{ text: 'এক' }] }))).toContain('OPTION_COUNT');
    expect(
      codes(mcq({ options: Array.from({ length: 7 }, (_, i) => ({ text: `o${i}` })) })),
    ).toContain('OPTION_COUNT');
    expect(codes(mcq({ correctOption: 5 }))).toContain('CORRECT_OPTION_RANGE');
    expect(codes(mcq({ correctOption: 0 }))).toContain('CORRECT_OPTION_RANGE');
    expect(codes(mcq({ stem: '   ' }))).toContain('EMPTY_FIELD');
    expect(codes(mcq({ marks: -1 }))).toContain('MARKS_INVALID');
    expect(codes(mcq({ optionNotes: [{ position: 9, note: 'x' }] }))).toContain(
      'OPTION_NOTE_RANGE',
    );
  });

  it('MULTIPLE_COMPLETION stems render the statements as a list in the stored HTML (N.4.1 #4)', () => {
    const v = ok(
      mcq({
        mcqFormat: 'MULTIPLE_COMPLETION',
        stem: 'সরল ছন্দিত স্পন্দনের ক্ষেত্রে—\ni. ত্বরণ সরণের সমানুপাতিক\nii. সাম্যাবস্থানে বেগ সর্বোচ্চ\niii. প্রান্তীয় অবস্থানে গতিশক্তি সর্বোচ্চ\nনিচের কোনটি সঠিক?',
        options: [
          { text: 'i ও ii' },
          { text: 'i ও iii' },
          { text: 'ii ও iii' },
          { text: 'i, ii ও iii' },
        ],
        correctOption: 1,
      }),
    );
    expect(v.mcqFormat).toBe('MULTIPLE_COMPLETION');
    expect(v.stem.html).toContain('<ol class="stmts" type="i">');
    expect(v.stem.html.match(/<li>/g)).toHaveLength(3);
    // format is a versioned field
    expect(v.versionHash).not.toBe(
      ok(
        mcq({
          mcqFormat: 'STANDARD',
          stem: 'সরল ছন্দিত স্পন্দনের ক্ষেত্রে—\ni. ত্বরণ সরণের সমানুপাতিক\nii. সাম্যাবস্থানে বেগ সর্বোচ্চ\niii. প্রান্তীয় অবস্থানে গতিশক্তি সর্বোচ্চ\nনিচের কোনটি সঠিক?',
          options: [
            { text: 'i ও ii' },
            { text: 'i ও iii' },
            { text: 'ii ও iii' },
            { text: 'i, ii ও iii' },
          ],
        }),
      ).versionHash,
    );
  });
});

describe('prepareQuestionVersion: CQ', () => {
  it('defaultMarks is the sum of sub-question marks and positions follow the labels', () => {
    const v = ok(cq());
    expect(v.defaultMarks).toBe('10.00');
    expect(v.subQuestions.map((s) => [s.label, s.position, s.marks])).toEqual([
      ['KA', 1, '1.00'],
      ['KHA', 2, '2.00'],
      ['GA', 3, '3.00'],
      ['GHA', 4, '4.00'],
    ]);
    expect(v.mcqFormat).toBeNull();
    expect(v.options).toEqual([]);
  });

  it('a CQ answer change is a new versionHash but the same duplicateHash', () => {
    const a = ok(cq());
    const b = ok(
      cq({
        subQuestions: cq().subQuestions.map((s) =>
          s.label === 'KA' ? { ...s, answer: { text: 'অন্য উত্তর', origin: 'HUMAN' as const } } : s,
        ),
      }),
    );
    expect(b.duplicateHash).toBe(a.duplicateHash);
    expect(b.versionHash).not.toBe(a.versionHash);
  });

  it('checks sub-question count and duplicate labels', () => {
    const codes = (c: CqContent) => prepareQuestionVersion(c).issues.map((i) => i.code);
    expect(codes(cq({ subQuestions: [] }))).toContain('SUBQUESTION_COUNT');
    expect(
      codes(
        cq({
          subQuestions: [
            { label: 'KA', prompt: 'a', marks: 1 },
            { label: 'KA', prompt: 'b', marks: 1 },
          ],
        }),
      ),
    ).toContain('SUBQUESTION_LABEL_DUPLICATE');
    expect(
      codes(cq({ subQuestions: [...cq().subQuestions, { label: 'KA', prompt: 'e', marks: 1 }] })),
    ).toContain('SUBQUESTION_COUNT');
  });
});

describe('hash format is frozen (PRD E.7, founder-approved)', () => {
  it('canonical JSON: sorted keys, no whitespace, undefined dropped', () => {
    expect(canonicalJson({ b: 1, a: { d: [2, null], c: 'ক' }, z: undefined })).toBe(
      '{"a":{"c":"ক","d":[2,null]},"b":1}',
    );
  });

  it('duplicateHash of a passage member includes the stimulus (E.7 deviation); non-passage is unchanged', () => {
    const plain = ok(mcq()).duplicateHash;
    const a = ok(mcq({ stimulusContentHash: 'a'.repeat(64) })).duplicateHash;
    const b = ok(mcq({ stimulusContentHash: 'b'.repeat(64) })).duplicateHash;
    expect(a).not.toBe(plain);
    expect(a).not.toBe(b);
    expect(ok(mcq({ stimulusContentHash: 'a'.repeat(64) })).duplicateHash).toBe(a);
    expect(plain).toBe('6ddb106a197d1f703151f20bc15578f7f23e9d52614be7251e3849c8801daced');
  });

  it('golden values: changing any of these re-versions every question on the next UPSERT import', () => {
    expect(HASH_FORMAT_VERSION).toBe(1);
    const v = ok(mcq());
    expect({ dup: v.duplicateHash, ver: v.versionHash }).toEqual({
      dup: '6ddb106a197d1f703151f20bc15578f7f23e9d52614be7251e3849c8801daced',
      ver: '090f4448e6be042afb4cd57917397112304ce990263bdee0a32617862e60de6e',
    });
    const c = ok(cq());
    expect({ dup: c.duplicateHash, ver: c.versionHash }).toEqual({
      dup: '96ac504dc140ba5247348a67109e6e6bb3b7050bfd73b958e71969978b258d59',
      ver: '0a74609a34532b2aa3ea8a3e2a22b9a692310c04556c13e281a9611decb1dac3',
    });
    expect(stimulusContentHash('নিচের উদ্দীপকটি পড়ো', ['b'.repeat(64), 'a'.repeat(64)])).toBe(
      '2628a9e3abfd45eb1cca69d65b308bd463c2d29e915710ec1e09de71736a3d99',
    );
  });
});

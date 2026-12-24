import { describe, expect, it } from 'vitest';
import { renderImportRecord, validateImportDocument, type ImportMessage } from './import-file';

// Import file validation: PRD E.8 step 2, E.11, B.1 criterion 6, N.4.1 fixes #4, #5, #8.
const mcq = (over: Record<string, unknown> = {}) => ({
  importKey: 'hsc-phy1-dha2025-mcq-07',
  type: 'MCQ',
  language: 'BN',
  stem: 'একটি বস্তুর ভর $2\\,\\text{kg}$ এবং বেগ $3\\,\\text{m s}^{-1}$ হলে এর গতিশক্তি কত?',
  options: [
    { text: '$3\\,\\text{J}$' },
    { text: '$6\\,\\text{J}$' },
    { text: '$9\\,\\text{J}$' },
    { text: '$18\\,\\text{J}$' },
  ],
  answer: { correctOption: 3, keySource: 'BOOK_KEY' },
  explanation: { tier: 1, concept: 'গতিশক্তি $E_k = \\tfrac{1}{2}mv^2$', origin: 'HUMAN' },
  ...over,
});
const cq = (over: Record<string, unknown> = {}) => ({
  importKey: 'hsc-chem1-raj2024-cq-03',
  type: 'CQ',
  language: 'BN',
  stem: 'নিচের বিক্রিয়াটি লক্ষ করো: \\ce{N2 + 3H2 <=> 2NH3}',
  subQuestions: [
    { label: 'KA', prompt: 'লা-শাতেলিয়ার নীতি কী?', marks: 1 },
    { label: 'KHA', prompt: 'ব্যাখ্যা করো।', marks: 2 },
    { label: 'GA', prompt: 'গণনা করো।', marks: 3 },
    { label: 'GHA', prompt: 'বিশ্লেষণ করো।', marks: 4 },
  ],
  ...over,
});
const doc = (records: unknown[], extra: Record<string, unknown> = {}) => ({
  schemaVersion: '1.0',
  mode: 'UPSERT',
  records,
  ...extra,
});
const codes = (m: ImportMessage[]) => m.map((x) => `${x.level}:${x.code}`);
const first = (d: unknown) => validateImportDocument(d).records[0]!;

describe('validateImportDocument', () => {
  it('accepts a valid MCQ and CQ and prepares both hashes', () => {
    const r = validateImportDocument(doc([mcq(), cq()]));
    expect(r.fileMessages).toEqual([]);
    for (const rec of r.records) {
      expect(rec.messages.filter((m) => m.level === 'ERROR')).toEqual([]);
      expect(rec.prepared?.duplicateHash).toMatch(/^[0-9a-f]{64}$/);
      expect(rec.prepared?.versionHash).toMatch(/^[0-9a-f]{64}$/);
    }
  });

  it('is deterministic: the same file gives the same hashes (idempotent re-import)', () => {
    const a = validateImportDocument(doc([mcq(), cq()]));
    const b = validateImportDocument(doc([mcq(), cq()]));
    expect(a.records.map((x) => x.prepared?.versionHash)).toEqual(
      b.records.map((x) => x.prepared?.versionHash),
    );
  });

  it('a key-only or explanation-only change is a new versionHash with the same duplicateHash (fix #5)', () => {
    const base = first(doc([mcq()])).prepared!;
    const key = first(
      doc([mcq({ answer: { correctOption: 2, keySource: 'BOOK_KEY' } })]),
    ).prepared!;
    const expl = first(
      doc([mcq({ explanation: { tier: 1, concept: 'অন্য ব্যাখ্যা', origin: 'HUMAN' } })]),
    ).prepared!;
    expect(key.versionHash).not.toBe(base.versionHash);
    expect(expl.versionHash).not.toBe(base.versionHash);
    expect(key.duplicateHash).toBe(base.duplicateHash);
    expect(expl.duplicateHash).toBe(base.duplicateHash);
  });

  it('names the field of a broken formula (B.1 criterion 6)', () => {
    const r = first(
      doc([
        mcq({
          options: [{ text: 'ক' }, { text: 'খ' }, { text: '$\\fracc{1}{2}$' }, { text: 'ঘ' }],
        }),
      ]),
    );
    const e = r.messages.find((m) => m.code === 'KATEX_PARSE');
    expect(e?.level).toBe('ERROR');
    expect(e?.field).toBe('options[2].text');
    expect(e?.text).toContain('fracc');
    expect(r.prepared).toBeNull();
  });

  it('reports a broken chemical equation as MHCHEM_PARSE', () => {
    const r = first(doc([mcq({ stem: 'বিক্রিয়া: $\\ce{\\foo}$' })]));
    const e = r.messages.find((m) => m.code === 'MHCHEM_PARSE');
    expect(e?.field).toBe('stem');
    expect(codes(r.messages)).not.toContain('ERROR:KATEX_PARSE');
  });

  it('reports schema problems with plain codes and field paths', () => {
    const r = first(doc([mcq({ options: [{ text: 'ক' }, { text: '' }] })]));
    expect(r.messages.find((m) => m.field === 'options[1].text')?.code).toBe('REQUIRED_FIELD');
    const missing = first(doc([{ ...mcq(), answer: undefined }]));
    expect(missing.messages.find((m) => m.field === 'answer')?.code).toBe('REQUIRED_FIELD');
    const bad = first(doc([mcq({ importKey: 'Bad Key' })]));
    expect(bad.messages.find((m) => m.field === 'importKey')?.code).toBe('IMPORT_KEY_FORMAT');
    const unknown = first(
      doc([mcq({ answer: { correctOption: 1, keySource: 'BOOK_KEY', extra: 1 } })]),
    );
    expect(unknown.messages.find((m) => m.code === 'UNKNOWN_FIELD')?.field).toBe('answer.extra');
    expect(first(doc([{ type: 'XX', importKey: 'abcdef' }])).messages[0]?.code).toBe(
      'TYPE_INVALID',
    );
  });

  it('rejects a wrong schema version, a non-object and too many records at file level', () => {
    expect(
      validateImportDocument({ ...doc([mcq()]), schemaVersion: '2.0' }).fileMessages[0]?.code,
    ).toBe('SCHEMA_VERSION');
    expect(validateImportDocument([]).fileMessages[0]?.code).toBe('FILE_STRUCTURE');
    expect(validateImportDocument(doc([])).fileMessages.length).toBeGreaterThan(0);
    const many = validateImportDocument(doc(Array.from({ length: 5001 }, () => ({}))));
    expect(many.fileMessages[0]?.code).toBe('TOO_MANY_RECORDS');
  });

  it('does not let one bad record hide the others', () => {
    const r = validateImportDocument(
      doc([mcq({ importKey: 'x' }), mcq({ importKey: 'hsc-phy1-dha2025-mcq-08' })]),
    );
    expect(r.records[0]?.prepared).toBeNull();
    expect(r.records[1]?.prepared).not.toBeNull();
  });

  it('a board appearance with a set is BOARD_SET_NOT_ALLOWED; a non-board set is fine (fix #9, E.4)', () => {
    const app = (examKind: string, set: string | null) => ({
      body: 'DHA',
      examKind,
      year: 2025,
      subject: 'PHY',
      paper: 1,
      section: 'MCQ',
      set,
      questionNumber: '7',
      sortKey: 7,
    });
    const bad = first(doc([mcq({ appearances: [app('HSC_BOARD', 'KA')] })]));
    expect(
      bad.messages.filter((m) => m.code === 'BOARD_SET_NOT_ALLOWED').map((m) => m.field),
    ).toEqual(['appearances[0].set']);
    expect(bad.messages.filter((m) => m.code === 'SCHEMA_INVALID')).toEqual([]);
    expect(first(doc([mcq({ appearances: [app('HSC_BOARD', null)] })])).prepared).not.toBeNull();
    expect(first(doc([mcq({ appearances: [app('MODEL_TEST', 'KA')] })])).prepared).not.toBeNull();
  });

  it('content checks: duplicate options, answer range, notes length, CQ labels and marks, triage, key source', () => {
    const dupOpt = first(
      doc([mcq({ options: [{ text: 'ক) এক' }, { text: '(খ) এক' }, { text: 'তিন' }] })]),
    );
    expect(dupOpt.messages.find((m) => m.code === 'OPTION_DUPLICATE')?.field).toBe(
      'options[1].text',
    );
    const dupFields = (texts: string[]) =>
      first(doc([mcq({ options: texts.map((text) => ({ text })) })])).messages.filter(
        (m) => m.code === 'OPTION_DUPLICATE',
      );
    // intervals that differ only in bracket type are different options (Golden Dataset, frb27)
    expect(dupFields(['$(-3, 3)$', '$[-3, 3]$', '$(-3, 3]$', '$[-3, 3)$'])).toEqual([]);
    expect(dupFields(['$[-1, 1]$', '$[0, 2]$', '$(0, 2]$', '$(-1, 1)$'])).toEqual([]);
    expect(
      dupFields([
        '$\\left(-\\infty, -\\frac{3}{5}\\right] \\cup \\left[\\frac{1}{3}, \\infty\\right)$',
        '$\\left(-\\infty, -\\frac{3}{5}\\right) \\cup \\left[\\frac{1}{3}, \\infty\\right)$',
        '$\\left(-\\infty, -\\frac{3}{5}\\right) \\cup \\left(\\frac{1}{3}, \\infty\\right)$',
      ]),
    ).toEqual([]);
    // a genuine duplicate (same brackets, different spacing and label) is still caught
    expect(dupFields(['$[0, 2]$', '$(0, 2]$', 'ক) $[0,  2]$']).map((m) => m.field)).toEqual([
      'options[2].text',
    ]);
    const range = first(doc([mcq({ answer: { correctOption: 5, keySource: 'BOOK_KEY' } })]));
    expect(codes(range.messages)).toContain('ERROR:ANSWER_OUT_OF_RANGE');
    const notes = first(
      doc([
        mcq({ explanation: { tier: 2, concept: 'ধারণা', optionNotes: ['ক'], origin: 'HUMAN' } }),
      ]),
    );
    expect(codes(notes.messages)).toContain('ERROR:OPTION_NOTES_LENGTH');
    const labels = first(
      doc([
        cq({
          subQuestions: [
            { label: 'GA', prompt: 'প', marks: 3 },
            { label: 'KA', prompt: 'ক', marks: 1 },
          ],
        }),
      ]),
    );
    expect(codes(labels.messages)).toContain('ERROR:CQ_LABEL_ORDER');
    expect(codes(labels.messages)).toContain('WARNING:CQ_MARKS');
    expect(codes(first(doc([cq()])).messages)).not.toContain('WARNING:CQ_MARKS');
    const red = first(doc([mcq({ triage: { status: 'RED', codes: ['KEY_MISMATCH'] } })]));
    expect(red.messages.find((m) => m.code === 'TRIAGE_RED')?.text).toContain('KEY_MISMATCH');
    expect(
      codes(first(doc([mcq({ answer: { correctOption: 1, keySource: 'NONE' } })])).messages),
    ).toContain('ERROR:UNCONFIRMED_AI_KEY');
    expect(
      codes(
        first(
          doc([
            mcq({
              answer: { correctOption: 1, keySource: 'NONE' },
              triage: { status: 'GREEN', humanCheckedBy: 'RK' },
            }),
          ]),
        ).messages,
      ),
    ).not.toContain('ERROR:UNCONFIRMED_AI_KEY');
    expect(codes(first(doc([mcq({ explanation: undefined })])).messages)).toContain(
      'WARNING:NO_EXPLANATION',
    );
  });

  it('multiple-completion consistency is a warning only (E.10, §2.1)', () => {
    const stem = 'বিবৃতি—\ni. প্রথম\nii. দ্বিতীয়\nনিচের কোনটি সঠিক?';
    expect(codes(first(doc([mcq({ stem })])).messages)).toContain(
      'WARNING:MULTI_COMPLETION_FORMAT',
    );
    expect(
      codes(first(doc([mcq({ stem, mcqFormat: 'MULTIPLE_COMPLETION' })])).messages),
    ).not.toContain('WARNING:MULTI_COMPLETION_FORMAT');
    expect(codes(first(doc([mcq({ mcqFormat: 'MULTIPLE_COMPLETION' })])).messages)).toContain(
      'WARNING:MULTI_COMPLETION_FORMAT',
    );
    expect(first(doc([mcq({ stem })])).prepared).not.toBeNull();
  });

  it('flags Bijoy as an error only in a Bengali-language record (fix #8)', () => {
    const bijoy = first(doc([mcq({ stem: 'AvgvK‡K ‡`Lvi Rb¨ Kv‡Q Avmyb' })]));
    expect(bijoy.messages.find((m) => m.code === 'BIJOY_DETECTED')?.field).toBe('stem');
    expect(
      first(doc([mcq({ language: 'EN', stem: 'AvgvK‡K ‡`Lvi Rb¨ Kv‡Q Avmyb' })])).messages.map(
        (m) => m.code,
      ),
    ).not.toContain('BIJOY_DETECTED');
    expect(first(doc([mcq({ stem: '2 × 3 = ?' })])).messages.map((m) => m.code)).not.toContain(
      'BIJOY_DETECTED',
    );
  });

  it('the same import key twice in a file is an error on the later row', () => {
    const r = validateImportDocument(doc([mcq(), mcq()]));
    expect(r.records[0]?.messages.map((m) => m.code)).not.toContain('IMPORT_KEY_DUPLICATE_IN_FILE');
    expect(r.records[1]?.messages.map((m) => m.code)).toContain('IMPORT_KEY_DUPLICATE_IN_FILE');
  });

  it('resolves asset references through the caller and reports a missing one', () => {
    const stem = 'দেখো ![লেখচিত্র](asset:sha256:' + 'a'.repeat(64) + ')';
    expect(codes(first(doc([mcq({ stem })])).messages)).toContain('ERROR:ASSET_MISSING');
    const ok = validateImportDocument(doc([mcq({ stem })]), {
      resolveAsset: (ref) => ({ id: 'id-' + ref, sha256: 'a'.repeat(64), url: '/media/x.webp' }),
    });
    expect(ok.records[0]?.prepared).not.toBeNull();
  });
});

describe('passage (stimulus) blocks (fix #4, PRD D.3.8)', () => {
  const stim = (
    key = 'rajshahi-2022-chem2-stim-03',
    body = 'নিচের বিক্রিয়াটি লক্ষ করো: $\\ce{N2 + 3H2 <=> 2NH3}$',
  ) => ({ stimulusKey: key, body });
  const member = (
    n: number,
    key = 'rajshahi-2022-chem2-stim-03',
    over: Record<string, unknown> = {},
  ) =>
    mcq({
      importKey: `rajshahi-2022-chem2-mcq-${10 + n}`,
      stimulus: { stimulusKey: key, order: n },
      ...over,
    });

  it('prepares a passage once and gives each member the same stimulus hash', () => {
    const r = validateImportDocument(
      doc([member(1), member(2, undefined, { stem: 'অন্য প্রশ্ন?' })], { stimuli: [stim()] }),
    );
    expect(r.stimuli[0]?.prepared?.contentHash).toMatch(/^[0-9a-f]{64}$/);
    expect(r.records.every((x) => x.prepared !== null)).toBe(true);
    expect(r.records[0]?.stimulusKey).toBe('rajshahi-2022-chem2-stim-03');
  });

  it('same stem and options under different passages are not duplicates; plain ones are (E.7 deviation)', () => {
    const a = validateImportDocument(
      doc([member(1, 'rajshahi-2022-chem2-stim-03')], { stimuli: [stim()] }),
    ).records[0]!.prepared!;
    const b = validateImportDocument(
      doc([member(1, 'rajshahi-2022-chem2-stim-04')], {
        stimuli: [stim('rajshahi-2022-chem2-stim-04', 'ভিন্ন উদ্দীপক $x$')],
      }),
    ).records[0]!.prepared!;
    expect(a.duplicateHash).not.toBe(b.duplicateHash);
    expect(a.versionHash).not.toBe(b.versionHash);
  });

  it('changing the passage body changes every member versionHash (UPSERT re-versions the block)', () => {
    const a = validateImportDocument(doc([member(1), member(2)], { stimuli: [stim()] }));
    const b = validateImportDocument(
      doc([member(1), member(2)], { stimuli: [stim(undefined, 'পরিবর্তিত উদ্দীপক')] }),
    );
    expect(a.records[0]?.prepared?.versionHash).not.toBe(b.records[0]?.prepared?.versionHash);
    expect(a.records[1]?.prepared?.versionHash).not.toBe(b.records[1]?.prepared?.versionHash);
  });

  it('reports duplicate, missing, unused, out-of-order and non-MCQ passage references', () => {
    const dup = validateImportDocument(doc([member(1)], { stimuli: [stim(), stim()] }));
    expect(codes(dup.stimuli[1]!.messages)).toContain('ERROR:STIMULUS_KEY_DUPLICATE');
    const missing = validateImportDocument(
      doc([member(1, 'rajshahi-2022-chem2-stim-99')], { stimuli: [stim()] }),
    );
    expect(codes(missing.records[0]!.messages)).toContain('ERROR:STIMULUS_MISSING');
    expect(codes(missing.stimuli[0]!.messages)).toContain('ERROR:STIMULUS_UNUSED');
    const gap = validateImportDocument(doc([member(1), member(3)], { stimuli: [stim()] }));
    expect(gap.records.map((x) => codes(x.messages).includes('ERROR:STIMULUS_ORDER'))).toEqual([
      true,
      true,
    ]);
    const twice = validateImportDocument(
      doc([member(1), member(1, undefined, { importKey: 'rajshahi-2022-chem2-mcq-22' })], {
        stimuli: [stim()],
      }),
    );
    expect(twice.records.every((x) => codes(x.messages).includes('ERROR:STIMULUS_ORDER'))).toBe(
      true,
    );
    const cqIn = validateImportDocument(
      doc([cq({ stimulus: { stimulusKey: 'rajshahi-2022-chem2-stim-03', order: 1 } })], {
        stimuli: [stim()],
      }),
    );
    expect(codes(cqIn.records[0]!.messages)).toContain('ERROR:STIMULUS_NOT_MCQ');
  });

  it('a broken passage fails its members with STIMULUS_INVALID and names the passage field', () => {
    const r = validateImportDocument(
      doc([member(1)], { stimuli: [stim(undefined, 'ভাঙা $\\fracc{1}{2}$')] }),
    );
    expect(r.stimuli[0]?.messages.find((m) => m.code === 'KATEX_PARSE')?.field).toBe(
      'stimuli[0].body',
    );
    expect(codes(r.records[0]!.messages)).toContain('ERROR:STIMULUS_INVALID');
    expect(r.records[0]?.prepared).toBeNull();
  });
});

describe('discardHtml', () => {
  const doc = {
    schemaVersion: '1.0',
    mode: 'CREATE_ONLY',
    records: [
      {
        importKey: 'discard-html-mcq-01',
        type: 'MCQ',
        language: 'BN',
        stem: 'গতিশক্তি $E = \\frac{1}{2}mv^2$ কত?',
        options: [{ text: '$1\\,\\text{J}$' }, { text: '$2\\,\\text{J}$' }],
        answer: { correctOption: 2, keySource: 'BOOK_KEY' },
        explanation: { tier: 1, concept: '$\\ce{H2O}$', origin: 'HUMAN' },
      },
    ],
  };

  it('keeps sources and hashes but no HTML, and renders back to the identical version', () => {
    const full = validateImportDocument(doc).records[0]!;
    const lean = validateImportDocument(doc, { discardHtml: true }).records[0]!;
    expect(lean.prepared?.stem.html).toBe('');
    expect(lean.prepared?.options.map((o) => o.html)).toEqual(['', '']);
    expect(lean.prepared?.versionHash).toBe(full.prepared?.versionHash);
    expect(JSON.stringify(lean.prepared)).not.toContain('katex');
    expect(renderImportRecord(lean)).toEqual(full.prepared);
  });
});

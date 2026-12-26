import { describe, expect, it } from 'vitest';
import type { CqContent, McqContent } from '@hsc/content-format';
import { emptyForm, isDirty, toContent, toForm } from './form-model';

const mcq: McqContent = {
  type: 'MCQ',
  language: 'BN',
  stem: 'প্রশ্ন',
  mcqFormat: 'STANDARD',
  difficulty: 'EASY',
  options: [{ text: 'ক' }, { text: 'খ' }, { text: 'গ' }, { text: 'ঘ' }],
  correctOption: 2,
  explanation: {
    tier: 2,
    concept: 'ধারণা',
    origin: 'AI_DRAFTED',
    sourceRef: 'বই',
    generatorLabel: 'g1',
  },
  optionNotes: [{ position: 3, note: 'কেন ভুল' }],
  stimulusContentHash: 'h'.repeat(64),
};
const cq: CqContent = {
  type: 'CQ',
  language: 'BN',
  stem: 'উদ্দীপক',
  subQuestions: [
    {
      label: 'KA',
      prompt: 'ক?',
      marks: 1,
      answer: { text: 'উ১', origin: 'AI_DRAFTED', sourceRef: 'x' },
    },
    { label: 'KHA', prompt: 'খ?', marks: 2 },
    { label: 'GA', prompt: 'গ?', marks: 3, cognitiveLevel: 'APPLICATION' },
    { label: 'GHA', prompt: 'ঘ?', marks: 4 },
  ],
};

describe('form model', () => {
  it('round-trips an untouched MCQ without changing a single field', () => {
    expect(toContent(mcq, toForm(mcq))).toEqual(mcq);
    expect(isDirty(mcq, toForm(mcq))).toBe(false);
  });

  it('round-trips an untouched CQ', () => {
    expect(toContent(cq, toForm(cq))).toEqual({
      ...cq,
      difficulty: null,
      subQuestions: cq.subQuestions.map((s) => ({
        ...s,
        cognitiveLevel: s.cognitiveLevel ?? null,
        answer: s.answer ?? null,
      })),
    });
  });

  it('an edit keeps hidden fields (tier, sourceRef, stimulus hash) and marks AI-drafted text as human-edited', () => {
    const f = toForm(mcq);
    if (f.kind !== 'MCQ') throw new Error('kind');
    f.concept = 'নতুন ধারণা';
    const c = toContent(mcq, f);
    expect(c.type === 'MCQ' && c.explanation).toMatchObject({
      tier: 2,
      concept: 'নতুন ধারণা',
      origin: 'AI_DRAFTED_HUMAN_EDITED',
      sourceRef: 'বই',
      generatorLabel: 'g1',
    });
    expect(c.type === 'MCQ' && c.stimulusContentHash).toBe('h'.repeat(64));
    expect(isDirty(mcq, f)).toBe(true);
  });

  it('untouched AI text keeps its origin; clearing every explanation field removes the explanation', () => {
    const f = toForm(mcq);
    if (f.kind !== 'MCQ') throw new Error('kind');
    f.stem = 'বদলানো প্রশ্ন';
    expect(
      toContent(mcq, f).type === 'MCQ' && (toContent(mcq, f) as McqContent).explanation?.origin,
    ).toBe('AI_DRAFTED');
    f.concept = '  ';
    expect((toContent(mcq, f) as McqContent).explanation).toBeNull();
  });

  it('option notes follow their option; empty notes are dropped; the correct position is 1-based', () => {
    const f = toForm(mcq);
    if (f.kind !== 'MCQ') throw new Error('kind');
    expect(f.notes).toEqual(['', '', 'কেন ভুল', '']);
    f.correct = 4;
    f.notes[0] = 'নোট';
    const c = toContent(mcq, f) as McqContent;
    expect(c.correctOption).toBe(4);
    expect(c.optionNotes).toEqual([
      { position: 1, note: 'নোট' },
      { position: 3, note: 'কেন ভুল' },
    ]);
  });

  it('marks: blank means the default (omitted), a number is kept', () => {
    const f = toForm(mcq);
    if (f.kind !== 'MCQ') throw new Error('kind');
    expect('marks' in toContent(mcq, f)).toBe(false);
    f.marks = '2';
    expect((toContent(mcq, f) as McqContent).marks).toBe(2);
  });

  it('CQ: an emptied answer is removed, a changed AI answer becomes human-edited, labels stay in order', () => {
    const f = toForm(cq);
    if (f.kind !== 'CQ') throw new Error('kind');
    expect(f.subs.map((s) => s.label)).toEqual(['KA', 'KHA', 'GA', 'GHA']);
    f.subs[0]!.answer = 'উ১ সংশোধিত';
    const c = toContent(cq, f) as CqContent;
    expect(c.subQuestions[0]?.answer).toMatchObject({
      text: 'উ১ সংশোধিত',
      origin: 'AI_DRAFTED_HUMAN_EDITED',
      sourceRef: 'x',
    });
    f.subs[0]!.answer = '';
    expect((toContent(cq, f) as CqContent).subQuestions[0]?.answer).toBeNull();
  });

  it('a blank new form is a starting point for each type', () => {
    const m = emptyForm('MCQ');
    expect(m.kind === 'MCQ' && m.options).toHaveLength(4);
    const q = emptyForm('CQ');
    expect(q.kind === 'CQ' && q.subs.map((s) => s.marks)).toEqual(['1', '2', '3', '4']);
    expect(toContent(null, m).type).toBe('MCQ');
  });
});

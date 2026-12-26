import { describe, expect, it } from 'vitest';
import { emptyForm, toContent } from './form-model';
import { questionContentSchema } from './content-schema';

describe('questionContentSchema', () => {
  it('accepts what the form model produces, MCQ and CQ', () => {
    for (const kind of ['MCQ', 'CQ'] as const)
      expect(questionContentSchema.safeParse(toContent(null, emptyForm(kind))).success).toBe(true);
  });

  it('rejects a bare type, which would make the services throw on options.forEach', () => {
    expect(questionContentSchema.safeParse({ type: 'MCQ' }).success).toBe(false);
    expect(questionContentSchema.safeParse({ type: 'CQ', language: 'BN', stem: '' }).success).toBe(
      false,
    );
    expect(questionContentSchema.safeParse(null).success).toBe(false);
    expect(questionContentSchema.safeParse({ type: 'OTHER' }).success).toBe(false);
  });

  it('rejects wrong types inside the shape', () => {
    const ok = toContent(null, emptyForm('MCQ'));
    expect(questionContentSchema.safeParse({ ...ok, options: 'nope' }).success).toBe(false);
    expect(questionContentSchema.safeParse({ ...ok, stem: 5 }).success).toBe(false);
    expect(questionContentSchema.safeParse({ ...ok, correctOption: '1' }).success).toBe(false);
    expect(questionContentSchema.safeParse({ ...ok, stem: 'x'.repeat(40_001) }).success).toBe(
      false,
    );
  });

  it('keeps hidden fields that travel from version to version', () => {
    const base = {
      ...toContent(null, emptyForm('MCQ')),
      explanation: {
        tier: 2,
        concept: 'c',
        origin: 'AI_DRAFTED',
        sourceRef: 'p.12',
        generatorLabel: 'g',
      },
    };
    const r = questionContentSchema.safeParse(base);
    expect(r.success && r.data).toMatchObject({ explanation: { sourceRef: 'p.12', tier: 2 } });
  });
});

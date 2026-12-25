import { describe, expect, it } from 'vitest';
import { getDict } from '@/i18n';
import { PAGE_MCQ, PAGE_PASSAGE } from '@/preview/student-mocks';
import { TITLE_STEM_MAX, buildQuestionMetadata, questionTitle, titleLead } from './question-page';

const t = getDict('bn');

describe('/q/[publicCode] <title> (PRD K.7)', () => {
  it('leads with the stem, cut at a word boundary, then the readable heading and the brand', () => {
    const stem =
      'একটি বস্তুর ভর ২ কেজি এবং বেগ ৩ মিটার প্রতি সেকেন্ড হলে বস্তুটির গতিশক্তি কত জুল হবে তা নির্ণয় করো';
    const lead = titleLead(stem);
    expect(lead.length).toBeLessThanOrEqual(TITLE_STEM_MAX + 1);
    expect(lead.endsWith('…')).toBe(true);
    expect(stem.startsWith(lead.slice(0, -1))).toBe(true);
    expect(questionTitle(PAGE_MCQ, stem, t)).toMatch(new RegExp(`^${lead} · .+ · TestCraftEdu$`));
  });

  it('two questions of one chapter get different titles; none carries the public code', () => {
    const a = questionTitle(PAGE_MCQ, 'নিউটনের দ্বিতীয় সূত্র কোনটি?', t);
    const b = questionTitle(PAGE_MCQ, 'বৃত্তাকার পথে ঘূর্ণনরত কণার ত্বরণ কোন দিকে?', t);
    expect(a).not.toBe(b);
    for (const title of [a, b]) expect(title).not.toContain(PAGE_MCQ.question.publicCode);
  });

  it('formula-only stems and no description fall back to the heading alone', () => {
    expect(titleLead('… …')).toBe('');
    expect(questionTitle(PAGE_PASSAGE, null, t)).not.toMatch(/^ · /);
    const meta = buildQuestionMetadata(PAGE_MCQ, 'নিউটনের দ্বিতীয় সূত্র কোনটি?', null, t);
    expect(meta.title).toContain('নিউটনের দ্বিতীয় সূত্র কোনটি?');
    expect(meta.openGraph?.title).toBe(meta.title);
  });
});

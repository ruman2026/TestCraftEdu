import { describe, expect, it } from 'vitest';
import { bn } from '@/i18n/bn';
import { en } from '@/i18n/en';
import { HSC_FIRST_PAGE, hscChapterName, hscCrumbs, hscHref, hscPaperName } from './hsc-nav';

const S = bn.student;
const PHY = { slug: 'physics', nameBn: 'পদার্থবিজ্ঞান' };
const P1 = { slug: '1st-paper', nameBn: '১ম পত্র' };
const ICT = { slug: 'ict', nameBn: 'তথ্য ও যোগাযোগ প্রযুক্তি' };
const SINGLE = { slug: 'single', nameBn: 'একক পত্র' };
const CH = { slug: 'dynamics', nameBn: 'গতিবিদ্যা' };
const TOPIC = { slug: 'projectile', nameBn: 'প্রক্ষেপক গতি' };

describe('HSC paths (PRD K.7 canonical /hsc/[subject]/[paper]/[chapter])', () => {
  it('builds lowercase ASCII paths, `single` for a one-paper subject', () => {
    expect(hscHref.subjects).toBe('/hsc');
    expect(hscHref.papers('physics')).toBe('/hsc/physics');
    expect(hscHref.chapters('ict', 'single')).toBe('/hsc/ict/single');
    expect(hscHref.chapter('physics', '1st-paper', 'dynamics')).toBe(
      '/hsc/physics/1st-paper/dynamics',
    );
    expect(hscHref.topic('physics', '1st-paper', 'dynamics', 'projectile')).toBe(
      '/hsc/physics/1st-paper/dynamics/projectile',
    );
  });

  it('chapter and topic pages carry the first 10 stems (K.7)', () => {
    expect(HSC_FIRST_PAGE).toBe(10);
  });
});

describe('names', () => {
  it('paper name: "পদার্থবিজ্ঞান ১ম পত্র"; a one-paper subject is the subject, never "একক পত্র"', () => {
    expect(hscPaperName(PHY, P1, S)).toBe('পদার্থবিজ্ঞান ১ম পত্র');
    expect(hscPaperName(ICT, SINGLE, S)).toBe('তথ্য ও যোগাযোগ প্রযুক্তি');
  });

  it('chapter name with the UI language digits', () => {
    expect(hscChapterName({ chapterNo: 3, nameBn: 'গতিবিদ্যা' }, S, 'bn')).toBe('অধ্যায় ৩: গতিবিদ্যা');
    expect(hscChapterName({ chapterNo: 3, nameBn: 'গতিবিদ্যা' }, en.student, 'en')).toBe(
      'Chapter 3: গতিবিদ্যা',
    );
  });
});

describe('breadcrumbs (K.5)', () => {
  it('full trail; the last crumb is the page itself', () => {
    const c = hscCrumbs({ subject: PHY, paper: P1, chapter: CH, topic: TOPIC }, S);
    expect(c.map((x) => x.label)).toEqual([
      'হোম',
      'অধ্যায়ভিত্তিক প্রশ্ন',
      'পদার্থবিজ্ঞান',
      'পদার্থবিজ্ঞান ১ম পত্র',
      'গতিবিদ্যা',
      'প্রক্ষেপক গতি',
    ]);
    expect(c.map((x) => x.href)).toEqual([
      '/',
      '/hsc',
      '/hsc/physics',
      '/hsc/physics/1st-paper',
      '/hsc/physics/1st-paper/dynamics',
      null,
    ]);
  });

  it('each level ends at itself; ICT never shows "একক পত্র"', () => {
    expect(hscCrumbs({}, S).map((x) => x.href)).toEqual(['/', null]);
    const ict = hscCrumbs({ subject: ICT, paper: SINGLE }, S);
    expect(ict.at(-1)).toEqual({ label: 'তথ্য ও যোগাযোগ প্রযুক্তি', href: null });
    expect(JSON.stringify(ict)).not.toContain('একক পত্র');
  });
});

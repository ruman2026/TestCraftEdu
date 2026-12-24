import { describe, expect, it } from 'vitest';
import { bn } from '@/i18n/bn';
import { en } from '@/i18n/en';
import {
  blockRange,
  boardCrumbs,
  boardHref,
  boardName,
  defaultSection,
  paperBlocks,
  paperCountLine,
  paperHeading,
  paperName,
  printedNumber,
} from './board-nav';

// PRD C.3, K.5, K.7: board URLs, names, breadcrumbs, honest counts and passage blocks (pure helpers).

const S = bn.student;
const DHAKA = { slug: 'dhaka', nameBn: 'ঢাকা', nameEn: 'Dhaka', isAllBoards: false };
const ALL = { slug: 'all-boards', nameBn: 'সকল বোর্ড', nameEn: 'All boards', isAllBoards: true };
const ICT = { slug: 'single', nameBn: 'একক পত্র', isSingle: true };
const P1 = { slug: '1st-paper', nameBn: '১ম পত্র', isSingle: false };

describe('board paths and names', () => {
  it('builds the canonical lowercase paths, the section last (K.7)', () => {
    expect(boardHref.chooser).toBe('/board');
    expect(boardHref.years('dhaka')).toBe('/board/dhaka');
    expect(boardHref.subjects('dhaka', 2025)).toBe('/board/dhaka/2025');
    expect(boardHref.papers('dhaka', 2025, 'physics')).toBe('/board/dhaka/2025/physics');
    expect(boardHref.paper('dhaka', 2025, 'physics', '1st-paper', 'MCQ')).toBe(
      '/board/dhaka/2025/physics/1st-paper/mcq',
    );
    expect(boardHref.paper('all-boards', 2024, 'ict', 'single', 'COMBINED')).toBe(
      '/board/all-boards/2024/ict/single/combined',
    );
  });

  it('names a board "ঢাকা বোর্ড", but the all-board body keeps its own name', () => {
    expect(boardName(DHAKA, S)).toBe('ঢাকা বোর্ড');
    expect(boardName(ALL, S)).toBe('সকল বোর্ড');
  });

  it('a one-paper subject is just its name: never "একক পত্র" in a heading', () => {
    expect(paperName({ subjectNameBn: 'রসায়ন', paper: P1 }, S)).toBe('রসায়ন ১ম পত্র');
    const ict = paperName({ subjectNameBn: 'তথ্য ও যোগাযোগ প্রযুক্তি', paper: ICT }, S);
    expect(ict).toBe('তথ্য ও যোগাযোগ প্রযুক্তি');
    expect(
      paperHeading(
        { body: DHAKA, year: 2019, subjectNameBn: 'তথ্য ও যোগাযোগ প্রযুক্তি', paper: ICT },
        S,
        'bn',
      ),
    ).toBe('ঢাকা বোর্ড ২০১৯ · তথ্য ও যোগাযোগ প্রযুক্তি');
  });

  it('prints question numbers as printed, with the UI language digits for plain numbers', () => {
    expect(printedNumber('12', 'bn')).toBe('১২');
    expect(printedNumber('12', 'en')).toBe('12');
    expect(printedNumber('3(ক)', 'bn')).toBe('3(ক)');
    expect(printedNumber('১২', 'en')).toBe('১২');
  });
});

describe('honest counts (PRD C.3)', () => {
  it('says "২৫টির মধ্যে ২৩টি প্রশ্ন আছে" only when the paper is known to be incomplete', () => {
    expect(paperCountLine(23, 25, S, 'bn')).toBe('২৫টির মধ্যে ২৩টি প্রশ্ন আছে');
    expect(paperCountLine(23, 25, en.student, 'en')).toBe('23 of 25 questions available');
    expect(paperCountLine(25, 25, S, 'bn')).toBe('২৫টি প্রশ্ন');
    expect(paperCountLine(23, null, S, 'bn')).toBe('২৩টি প্রশ্ন');
    // more published than expected (a data slip) never claims a shortfall
    expect(paperCountLine(26, 25, S, 'bn')).toBe('২৬টি প্রশ্ন');
  });

  it('links a paper to MCQ, else CQ, else COMBINED; nothing published = no link', () => {
    expect(defaultSection([{ section: 'CQ' }, { section: 'MCQ' }])).toBe('MCQ');
    expect(defaultSection([{ section: 'CQ' }])).toBe('CQ');
    expect(defaultSection([{ section: 'COMBINED' }])).toBe('COMBINED');
    expect(defaultSection([])).toBeNull();
  });
});

describe('breadcrumbs (K.5)', () => {
  it('হোম › বোর্ড প্রশ্ন › ঢাকা › ২০২৫ › পদার্থবিজ্ঞান ১ম পত্র, the last one not a link', () => {
    const c = boardCrumbs(
      { body: DHAKA, year: 2025, subject: { slug: 'physics', nameBn: 'পদার্থবিজ্ঞান' }, paper: P1 },
      S,
      'bn',
    );
    expect(c.map((x) => x.label)).toEqual([
      'হোম',
      'বোর্ড প্রশ্ন',
      'ঢাকা',
      '২০২৫',
      'পদার্থবিজ্ঞান ১ম পত্র',
    ]);
    expect(c.map((x) => x.href)).toEqual([
      '/',
      '/board',
      '/board/dhaka',
      '/board/dhaka/2025',
      null,
    ]);
  });

  it('each step ends at itself', () => {
    expect(boardCrumbs({}, S, 'bn').map((x) => x.href)).toEqual(['/', null]);
    expect(boardCrumbs({ body: DHAKA }, S, 'bn').at(-1)).toEqual({ label: 'ঢাকা', href: null });
    const subj = boardCrumbs(
      { body: DHAKA, year: 2025, subject: { slug: 'ict', nameBn: 'তথ্য ও যোগাযোগ প্রযুক্তি' } },
      en.student,
      'en',
    );
    expect(subj.map((x) => x.label)).toEqual([
      'Home',
      'Board questions',
      'ঢাকা',
      '2025',
      'তথ্য ও যোগাযোগ প্রযুক্তি',
    ]);
    expect(subj.at(-1)?.href).toBeNull();
    const ict = boardCrumbs(
      {
        body: DHAKA,
        year: 2019,
        subject: { slug: 'ict', nameBn: 'তথ্য ও যোগাযোগ প্রযুক্তি' },
        paper: ICT,
      },
      S,
      'bn',
    );
    expect(ict.map((x) => x.label).join(' ')).not.toContain('একক পত্র');
  });
});

describe('passage blocks (PRD D.3.8, §4.4.2)', () => {
  const item = (n: number, label: string, stim: string | null) => ({
    sortKey: n,
    questionNumberLabel: label,
    question: {
      publicCode: `Q00000${n}`,
      stimulus: stim ? { id: stim, titleBn: null, bodyHtml: `<p>${stim}</p>` } : null,
    },
  });

  it('groups consecutive members of one passage, keeps order, and never merges different passages', () => {
    const blocks = paperBlocks([
      item(1, '1', null),
      item(12, '12', 'A'),
      item(13, '13', 'A'),
      item(14, '14', 'A'),
      item(15, '15', 'B'),
      item(16, '16', null),
    ]);
    expect(blocks.map((b) => [b.stimulus?.id ?? null, b.members.map((m) => m.sortKey)])).toEqual([
      [null, [1]],
      ['A', [12, 13, 14]],
      ['B', [15]],
      [null, [16]],
    ]);
  });

  it('claims a number range only for plain printed numbers and more than one member', () => {
    expect(blockRange([item(12, '12', 'A'), item(14, '14', 'A')].map((i) => i))).toEqual({
      from: 12,
      to: 14,
    });
    expect(blockRange([item(46, '46', 'A')])).toBeNull();
    expect(blockRange([item(3, '3(ক)', 'A'), item(4, '4', 'A')])).toBeNull();
  });
});

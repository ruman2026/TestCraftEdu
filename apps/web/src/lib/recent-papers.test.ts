import { afterEach, describe, expect, it, vi } from 'vitest';
import { bn } from '@/i18n/bn';
import { en } from '@/i18n/en';
import {
  RECENT_KEY,
  RECENT_MAX,
  addRecent,
  parseRecent,
  readRecent,
  recentHref,
  recentLabel,
  recordRecent,
  type RecentPaper,
} from './recent-papers';

// PRD K.5 device-local recent board papers: what is read back from storage is untrusted, capped and deduplicated.

const paper = (over: Partial<RecentPaper> = {}): RecentPaper => ({
  body: 'dhaka',
  bodyNameBn: 'ঢাকা',
  year: 2025,
  subject: 'physics',
  subjectNameBn: 'পদার্থবিজ্ঞান',
  paper: '1st-paper',
  paperNameBn: '১ম পত্র',
  isSingle: false,
  section: 'MCQ',
  ...over,
});

describe('recent papers', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('parses stored JSON and drops anything malformed, foreign or oversized', () => {
    expect(parseRecent(null)).toEqual([]);
    expect(parseRecent('not json')).toEqual([]);
    expect(parseRecent('{"a":1}')).toEqual([]);
    const good = paper();
    const raw = JSON.stringify([
      { ...good, body: 'Dhaka!' }, // bad slug
      { ...good, extra: 'x' }, // unknown key (strict)
      { ...good, year: 1066 },
      { ...good, bodyNameBn: 'x'.repeat(200) },
      good,
    ]);
    expect(parseRecent(raw)).toEqual([good]);
  });

  it('puts the visited paper first, keeps one entry per paper (any section), at most three', () => {
    let list: RecentPaper[] = [];
    list = addRecent(list, paper());
    list = addRecent(list, paper({ body: 'rajshahi', bodyNameBn: 'রাজশাহী' }));
    list = addRecent(list, paper({ section: 'CQ' })); // same paper, other tab: moves to the front
    expect(list.map((p) => [p.body, p.section])).toEqual([
      ['dhaka', 'CQ'],
      ['rajshahi', 'MCQ'],
    ]);
    for (const year of [2021, 2022, 2023]) list = addRecent(list, paper({ year }));
    expect(list).toHaveLength(RECENT_MAX);
    expect(list.map((p) => p.year)).toEqual([2023, 2022, 2021]);
  });

  it('links straight to the paper page and labels it with real names (no "একক পত্র")', () => {
    expect(recentHref(paper())).toBe('/board/dhaka/2025/physics/1st-paper/mcq');
    expect(recentLabel(paper(), bn.student, 'bn')).toBe('ঢাকা ২০২৫ · পদার্থবিজ্ঞান ১ম পত্র');
    expect(recentLabel(paper(), en.student, 'en')).toBe('ঢাকা 2025 · পদার্থবিজ্ঞান ১ম পত্র');
    const ict = paper({
      subject: 'ict',
      subjectNameBn: 'তথ্য ও যোগাযোগ প্রযুক্তি',
      paper: 'single',
      paperNameBn: 'একক পত্র',
      isSingle: true,
    });
    expect(recentLabel(ict, bn.student, 'bn')).toBe('ঢাকা ২০২৫ · তথ্য ও যোগাযোগ প্রযুক্তি');
    expect(recentHref(ict)).toBe('/board/dhaka/2025/ict/single/mcq');
  });

  it('records to localStorage and reads it back', () => {
    const store = new Map<string, string>();
    vi.stubGlobal('window', {
      localStorage: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => void store.set(k, v),
      },
    });
    recordRecent(paper());
    recordRecent(paper({ body: 'sylhet', bodyNameBn: 'সিলেট' }));
    expect(readRecent().map((p) => p.body)).toEqual(['sylhet', 'dhaka']);
    expect(JSON.parse(store.get(RECENT_KEY) ?? '[]')).toHaveLength(2);
  });

  it('storage that throws (private mode, quota) is ignored: nothing remembered, nothing breaks', () => {
    vi.stubGlobal('window', {
      localStorage: {
        getItem: () => {
          throw new Error('denied');
        },
        setItem: () => {
          throw new Error('quota');
        },
      },
    });
    expect(() => recordRecent(paper())).not.toThrow();
    expect(readRecent()).toEqual([]);
  });
});

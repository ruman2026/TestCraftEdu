import { describe, expect, it } from 'vitest';
import { academicNeeds } from './academic-needs';
import { loadGolden, type GoldenRecord } from './load';

const rec = (over: Partial<GoldenRecord>): GoldenRecord => ({
  importKey: 'x-key-01',
  type: 'MCQ',
  language: 'BN',
  stem: 's',
  ...over,
});

describe('academicNeeds', () => {
  it('collects subjects, papers, chapters, topics, bodies and variants from the records', () => {
    const n = academicNeeds({
      records: [
        rec({
          mappings: [
            { subject: 'PHY', paper: 1, chapter: 2 },
            { subject: 'PHY', paper: 1, chapter: 1, topic: 'kinetic-energy' },
          ],
          appearances: [
            {
              body: 'DHA',
              year: 2022,
              section: 'MCQ',
              syllabusVariant: 'SHORT_2022',
              subject: 'PHY',
              paper: 1,
            },
          ],
        }),
        rec({
          mappings: [{ subject: 'CHEM', paper: 2, chapter: 1 }],
          appearances: [{ body: 'ALL_BOARDS', year: 2024, section: 'COMBINED' }],
        }),
      ],
    });
    expect(n.subjects.map((s) => s.code)).toEqual(['CHEM', 'PHY']);
    expect(n.subjects[1]?.papers[0]?.chapters).toEqual([
      { chapterNo: 1, topics: ['kinetic-energy'] },
      { chapterNo: 2, topics: [] },
    ]);
    expect(n.bodies).toEqual(['ALL_BOARDS', 'DHA']);
    expect(n.variants).toEqual([{ code: 'SHORT_2022', years: [2022] }]);
  });

  it('an appearance on a paper that no mapping mentions still needs that paper', () => {
    const n = academicNeeds({
      records: [
        rec({
          appearances: [{ body: 'DHA', year: 2025, section: 'MCQ', subject: 'ICT', paper: 0 }],
        }),
      ],
    });
    expect(n.subjects).toEqual([{ code: 'ICT', papers: [{ paperNo: 0, chapters: [] }] }]);
  });

  it('covers every code the sample uses', () => {
    const n = academicNeeds(loadGolden('sample').doc);
    expect(n.subjects.map((s) => s.code)).toEqual(['CHEM', 'PHY']);
    expect(n.bodies).toEqual(['ALL_BOARDS', 'DHA', 'RAJ']);
    expect(n.variants).toEqual([]); // Full-Syllabus-Only: the sample names no short syllabus
  });
});

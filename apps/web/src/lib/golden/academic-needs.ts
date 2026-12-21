import type { GoldenDoc } from './load';

/**
 * The academic rows a Golden Dataset needs before it can import: the subjects, papers, chapters and topics its
 * `mappings` point at, and the exam bodies and syllabus variants its `appearances` point at. Derived from the
 * records themselves, so the real 50 questions need no hand-kept list (and no edit to the test world) when
 * their codes differ from the sample's.
 */
export interface AcademicNeeds {
  subjects: Array<{
    code: string;
    papers: Array<{ paperNo: number; chapters: Array<{ chapterNo: number; topics: string[] }> }>;
  }>;
  bodies: string[];
  /** Short-syllabus variants and the exam years their appearances name. */
  variants: Array<{ code: string; years: number[] }>;
}

export function academicNeeds(doc: Pick<GoldenDoc, 'records'>): AcademicNeeds {
  const subjects = new Map<string, Map<number, Map<number, Set<string>>>>();
  const paper = (subject: string, no: number) => {
    const papers = subjects.get(subject) ?? new Map<number, Map<number, Set<string>>>();
    subjects.set(subject, papers);
    const chapters = papers.get(no) ?? new Map<number, Set<string>>();
    papers.set(no, chapters);
    return chapters;
  };
  const bodies = new Set<string>();
  const variants = new Map<string, Set<number>>();

  for (const r of doc.records) {
    for (const m of (r['mappings'] ?? []) as Array<{
      subject: string;
      paper: number;
      chapter: number;
      topic?: string | null;
    }>) {
      const chapters = paper(m.subject, m.paper);
      const topics = chapters.get(m.chapter) ?? new Set<string>();
      chapters.set(m.chapter, topics);
      if (m.topic) topics.add(m.topic);
    }
    for (const a of r.appearances ?? []) {
      bodies.add(a.body);
      if (a.syllabusVariant) {
        const years = variants.get(a.syllabusVariant) ?? new Set<number>();
        years.add(a.year);
        variants.set(a.syllabusVariant, years);
      }
      const ap = a as { subject?: string; paper?: number | null };
      if (ap.subject) paper(ap.subject, ap.paper ?? 0);
    }
  }

  return {
    subjects: [...subjects.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([code, papers]) => ({
        code,
        papers: [...papers.entries()]
          .sort(([a], [b]) => a - b)
          .map(([paperNo, chapters]) => ({
            paperNo,
            chapters: [...chapters.entries()]
              .sort(([a], [b]) => a - b)
              .map(([chapterNo, topics]) => ({ chapterNo, topics: [...topics].sort() })),
          })),
      })),
    bodies: [...bodies].sort(),
    variants: [...variants.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([code, years]) => ({ code, years: [...years].sort((a, b) => a - b) })),
  };
}

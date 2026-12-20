/**
 * P1-S3 reference data (founder-approved, PRD A.3 / D.2). Deliberately NO chapters or topics: the
 * official NCTB chapter list is supplied later and must never be invented here.
 * Lives in the worker (not @hsc/db) so these strings are never bundled into the web build.
 */
export interface PaperSeed {
  paperNo: number;
  slug: string;
  nameBn: string;
  nameEn: string;
}
export interface SubjectSeed {
  code: string;
  slug: string;
  nameBn: string;
  nameEn: string;
  isCompulsory: boolean;
  papers: PaperSeed[];
}

const FIRST: PaperSeed = { paperNo: 1, slug: '1st-paper', nameBn: '১ম পত্র', nameEn: '1st Paper' };
const SECOND: PaperSeed = { paperNo: 2, slug: '2nd-paper', nameBn: '২য় পত্র', nameEn: '2nd Paper' };
const SINGLE: PaperSeed = { paperNo: 0, slug: 'single', nameBn: 'একক পত্র', nameEn: 'Single Paper' };

export const LEVEL = { code: 'HSC', slug: 'hsc', nameBn: 'এইচএসসি', nameEn: 'HSC' } as const;

export const CURRICULUM = {
  code: 'NCTB_2013',
  nameBn: 'এনসিটিবি এইচএসসি ২০১৩ সিলেবাস',
  nameEn: 'NCTB HSC 2013 Syllabus',
  effectiveFromYear: 2013,
  effectiveToYear: null,
} as const;

export const STUDY_GROUP = { code: 'SCIENCE', nameBn: 'বিজ্ঞান', nameEn: 'Science' } as const;

export const SUBJECTS: readonly SubjectSeed[] = [
  {
    code: 'PHY',
    slug: 'physics',
    nameBn: 'পদার্থবিজ্ঞান',
    nameEn: 'Physics',
    isCompulsory: true,
    papers: [FIRST, SECOND],
  },
  {
    code: 'CHEM',
    slug: 'chemistry',
    nameBn: 'রসায়ন',
    nameEn: 'Chemistry',
    isCompulsory: true,
    papers: [FIRST, SECOND],
  },
  {
    code: 'HMATH',
    slug: 'higher-math',
    nameBn: 'উচ্চতর গণিত',
    nameEn: 'Higher Mathematics',
    isCompulsory: false,
    papers: [FIRST, SECOND],
  },
  {
    code: 'BIO',
    slug: 'biology',
    nameBn: 'জীববিজ্ঞান',
    nameEn: 'Biology',
    isCompulsory: false,
    papers: [FIRST, SECOND],
  },
  {
    code: 'ICT',
    slug: 'ict',
    nameBn: 'তথ্য ও যোগাযোগ প্রযুক্তি',
    nameEn: 'ICT',
    isCompulsory: true,
    papers: [SINGLE],
  },
];

export interface ExamBodySeed {
  code: string;
  slug: string;
  nameBn: string;
  nameEn: string;
}

/** Nine general boards + ALL_BOARDS (PRD D.2). `dhaka` and `all-boards` are PRD K.7; the other slugs are derived from the English names. */
export const EXAM_BODIES: readonly ExamBodySeed[] = [
  { code: 'DHA', slug: 'dhaka', nameBn: 'ঢাকা', nameEn: 'Dhaka' },
  { code: 'RAJ', slug: 'rajshahi', nameBn: 'রাজশাহী', nameEn: 'Rajshahi' },
  { code: 'CUM', slug: 'cumilla', nameBn: 'কুমিল্লা', nameEn: 'Cumilla' },
  { code: 'JES', slug: 'jashore', nameBn: 'যশোর', nameEn: 'Jashore' },
  { code: 'CTG', slug: 'chattogram', nameBn: 'চট্টগ্রাম', nameEn: 'Chattogram' },
  { code: 'BAR', slug: 'barishal', nameBn: 'বরিশাল', nameEn: 'Barishal' },
  { code: 'SYL', slug: 'sylhet', nameBn: 'সিলেট', nameEn: 'Sylhet' },
  { code: 'DIN', slug: 'dinajpur', nameBn: 'দিনাজপুর', nameEn: 'Dinajpur' },
  { code: 'MYM', slug: 'mymensingh', nameBn: 'ময়মনসিংহ', nameEn: 'Mymensingh' },
  { code: 'ALL_BOARDS', slug: 'all-boards', nameBn: 'সকল বোর্ড', nameEn: 'All Boards' },
];

/**
 * P1-S3 reference data (founder-approved, PRD A.3 / D.2), plus the approved chapter list (CHAPTERS, below).
 * Deliberately NO topics: they are supplied later and must never be invented here.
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

/**
 * Founder-approved official NCTB HSC Science chapter list (81 chapters, 9 papers). Chapters only: topics are
 * added later and must never be invented here. Keyed by subject code, then paperNo (ICT single paper = 0).
 */
export interface ChapterSeed {
  chapterNo: number;
  nameBn: string;
  nameEn: string;
}

export const CHAPTERS: Readonly<Record<string, Readonly<Record<number, readonly ChapterSeed[]>>>> =
  {
    PHY: {
      1: [
        { chapterNo: 1, nameBn: 'ভৌত জগৎ ও পরিমাপ', nameEn: 'Physical World and Measurement' },
        { chapterNo: 2, nameBn: 'ভেক্টর', nameEn: 'Vector' },
        { chapterNo: 3, nameBn: 'গতিবিদ্যা', nameEn: 'Dynamics' },
        { chapterNo: 4, nameBn: 'নিউটনিয়ান বলবিদ্যা', nameEn: 'Newtonian Mechanics' },
        { chapterNo: 5, nameBn: 'কাজ, শক্তি ও ক্ষমতা', nameEn: 'Work, Energy and Power' },
        { chapterNo: 6, nameBn: 'মহাকর্ষ ও অভিকর্ষ', nameEn: 'Gravitation and Gravity' },
        { chapterNo: 7, nameBn: 'পদার্থের গাঠনিক ধর্ম', nameEn: 'Structural Properties of Matter' },
        { chapterNo: 8, nameBn: 'পর্যায়বৃত্ত গতি', nameEn: 'Periodic Motion' },
        { chapterNo: 9, nameBn: 'তরঙ্গ', nameEn: 'Wave' },
        {
          chapterNo: 10,
          nameBn: 'আদর্শ গ্যাস ও গ্যাসের গতিতত্ত্ব',
          nameEn: 'Ideal Gas and Kinetic Theory',
        },
      ],
      2: [
        { chapterNo: 1, nameBn: 'তাপগতিবিদ্যা', nameEn: 'Thermodynamics' },
        { chapterNo: 2, nameBn: 'স্থির তড়িৎ', nameEn: 'Static Electricity' },
        { chapterNo: 3, nameBn: 'চল তড়িৎ', nameEn: 'Current Electricity' },
        {
          chapterNo: 4,
          nameBn: 'তড়িৎ প্রবাহের চৌম্বক ক্রিয়া ও চুম্বকত্ব',
          nameEn: 'Magnetic Effect of Current and Magnetism',
        },
        {
          chapterNo: 5,
          nameBn: 'তাড়িতচৌম্বক আবেশ ও পরিবর্তী প্রবাহ',
          nameEn: 'Electromagnetic Induction and Alternating Current',
        },
        { chapterNo: 6, nameBn: 'জ্যামিতিক আলোকবিজ্ঞান', nameEn: 'Geometrical Optics' },
        { chapterNo: 7, nameBn: 'ভৌত আলোকবিজ্ঞান', nameEn: 'Physical Optics' },
        {
          chapterNo: 8,
          nameBn: 'আধুনিক পদার্থবিজ্ঞানের সূচনা',
          nameEn: 'Introduction to Modern Physics',
        },
        {
          chapterNo: 9,
          nameBn: 'পরমাণুর মডেল ও নিউক্লিয়ার পদার্থবিজ্ঞান',
          nameEn: 'Atomic Model and Nuclear Physics',
        },
        {
          chapterNo: 10,
          nameBn: 'সেমিকন্ডাক্টর ও ইলেকট্রনিক্স',
          nameEn: 'Semiconductor and Electronics',
        },
        { chapterNo: 11, nameBn: 'জ্যোতির্বিজ্ঞান', nameEn: 'Astronomy' },
      ],
    },
    CHEM: {
      1: [
        { chapterNo: 1, nameBn: 'ল্যাবরেটরির নিরাপদ ব্যবহার', nameEn: 'Safe Laboratory Use' },
        { chapterNo: 2, nameBn: 'গুণগত রসায়ন', nameEn: 'Qualitative Chemistry' },
        {
          chapterNo: 3,
          nameBn: 'মৌলের পর্যায়বৃত্ত ধর্ম ও রাসায়নিক বন্ধন',
          nameEn: 'Periodic Properties of Elements and Chemical Bonding',
        },
        { chapterNo: 4, nameBn: 'রাসায়নিক পরিবর্তন', nameEn: 'Chemical Change' },
        { chapterNo: 5, nameBn: 'কর্মমুখী রসায়ন', nameEn: 'Working Chemistry' },
      ],
      2: [
        { chapterNo: 1, nameBn: 'পরিবেশ রসায়ন', nameEn: 'Environmental Chemistry' },
        { chapterNo: 2, nameBn: 'জৈব রসায়ন', nameEn: 'Organic Chemistry' },
        { chapterNo: 3, nameBn: 'পরিমাণগত রসায়ন', nameEn: 'Quantitative Chemistry' },
        { chapterNo: 4, nameBn: 'তড়িৎ রসায়ন', nameEn: 'Electrochemistry' },
        { chapterNo: 5, nameBn: 'অর্থনৈতিক রসায়ন', nameEn: 'Economic Chemistry' },
      ],
    },
    HMATH: {
      1: [
        { chapterNo: 1, nameBn: 'ম্যাট্রিক্স ও নির্ণায়ক', nameEn: 'Matrix and Determinant' },
        { chapterNo: 2, nameBn: 'ভেক্টর', nameEn: 'Vector' },
        { chapterNo: 3, nameBn: 'সরলরেখা', nameEn: 'Straight Line' },
        { chapterNo: 4, nameBn: 'বৃত্ত', nameEn: 'Circle' },
        { chapterNo: 5, nameBn: 'বিন্যাস ও সমাবেশ', nameEn: 'Permutation and Combination' },
        { chapterNo: 6, nameBn: 'ত্রিকোণমিতিক অনুপাত', nameEn: 'Trigonometric Ratios' },
        {
          chapterNo: 7,
          nameBn: 'সংযুক্ত কোণের ত্রিকোণমিতিক অনুপাত',
          nameEn: 'Trigonometric Ratios of Associated Angles',
        },
        {
          chapterNo: 8,
          nameBn: 'ফাংশন ও ফাংশনের লেখচিত্র',
          nameEn: 'Function and Graph of Function',
        },
        { chapterNo: 9, nameBn: 'অন্তরীকরণ', nameEn: 'Differentiation' },
        { chapterNo: 10, nameBn: 'যোগজীকরণ', nameEn: 'Integration' },
      ],
      2: [
        { chapterNo: 1, nameBn: 'বাস্তব সংখ্যা ও অসমতা', nameEn: 'Real Numbers and Inequalities' },
        { chapterNo: 2, nameBn: 'যোগাশ্রয়ী প্রোগ্রাম', nameEn: 'Linear Programming' },
        { chapterNo: 3, nameBn: 'জটিল সংখ্যা', nameEn: 'Complex Numbers' },
        {
          chapterNo: 4,
          nameBn: 'বহুপদী ও বহুপদী সমীকরণ',
          nameEn: 'Polynomials and Polynomial Equations',
        },
        { chapterNo: 5, nameBn: 'দ্বিপদী বিস্তৃতি', nameEn: 'Binomial Expansion' },
        { chapterNo: 6, nameBn: 'কণিক', nameEn: 'Conics' },
        {
          chapterNo: 7,
          nameBn: 'বিপরীত ত্রিকোণমিতিক ফাংশন ও ত্রিকোণমিতিক সমীকরণ',
          nameEn: 'Inverse Trigonometric Functions and Trigonometric Equations',
        },
        { chapterNo: 8, nameBn: 'স্থিতিবিদ্যা', nameEn: 'Statics' },
        { chapterNo: 9, nameBn: 'সমতলে বস্তুকণার গতি', nameEn: 'Motion of Particles in a Plane' },
        {
          chapterNo: 10,
          nameBn: 'বিস্তার পরিমাপ ও সম্ভাবনা',
          nameEn: 'Measures of Dispersion and Probability',
        },
      ],
    },
    BIO: {
      1: [
        { chapterNo: 1, nameBn: 'কোষ ও এর গঠন', nameEn: 'Cell and Its Structure' },
        { chapterNo: 2, nameBn: 'কোষ বিভাজন', nameEn: 'Cell Division' },
        { chapterNo: 3, nameBn: 'কোষ রসায়ন', nameEn: 'Cell Chemistry' },
        { chapterNo: 4, nameBn: 'অণুজীব', nameEn: 'Microorganisms' },
        { chapterNo: 5, nameBn: 'শৈবাল ও ছত্রাক', nameEn: 'Algae and Fungi' },
        { chapterNo: 6, nameBn: 'ব্রায়োফাইটা ও টেরিডোফাইটা', nameEn: 'Bryophyta and Pteridophyta' },
        { chapterNo: 7, nameBn: 'নগ্নবীজী ও আবৃতবীজী উদ্ভিদ', nameEn: 'Gymnosperms and Angiosperms' },
        { chapterNo: 8, nameBn: 'টিস্যু ও টিস্যুতন্ত্র', nameEn: 'Tissue and Tissue System' },
        { chapterNo: 9, nameBn: 'উদ্ভিদ শারীরতত্ত্ব', nameEn: 'Plant Physiology' },
        { chapterNo: 10, nameBn: 'উদ্ভিদ প্রজনন', nameEn: 'Plant Reproduction' },
        { chapterNo: 11, nameBn: 'জীবপ্রযুক্তি', nameEn: 'Biotechnology' },
        {
          chapterNo: 12,
          nameBn: 'জীবের পরিবেশ, বিস্তার ও সংরক্ষণ',
          nameEn: 'Environment, Distribution and Conservation of Organisms',
        },
      ],
      2: [
        {
          chapterNo: 1,
          nameBn: 'প্রাণীর বিভিন্নতা ও শ্রেণিবিন্যাস',
          nameEn: 'Animal Diversity and Classification',
        },
        { chapterNo: 2, nameBn: 'প্রাণীর পরিচিতি', nameEn: 'Introduction to Animals' },
        {
          chapterNo: 3,
          nameBn: 'মানব শারীরতত্ত্ব: পরিপাক ও শোষণ',
          nameEn: 'Human Physiology: Digestion and Absorption',
        },
        {
          chapterNo: 4,
          nameBn: 'মানব শারীরতত্ত্ব: রক্ত ও সঞ্চালন',
          nameEn: 'Human Physiology: Blood and Circulation',
        },
        {
          chapterNo: 5,
          nameBn: 'মানব শারীরতত্ত্ব: শ্বসন ও শ্বাসক্রিয়া',
          nameEn: 'Human Physiology: Respiration and Breathing',
        },
        {
          chapterNo: 6,
          nameBn: 'মানব শারীরতত্ত্ব: বর্জ্য ও নিষ্কাশন',
          nameEn: 'Human Physiology: Waste and Excretion',
        },
        {
          chapterNo: 7,
          nameBn: 'মানব শারীরতত্ত্ব: চলন ও অঙ্গচালনা',
          nameEn: 'Human Physiology: Locomotion and Movement',
        },
        {
          chapterNo: 8,
          nameBn: 'মানব শারীরতত্ত্ব: সমন্বয় ও নিয়ন্ত্রণ',
          nameEn: 'Human Physiology: Coordination and Control',
        },
        { chapterNo: 9, nameBn: 'মানব জীবনের ধারাবাহিকতা', nameEn: 'Continuity of Human Life' },
        { chapterNo: 10, nameBn: 'মানবদেহের প্রতিরক্ষা', nameEn: 'Defence of the Human Body' },
        { chapterNo: 11, nameBn: 'জিনতত্ত্ব ও বিবর্তন', nameEn: 'Genetics and Evolution' },
        { chapterNo: 12, nameBn: 'প্রাণীর আচরণ', nameEn: 'Animal Behaviour' },
      ],
    },
    ICT: {
      0: [
        {
          chapterNo: 1,
          nameBn: 'তথ্য ও যোগাযোগ প্রযুক্তি: বিশ্ব ও বাংলাদেশ প্রেক্ষিত',
          nameEn: 'Information and Communication Technology: World and Bangladesh Perspective',
        },
        {
          chapterNo: 2,
          nameBn: 'কমিউনিকেশন সিস্টেমস ও নেটওয়ার্কিং',
          nameEn: 'Communication Systems and Networking',
        },
        {
          chapterNo: 3,
          nameBn: 'সংখ্যা পদ্ধতি ও ডিজিটাল ডিভাইস',
          nameEn: 'Number System and Digital Devices',
        },
        { chapterNo: 4, nameBn: 'ওয়েব ডিজাইন এবং HTML', nameEn: 'Web Design and HTML' },
        { chapterNo: 5, nameBn: 'প্রোগ্রামিং ভাষা', nameEn: 'Programming Language' },
        { chapterNo: 6, nameBn: 'ডেটাবেজ ম্যানেজমেন্ট সিস্টেম', nameEn: 'Database Management System' },
      ],
    },
  };

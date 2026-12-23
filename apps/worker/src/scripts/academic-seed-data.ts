/**
 * P1-S3 reference data (founder-approved, PRD A.3 / D.2), plus the approved chapter list (CHAPTERS, below).
 * Topics are supplied chapter by chapter once the founder approves them (TOPICS below); never invent one here.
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

/**
 * Founder-approved chapter-wise topics. Unlike chapters, topics are UPSERTED by (chapterId, slug), so a re-run
 * refreshes nameBn / nameEn / sortOrder. Slugs are permanent: never rename or delete one here (questions map to them).
 * Keyed by subject code, then paperNo, then chapterNo. Topics are added chapter by chapter as they are approved.
 */
export interface TopicSeed {
  sortOrder: number;
  slug: string;
  nameBn: string;
  nameEn: string;
}

export const TOPICS: Readonly<
  Record<string, Readonly<Record<number, Readonly<Record<number, readonly TopicSeed[]>>>>>
> = {
  PHY: {
    1: {
      1: [
        {
          sortOrder: 1,
          slug: 'fundamentals-scientific-method',
          nameBn: 'মৌলিক ধারণা, বৈজ্ঞানিক পদ্ধতি ও বিজ্ঞানীদের অবদান',
          nameEn: 'Fundamentals, Scientific Method & Scientists',
        },
        {
          sortOrder: 2,
          slug: 'units-dimensions-prefixes',
          nameBn: 'মৌলিক-লব্ধ একক, মাত্রা ও উপসর্গ',
          nameEn: 'Units, Dimensions & Metric Prefixes',
        },
        {
          sortOrder: 3,
          slug: 'measurement-errors-accuracy',
          nameBn: 'পরিমাপের ত্রুটি, যথার্থতা ও সূক্ষ্মতা',
          nameEn: 'Measurement Errors, Accuracy & Precision',
        },
        {
          sortOrder: 4,
          slug: 'percentage-error-propagation',
          nameBn: 'আনুপাতিক ও শতকরা ত্রুটি হিসাব',
          nameEn: 'Relative & Percentage Error Propagation',
        },
        {
          sortOrder: 5,
          slug: 'vernier-screw-gauge',
          nameBn: 'স্লাইড ক্যালিপার্স, ভার্নিয়ার ও স্ক্রু-গজ',
          nameEn: 'Slide Calipers, Vernier & Screw Gauge',
        },
        {
          sortOrder: 6,
          slug: 'spherometer-radius-curvature',
          nameBn: 'স্ফেরোমিটার ও বক্রতার ব্যাসার্ধ',
          nameEn: 'Spherometer & Radius of Curvature',
        },
      ],
      2: [
        {
          sortOrder: 1,
          slug: 'fundamentals-vector-types',
          nameBn: 'মৌলিক ধারণা, রাশি ও ভেক্টরের প্রকারভেদ',
          nameEn: 'Fundamentals, Quantities & Types of Vectors',
        },
        {
          sortOrder: 2,
          slug: 'resultant-parallelogram-law',
          nameBn: 'ভেক্টর যোগ-বিয়োগ ও লব্ধির সামান্তরিক সূত্র',
          nameEn: 'Vector Addition, Subtraction & Parallelogram Law',
        },
        {
          sortOrder: 3,
          slug: 'vector-resolution-components',
          nameBn: 'উপাংশে বিভাজন ও লম্বাংশ উপপাদ্য',
          nameEn: 'Vector Resolution & Component Theorem',
        },
        {
          sortOrder: 4,
          slug: 'river-boat-problems',
          nameBn: 'নদী-নৌকা ও স্রোত সংক্রান্ত সমস্যা',
          nameEn: 'River-Boat & Current Problems',
        },
        {
          sortOrder: 5,
          slug: 'relative-velocity-rain',
          nameBn: 'আপেক্ষিক বেগ ও বৃষ্টি-ছাতা',
          nameEn: 'Relative Velocity & Rain-Umbrella',
        },
        {
          sortOrder: 6,
          slug: '3d-position-unit-vector',
          nameBn: 'ত্রিমাত্রিক অবস্থান, একক ভেক্টর ও দিক কোসাইন',
          nameEn: '3D Position, Unit Vector & Direction Cosines',
        },
        {
          sortOrder: 7,
          slug: 'dot-product-projection',
          nameBn: 'স্কেলার গুণন, কোণ ও লম্ব অভিক্ষেপ',
          nameEn: 'Dot Product, Angle & Orthogonal Projection',
        },
        {
          sortOrder: 8,
          slug: 'cross-product-area',
          nameBn: 'ভেক্টর গুণন, সমান্তরাল শর্ত ও ক্ষেত্রফল',
          nameEn: 'Cross Product, Parallel Condition & Area',
        },
        {
          sortOrder: 9,
          slug: 'vector-calculus-del',
          nameBn: 'ভেক্টর ক্যালকুলাস: গ্রেডিয়েন্ট, ডাইভারজেন্স ও কার্ল',
          nameEn: 'Vector Calculus: Gradient, Divergence & Curl',
        },
      ],
      3: [
        {
          sortOrder: 1,
          slug: 'fundamentals-frames-quantities',
          nameBn: 'প্রসঙ্গ কাঠামো, স্থিতি-গতি ও মৌলিক রাশি',
          nameEn: 'Reference Frames, Motion Types & Quantities',
        },
        {
          sortOrder: 2,
          slug: 'linear-motion-equations',
          nameBn: 'সমত্বরণে রৈখিক গতির সমীকরণ',
          nameEn: 'Equations of Linear Motion',
        },
        {
          sortOrder: 3,
          slug: 'calculus-based-kinematics',
          nameBn: 'ক্যালকুলাস-ভিত্তিক বেগ, ত্বরণ ও সরণ',
          nameEn: 'Calculus-Based Kinematics',
        },
        {
          sortOrder: 4,
          slug: 'motion-graphs-analysis',
          nameBn: 'গতির লেখচিত্র বিশ্লেষণ',
          nameEn: 'Motion Graphs Analysis',
        },
        {
          sortOrder: 5,
          slug: 'falling-vertical-motion',
          nameBn: 'পড়ন্ত বস্তু ও খাড়া নিক্ষিপ্ত গতির সমস্যা',
          nameEn: 'Free Fall & Vertical Projection',
        },
        {
          sortOrder: 6,
          slug: 'relative-motion-chase',
          nameBn: 'একমাত্রিক আপেক্ষিক গতি ও ধাওয়া-পাল্টা ধাওয়া',
          nameEn: '1D Relative Motion & Chase Problems',
        },
        {
          sortOrder: 7,
          slug: 'projectile-motion',
          nameBn: 'প্রাস বা প্রক্ষেপকের গতি',
          nameEn: 'Projectile Motion',
        },
        {
          sortOrder: 8,
          slug: 'circular-angular-kinematics',
          nameBn: 'বৃত্তাকার ও কৌণিক গতিবিদ্যা',
          nameEn: 'Circular & Angular Kinematics',
        },
      ],
      4: [
        {
          sortOrder: 1,
          slug: 'fundamentals-four-forces',
          nameBn: 'জড়তা, বলের ধারণা ও মৌলিক বলসমূহ',
          nameEn: 'Inertia, Force & Fundamental Forces',
        },
        {
          sortOrder: 2,
          slug: 'newtons-laws-pulley-lift',
          nameBn: 'নিউটনের ২য়-৩য় সূত্র, লিফট ও কপিকল',
          nameEn: "Newton's 2nd-3rd Laws, Lift & Pulley",
        },
        {
          sortOrder: 3,
          slug: 'impulse-momentum-rocket',
          nameBn: 'বলের ঘাত, ভরবেগের সংরক্ষণ ও রকেট',
          nameEn: 'Impulse, Momentum Conservation & Rocket',
        },
        {
          sortOrder: 4,
          slug: 'collisions-elastic-inelastic',
          nameBn: 'স্থিতিস্থাপক ও অস্থিতিস্থাপক সংঘর্ষ',
          nameEn: 'Elastic & Inelastic Collisions',
        },
        {
          sortOrder: 5,
          slug: 'friction-inclined-plane',
          nameBn: 'ঘর্ষণ বল ও আনত তলে গতি',
          nameEn: 'Friction & Motion on Inclined Plane',
        },
        {
          sortOrder: 6,
          slug: 'centripetal-force-banking',
          nameBn: 'কেন্দ্রমুখী বল ও রাস্তার ব্যাংকিং',
          nameEn: 'Centripetal Force & Road Banking',
        },
        {
          sortOrder: 7,
          slug: 'moment-of-inertia-gyration',
          nameBn: 'জড়তার ভ্রামক ও চক্রগতির ব্যাসার্ধ',
          nameEn: 'Moment of Inertia & Radius of Gyration',
        },
        {
          sortOrder: 8,
          slug: 'torque-angular-momentum',
          nameBn: 'টর্ক, দ্বন্দ্ব ও কৌণিক ভরবেগ',
          nameEn: 'Torque, Couple & Angular Momentum',
        },
        {
          sortOrder: 9,
          slug: 'rotational-work-energy',
          nameBn: 'ঘূর্ণন গতিশক্তি, কাজ ও ক্ষমতা',
          nameEn: 'Rotational Kinetic Energy, Work & Power',
        },
        {
          sortOrder: 10,
          slug: 'center-of-mass',
          nameBn: 'ভরকেন্দ্র ও এর অবস্থান',
          nameEn: 'Center of Mass',
        },
      ],
      5: [
        {
          sortOrder: 1,
          slug: 'fundamentals-work-types',
          nameBn: 'কাজের ধারণা, একক-মাত্রা ও প্রকারভেদ',
          nameEn: 'Fundamentals, Units & Types of Work',
        },
        {
          sortOrder: 2,
          slug: 'variable-force-spring-work',
          nameBn: 'পরিবর্তনশীল বল ও স্প্রিং দ্বারা কৃতকাজ',
          nameEn: 'Variable Force & Spring Work',
        },
        {
          sortOrder: 3,
          slug: 'kinetic-energy-momentum',
          nameBn: 'গতিশক্তি ও ভরবেগের সম্পর্ক',
          nameEn: 'Kinetic Energy & Momentum Relation',
        },
        {
          sortOrder: 4,
          slug: 'work-energy-theorem',
          nameBn: 'কাজ-শক্তি উপপাদ্য ও বুলেট-তক্তা সমস্যা',
          nameEn: 'Work-Energy Theorem & Bullet-Plank',
        },
        {
          sortOrder: 5,
          slug: 'potential-energy-conservation',
          nameBn: 'বিভব শক্তি ও যান্ত্রিক শক্তির নিত্যতা',
          nameEn: 'Potential Energy & Energy Conservation',
        },
        {
          sortOrder: 6,
          slug: 'conservative-nonconservative-forces',
          nameBn: 'সংরক্ষণশীল ও অসংরক্ষণশীল বল',
          nameEn: 'Conservative & Non-Conservative Forces',
        },
        {
          sortOrder: 7,
          slug: 'power-motor-well-pump',
          nameBn: 'ক্ষমতা, অশ্বক্ষমতা ও কুয়া-পাম্প সমস্যা',
          nameEn: 'Power, Horsepower & Well-Pump Problems',
        },
        {
          sortOrder: 8,
          slug: 'efficiency-energy-loss',
          nameBn: 'কর্মদক্ষতা ও শক্তির অপচয়',
          nameEn: 'Efficiency & Energy Loss',
        },
      ],
      6: [
        {
          sortOrder: 1,
          slug: 'fundamentals-gravitation-newton',
          nameBn: 'নিউটনের মহাকর্ষ সূত্র ও মৌলিক ধারণা',
          nameEn: "Fundamentals & Newton's Law of Gravitation",
        },
        {
          sortOrder: 2,
          slug: 'keplers-planetary-laws',
          nameBn: 'কেপলারের গ্রহীয় গতির সূত্র',
          nameEn: "Kepler's Laws of Planetary Motion",
        },
        {
          sortOrder: 3,
          slug: 'variation-of-g-altitude-depth',
          nameBn: 'উচ্চতা ও গভীরতার সাথে অভিকর্ষজ ত্বরণ g-এর পরিবর্তন',
          nameEn: 'Variation of g with Altitude & Depth',
        },
        {
          sortOrder: 4,
          slug: 'variation-of-g-latitude-rotation',
          nameBn: 'অক্ষাংশ ও আহ্নিক গতির প্রভাবে g-এর পরিবর্তন',
          nameEn: 'Variation of g with Latitude & Rotation',
        },
        {
          sortOrder: 5,
          slug: 'gravitational-field-potential',
          nameBn: 'মহাকর্ষীয় ক্ষেত্র, প্রাবল্য ও বিভব',
          nameEn: 'Gravitational Field, Intensity & Potential',
        },
        {
          sortOrder: 6,
          slug: 'escape-velocity',
          nameBn: 'মুক্তিবেগ ও মহাকর্ষীয় বিভব শক্তি',
          nameEn: 'Escape Velocity & Gravitational Potential Energy',
        },
        {
          sortOrder: 7,
          slug: 'artificial-satellites-orbit',
          nameBn: 'কৃত্রিম উপগ্রহ, কক্ষীয় বেগ ও ভূ-স্থির উপগ্রহ',
          nameEn: 'Artificial Satellites, Orbital Velocity & Geostationary',
        },
        {
          sortOrder: 8,
          slug: 'weightlessness-apparent-weight',
          nameBn: 'ওজনহীনতা ও মহাকাশযানে আপাত ওজন',
          nameEn: 'Weightlessness & Apparent Weight in Space',
        },
      ],
      7: [
        {
          sortOrder: 1,
          slug: 'fundamentals-intermolecular-forces',
          nameBn: 'আন্তঃআণবিক বল, পদার্থের অবস্থা ও মৌলিক ধারণা',
          nameEn: 'Intermolecular Forces, States & Fundamentals',
        },
        {
          sortOrder: 2,
          slug: 'stress-strain-hookes-law',
          nameBn: 'পীড়ন, বিকৃতি ও হুকের সূত্র',
          nameEn: "Stress, Strain & Hooke's Law",
        },
        {
          sortOrder: 3,
          slug: 'elastic-moduli-young-bulk-rigidity',
          nameBn: 'ইয়ং, আয়তন ও দৃঢ়তার গুণাঙ্ক',
          nameEn: "Young's, Bulk & Rigidity Modulus",
        },
        {
          sortOrder: 4,
          slug: 'poissons-ratio-elastic-energy',
          nameBn: 'পয়সনের অনুপাত ও স্থিতিস্থাপক বিভব শক্তি',
          nameEn: "Poisson's Ratio & Elastic Potential Energy",
        },
        {
          sortOrder: 5,
          slug: 'surface-tension-surface-energy',
          nameBn: 'পৃষ্ঠটান, পৃষ্ঠশক্তি ও প্রভাবকসমূহ',
          nameEn: 'Surface Tension, Surface Energy & Factors',
        },
        {
          sortOrder: 6,
          slug: 'contact-angle-capillarity',
          nameBn: 'স্পর্শ কোণ ও কৌশিকতা',
          nameEn: 'Angle of Contact & Capillarity',
        },
        {
          sortOrder: 7,
          slug: 'fluid-flow-viscosity-newton',
          nameBn: 'প্রবাহীর প্রবাহ ও নিউটনের সান্দ্রতা সূত্র',
          nameEn: "Fluid Flow & Newton's Law of Viscosity",
        },
        {
          sortOrder: 8,
          slug: 'stokes-law-terminal-velocity',
          nameBn: 'স্টোকসের সূত্র ও প্রান্তিক বেগ',
          nameEn: "Stokes' Law & Terminal Velocity",
        },
      ],
      8: [
        {
          sortOrder: 1,
          slug: 'fundamentals-periodic-shm',
          nameBn: 'পর্যায়বৃত্ততা, স্পন্দন ও সরল ছন্দিত গতির শর্ত',
          nameEn: 'Fundamentals of Periodic Motion & SHM',
        },
        {
          sortOrder: 2,
          slug: 'shm-differential-displacement',
          nameBn: 'SHM-এর ব্যবকলনীয় ও সরণ সমীকরণ',
          nameEn: 'SHM Differential & Displacement Equations',
        },
        {
          sortOrder: 3,
          slug: 'shm-velocity-acceleration',
          nameBn: 'সরল ছন্দিত স্পন্দনে বেগ ও ত্বরণ',
          nameEn: 'Velocity & Acceleration in SHM',
        },
        {
          sortOrder: 4,
          slug: 'shm-energy-conservation',
          nameBn: 'সরল ছন্দিত গতির গতিশক্তি, বিভবশক্তি ও মোট শক্তি',
          nameEn: 'Energy in SHM & Conservation',
        },
        {
          sortOrder: 5,
          slug: 'spring-mass-oscillations',
          nameBn: 'স্প্রিং-ভর ব্যবস্থা ও স্প্রিংয়ের সমবায়',
          nameEn: 'Spring-Mass Oscillations & Combinations',
        },
        {
          sortOrder: 6,
          slug: 'simple-pendulum-laws',
          nameBn: 'সরল দোলক, সূত্রাবলি ও কার্যকর দৈর্ঘ্য',
          nameEn: 'Simple Pendulum, Laws & Effective Length',
        },
        {
          sortOrder: 7,
          slug: 'seconds-pendulum-clock-error',
          nameBn: 'সেকেন্ড দোলক ও দোলক ঘড়ির সময় হারানো/লাভ',
          nameEn: 'Seconds Pendulum & Pendulum Clock Error',
        },
        {
          sortOrder: 8,
          slug: 'pendulum-hill-height-lift',
          nameBn: 'সরল দোলকের সাহায্যে পাহাড়ের উচ্চতা ও লিফট',
          nameEn: 'Hill Height, Mine Depth & Lift Pendulum',
        },
      ],
      9: [
        {
          sortOrder: 1,
          slug: 'fundamentals-wave-types',
          nameBn: 'তরঙ্গের মৌলিক ধারণা, প্রকারভেদ ও রাশিমালা',
          nameEn: 'Wave Fundamentals, Types & Basic Quantities',
        },
        {
          sortOrder: 2,
          slug: 'progressive-wave-equation',
          nameBn: 'অগ্রগামী তরঙ্গের সমীকরণ ও বৈশিষ্ট্য',
          nameEn: 'Progressive Wave Equation & Properties',
        },
        {
          sortOrder: 3,
          slug: 'superposition-interference-waves',
          nameBn: 'তরঙ্গের উপরিপাতন ও ব্যতিচার',
          nameEn: 'Superposition & Wave Interference',
        },
        {
          sortOrder: 4,
          slug: 'stationary-waves-nodes',
          nameBn: 'স্থির তরঙ্গ, সুস্পন্দ ও নিস্পন্দ বিন্দু',
          nameEn: 'Stationary Waves, Nodes & Antinodes',
        },
        {
          sortOrder: 5,
          slug: 'free-forced-resonance',
          nameBn: 'মুক্ত কম্পন, পরবশ কম্পন ও অনুনাদ',
          nameEn: 'Free Vibration, Forced Vibration & Resonance',
        },
        {
          sortOrder: 6,
          slug: 'beats-tuning-fork',
          nameBn: 'বিট বা স্বরকম্প ও সুরশলাকার অজানা কম্পাঙ্ক',
          nameEn: 'Beats & Unknown Tuning Fork Frequency',
        },
        {
          sortOrder: 7,
          slug: 'stretched-string-organ-pipe',
          nameBn: 'টানা তারের আড় কম্পন ও অর্গান নল',
          nameEn: 'Stretched String & Organ Pipes',
        },
        {
          sortOrder: 8,
          slug: 'musical-sound-harmonics',
          nameBn: 'সুরযুক্ত শব্দ, স্বরগ্রাম, তীক্ষ্ণতা ও গুণ',
          nameEn: 'Musical Sound, Scale, Pitch & Timbre',
        },
        {
          sortOrder: 9,
          slug: 'sound-intensity-decibel',
          nameBn: 'শব্দের তীব্রতা, তীব্রতা লেভেল ও ডেসিবেল',
          nameEn: 'Sound Intensity, Intensity Level & Decibel',
        },
      ],
      10: [
        {
          sortOrder: 1,
          slug: 'fundamentals-gas-laws',
          nameBn: 'আদর্শ গ্যাস, বয়েল-চার্লস-চাপীয় সূত্র ও লেখচিত্র',
          nameEn: 'Ideal Gas, Boyle-Charles-Pressure Laws & Graphs',
        },
        {
          sortOrder: 2,
          slug: 'ideal-gas-equation-density',
          nameBn: 'আদর্শ গ্যাস সমীকরণ, সার্বজনীন ধ্রুবক ও ঘনত্ব',
          nameEn: 'Ideal Gas Equation, Universal Constant & Density',
        },
        {
          sortOrder: 3,
          slug: 'kinetic-theory-pressure-rms',
          nameBn: 'গ্যাসের গতিতত্ত্ব, চাপ ও মূল গড় বর্গবেগ',
          nameEn: 'Kinetic Theory, Gas Pressure & RMS Velocity',
        },
        {
          sortOrder: 4,
          slug: 'kinetic-energy-degrees-freedom',
          nameBn: 'গ্যাসের গতিশক্তি, স্বাধীনতার মাত্রা ও শক্তির সমবিভাজন',
          nameEn: 'Kinetic Energy, Degrees of Freedom & Equipartition',
        },
        { sortOrder: 5, slug: 'mean-free-path', nameBn: 'গড় মুক্ত পথ', nameEn: 'Mean Free Path' },
        {
          sortOrder: 6,
          slug: 'saturated-unsaturated-vapor',
          nameBn: 'সম্পৃক্ত ও অসম্পৃক্ত বাষ্পচাপ ও স্ফুটনাঙ্ক',
          nameEn: 'Saturated & Unsaturated Vapor Pressure',
        },
        {
          sortOrder: 7,
          slug: 'dew-point-relative-humidity',
          nameBn: 'শিশিরাঙ্ক ও আপেক্ষিক আর্দ্রতা',
          nameEn: 'Dew Point & Relative Humidity',
        },
        {
          sortOrder: 8,
          slug: 'hygrometer-glaisher-factor',
          nameBn: 'সিক্ত ও শুষ্ক বাল্ব আর্দ্রতামাপক ও গ্লেইসারের উৎপাদক',
          nameEn: 'Wet-Dry Bulb Hygrometer & Glaisher Factor',
        },
      ],
    },
    2: {
      1: [
        {
          sortOrder: 1,
          slug: 'fundamentals-zeroth-law-thermometry',
          nameBn: 'মৌলিক ধারণা, শূন্যতম সূত্র ও তাপমাত্রা স্কেল',
          nameEn: 'Fundamentals, Zeroth Law & Thermometry',
        },
        {
          sortOrder: 2,
          slug: 'first-law-internal-energy',
          nameBn: 'তাপগতিবিদ্যার প্রথম সূত্র ও অন্তঃস্থ শক্তি',
          nameEn: 'First Law of Thermodynamics & Internal Energy',
        },
        {
          sortOrder: 3,
          slug: 'molar-specific-heat-mayer',
          nameBn: 'মোলার আপেক্ষিক তাপ ও মেয়ারের সম্পর্ক',
          nameEn: "Molar Specific Heats & Mayer's Relation",
        },
        {
          sortOrder: 4,
          slug: 'thermodynamic-processes-work',
          nameBn: 'তাপগতীয় প্রক্রিয়া, সমোষ্ণ ও রুদ্ধতাপীয় পরিবর্তন',
          nameEn: 'Thermodynamic Processes: Isothermal & Adiabatic',
        },
        {
          sortOrder: 5,
          slug: 'second-law-heat-engine',
          nameBn: 'তাপগতিবিদ্যার দ্বিতীয় সূত্র ও তাপ ইঞ্জিন',
          nameEn: 'Second Law of Thermodynamics & Heat Engines',
        },
        {
          sortOrder: 6,
          slug: 'carnot-cycle-efficiency',
          nameBn: 'কার্নো চক্র ও কর্মদক্ষতা সংক্রান্ত সমস্যা',
          nameEn: 'Carnot Cycle & Efficiency Calculations',
        },
        {
          sortOrder: 7,
          slug: 'refrigerator-cop',
          nameBn: 'রেফ্রিজারেটর ও কার্যসম্পাদন সহগ',
          nameEn: 'Refrigerator & Coefficient of Performance',
        },
        {
          sortOrder: 8,
          slug: 'entropy-heat-death',
          nameBn: 'এনট্রপি, পরিবর্তন ও জগতের তাপীয় মৃত্যু',
          nameEn: 'Entropy, Change in Entropy & Heat Death',
        },
      ],
      2: [
        {
          sortOrder: 1,
          slug: 'fundamentals-charge-quantization',
          nameBn: 'মৌলিক ধারণা, চার্জের কোয়ান্টায়ন ও তড়িৎ আবেশ',
          nameEn: 'Fundamentals, Charge Quantization & Induction',
        },
        {
          sortOrder: 2,
          slug: 'coulombs-law-electrostatic-force',
          nameBn: 'কুলম্বের সূত্র ও স্থির তড়িৎ বল',
          nameEn: "Coulomb's Law & Electrostatic Force",
        },
        {
          sortOrder: 3,
          slug: 'electric-field-intensity',
          nameBn: 'তড়িৎ ক্ষেত্র, বলরেখা ও প্রাবল্য',
          nameEn: 'Electric Field, Field Lines & Intensity',
        },
        {
          sortOrder: 4,
          slug: 'electric-potential-work',
          nameBn: 'তড়িৎ বিভব, বিভব পার্থক্য ও তড়িৎ কাজ',
          nameEn: 'Electric Potential, Potential Difference & Work',
        },
        {
          sortOrder: 5,
          slug: 'electric-dipole',
          nameBn: 'তড়িৎ দ্বিমেরু, প্রাবল্য, বিভব ও টর্ক',
          nameEn: 'Electric Dipole: Field, Potential & Torque',
        },
        {
          sortOrder: 6,
          slug: 'gauss-law-electric-flux',
          nameBn: 'তড়িৎ ফ্লাক্স ও গাউসের সূত্রের প্রয়োগ',
          nameEn: "Electric Flux & Applications of Gauss's Law",
        },
        {
          sortOrder: 7,
          slug: 'capacitance-parallel-plate',
          nameBn: 'ধারকত্ব, গোলকীয় ও সমান্তরাল পাত ধারক',
          nameEn: 'Capacitance, Spherical & Parallel-Plate Capacitors',
        },
        {
          sortOrder: 8,
          slug: 'capacitor-combinations',
          nameBn: 'ধারকের শ্রেণি, সমান্তরাল ও মিশ্র সমবায়',
          nameEn: 'Series, Parallel & Mixed Capacitor Combinations',
        },
        {
          sortOrder: 9,
          slug: 'capacitor-energy-density',
          nameBn: 'ধারকে সঞ্চিত শক্তি ও শক্তি ঘনত্ব',
          nameEn: 'Energy Stored in a Capacitor & Energy Density',
        },
      ],
      3: [
        {
          sortOrder: 1,
          slug: 'fundamentals-current-drift-velocity',
          nameBn: 'মৌলিক ধারণা, তড়িৎ প্রবাহ ও তাড়ন বেগ',
          nameEn: 'Fundamentals, Electric Current & Drift Velocity',
        },
        {
          sortOrder: 2,
          slug: 'ohms-law-resistance-resistivity',
          nameBn: 'ওহমের সূত্র, রোধ, আপেক্ষিক রোধ ও তাপমাত্রা সহগ',
          nameEn: "Ohm's Law, Resistance, Resistivity & Temperature Coefficient",
        },
        {
          sortOrder: 3,
          slug: 'resistor-combinations-circuits',
          nameBn: 'রোধের শ্রেণি, সমান্তরাল ও মিশ্র বর্তনী',
          nameEn: 'Series, Parallel & Mixed Resistor Circuits',
        },
        {
          sortOrder: 4,
          slug: 'emf-internal-resistance-cells',
          nameBn: 'তড়িচ্চালক শক্তি, অভ্যন্তরীণ রোধ ও কোষের সমবায়',
          nameEn: 'EMF, Internal Resistance & Combination of Cells',
        },
        {
          sortOrder: 5,
          slug: 'joules-heating-electric-power',
          nameBn: 'জুলের তাপীয় ক্রিয়া, বৈদ্যুতিক ক্ষমতা ও বিল',
          nameEn: "Joule's Heating Law, Electric Power & Energy Bill",
        },
        {
          sortOrder: 6,
          slug: 'kirchhoffs-laws-mesh-analysis',
          nameBn: 'কার্শফের সূত্র ও জটিল বর্তনী বিশ্লেষণ',
          nameEn: "Kirchhoff's Laws & Complex Circuit Analysis",
        },
        {
          sortOrder: 7,
          slug: 'shunt-ammeter-voltmeter',
          nameBn: 'শান্ট, গ্যালভানোমিটার, অ্যামিটার ও ভোল্টমিটার',
          nameEn: 'Shunt, Galvanometer, Ammeter & Voltmeter',
        },
        {
          sortOrder: 8,
          slug: 'wheatstone-meter-bridge-pobox',
          nameBn: 'হুইটস্টোন ব্রিজ, মিটার ব্রিজ ও পোস্ট অফিস বক্স',
          nameEn: 'Wheatstone Bridge, Meter Bridge & Post Office Box',
        },
        {
          sortOrder: 9,
          slug: 'potentiometer-emf-comparison',
          nameBn: 'পটেনশিওমিটার ও কোষের EMF তুলনা',
          nameEn: 'Potentiometer & Comparison of Cell EMF',
        },
      ],
      4: [
        {
          sortOrder: 1,
          slug: 'fundamentals-magnetic-field-flux',
          nameBn: 'মৌলিক ধারণা, চৌম্বক ক্ষেত্র, ফ্লাক্স ও বলরেখা',
          nameEn: 'Fundamentals, Magnetic Field, Flux & Field Lines',
        },
        {
          sortOrder: 2,
          slug: 'lorentz-force-charged-particle',
          nameBn: 'লরেঞ্জ বল ও চৌম্বক ক্ষেত্রে চার্জের গতি',
          nameEn: 'Lorentz Force & Motion of Charged Particles',
        },
        {
          sortOrder: 3,
          slug: 'hall-effect',
          nameBn: 'হল ক্রিয়া ও হল ভোল্টেজ',
          nameEn: 'Hall Effect & Hall Voltage',
        },
        {
          sortOrder: 4,
          slug: 'force-torque-current-conductor',
          nameBn: 'তড়িৎবাহী পরিবাহীতে বল, টর্ক ও সমান্তরাল তার',
          nameEn: 'Force & Torque on Current-Carrying Conductors',
        },
        {
          sortOrder: 5,
          slug: 'biot-savart-circular-coil',
          nameBn: 'বায়ো-স্যাভার্ট সূত্র ও বৃত্তাকার কুণ্ডলী',
          nameEn: 'Biot-Savart Law & Circular Coils',
        },
        {
          sortOrder: 6,
          slug: 'amperes-law-solenoid-toroid',
          nameBn: 'অ্যাম্পিয়ারের সূত্র, সলিনয়েড ও টরয়েড',
          nameEn: "Ampere's Circuital Law, Solenoid & Toroid",
        },
        {
          sortOrder: 7,
          slug: 'earths-magnetism-elements',
          nameBn: 'ভূ-চৌম্বকত্ব ও ভূ-চৌম্বক উপাদানসমূহ',
          nameEn: "Earth's Magnetism & Magnetic Elements",
        },
        {
          sortOrder: 8,
          slug: 'magnetic-materials-hysteresis',
          nameBn: 'চৌম্বক পদার্থের শ্রেণিবিভাগ, কুরি বিন্দু ও হিস্টেরেসিস',
          nameEn: 'Magnetic Materials, Curie Point & Hysteresis',
        },
      ],
      5: [
        {
          sortOrder: 1,
          slug: 'fundamentals-magnetic-flux-induction',
          nameBn: 'মৌলিক ধারণা, চৌম্বক ফ্লাক্স ও আবেশ',
          nameEn: 'Fundamentals, Magnetic Flux & Induction',
        },
        {
          sortOrder: 2,
          slug: 'faradays-lenzs-law',
          nameBn: 'ফ্যারাডের সূত্র ও লেঞ্জের নীতি',
          nameEn: "Faraday's Laws & Lenz's Law",
        },
        {
          sortOrder: 3,
          slug: 'self-inductance-energy',
          nameBn: 'স্বকীয় আবেশ, আবেশ গুণাঙ্ক ও সঞ্চিত শক্তি',
          nameEn: 'Self-Inductance & Stored Magnetic Energy',
        },
        {
          sortOrder: 4,
          slug: 'mutual-inductance',
          nameBn: 'পারস্পরিক আবেশ ও আবেশ গুণাঙ্ক',
          nameEn: 'Mutual Inductance',
        },
        {
          sortOrder: 5,
          slug: 'ac-generator-dynamo',
          nameBn: 'দিকপরিবর্তী প্রবাহের উৎপাদন ও এসি জেনারেটর',
          nameEn: 'AC Generation & AC Generator / Dynamo',
        },
        {
          sortOrder: 6,
          slug: 'ac-peak-rms-average-values',
          nameBn: 'পরিবর্তী প্রবাহের শীর্ষ, গড় ও RMS মান',
          nameEn: 'AC Peak, Average & RMS Values',
        },
        {
          sortOrder: 7,
          slug: 'transformer-power-transmission',
          nameBn: 'ট্রান্সফরমার, রূপান্তর অনুপাত ও দক্ষতা',
          nameEn: 'Transformer, Turns Ratio & Efficiency',
        },
      ],
      6: [
        {
          sortOrder: 1,
          slug: 'fundamentals-reflection-refraction',
          nameBn: 'মৌলিক ধারণা, আলোর প্রতিফলন ও প্রতিসরণ',
          nameEn: 'Fundamentals, Reflection & Refraction',
        },
        {
          sortOrder: 2,
          slug: 'spherical-mirrors-imaging',
          nameBn: 'গোলীয় দর্পণ ও প্রতিবিম্ব গঠন',
          nameEn: 'Spherical Mirrors & Image Formation',
        },
        {
          sortOrder: 3,
          slug: 'prism-minimum-deviation',
          nameBn: 'প্রিজম, ন্যূনতম বিচ্যুতি ও বিচ্ছুরণ',
          nameEn: 'Prism, Minimum Deviation & Dispersion',
        },
        {
          sortOrder: 4,
          slug: 'spherical-surface-lens-makers',
          nameBn: 'গোলীয় তলে প্রতিসরণ ও লেন্স প্রস্তুতকারকের সূত্র',
          nameEn: "Spherical Surface Refraction & Lens Maker's Formula",
        },
        {
          sortOrder: 5,
          slug: 'thin-lens-magnification',
          nameBn: 'পাতলা লেন্সের সমীকরণ ও বিবর্ধন',
          nameEn: 'Thin Lens Equation & Magnification',
        },
        {
          sortOrder: 6,
          slug: 'lens-power-combinations',
          nameBn: 'লেন্সের ক্ষমতা ও তুল্য লেন্স',
          nameEn: 'Lens Power & Equivalent Lens Combinations',
        },
        {
          sortOrder: 7,
          slug: 'microscope-simple-compound',
          nameBn: 'সরল ও জটিল অণুবীক্ষণ যন্ত্র',
          nameEn: 'Simple & Compound Microscopes',
        },
        {
          sortOrder: 8,
          slug: 'telescope-astronomical-terrestrial',
          nameBn: 'নভোদূরবীক্ষণ ও প্রতিফলক দূরবীক্ষণ যন্ত্র',
          nameEn: 'Astronomical & Reflecting Telescopes',
        },
      ],
      7: [
        {
          sortOrder: 1,
          slug: 'fundamentals-em-waves-poynting',
          nameBn: 'মৌলিক ধারণা, তাড়িতচৌম্বক তরঙ্গ ও পয়েন্টিং ভেক্টর',
          nameEn: 'Fundamentals, EM Waves & Poynting Vector',
        },
        {
          sortOrder: 2,
          slug: 'wavefront-huygens-principle',
          nameBn: 'তরঙ্গমুখ ও হাইগেন্সের নীতি',
          nameEn: "Wavefront & Huygens' Principle",
        },
        {
          sortOrder: 3,
          slug: 'wave-interference-conditions',
          nameBn: 'সুসঙ্গত উৎস ও ব্যতিচারের শর্ত',
          nameEn: 'Wave Superposition & Interference Conditions',
        },
        {
          sortOrder: 4,
          slug: 'youngs-double-slit-fringes',
          nameBn: 'ইয়ং-এর দ্বি-চির পরীক্ষা ও ডোরার প্রস্থ',
          nameEn: "Young's Double-Slit Experiment & Fringe Width",
        },
        {
          sortOrder: 5,
          slug: 'single-slit-diffraction',
          nameBn: 'একক চিরের দরুন ফ্রনহফার অপবর্তন',
          nameEn: 'Single-Slit Fraunhofer Diffraction',
        },
        {
          sortOrder: 6,
          slug: 'diffraction-grating-orders',
          nameBn: 'অপবর্তন গ্রেটিং ও ক্রম সংখ্যা',
          nameEn: 'Diffraction Grating & Spectral Orders',
        },
        {
          sortOrder: 7,
          slug: 'polarization-brewster-malus',
          nameBn: 'আলোর সমবর্তন, ব্রুস্টার ও ম্যালাসের সূত্র',
          nameEn: "Polarization, Brewster's & Malus's Laws",
        },
      ],
      8: [
        {
          sortOrder: 1,
          slug: 'fundamentals-frames-relativity',
          nameBn: 'প্রসঙ্গ কাঠামো, মাইকেলসন-মর্লি পরীক্ষা ও আপেক্ষিকতার স্বীকার্য',
          nameEn: 'Reference Frames, Michelson-Morley & Relativity Postulates',
        },
        {
          sortOrder: 2,
          slug: 'time-dilation-length-contraction',
          nameBn: 'কাল দীর্ঘায়ন ও দৈর্ঘ্য সংকোচন',
          nameEn: 'Time Dilation & Length Contraction',
        },
        {
          sortOrder: 3,
          slug: 'relativistic-mass-energy',
          nameBn: 'আপেক্ষিক ভর ও ভর-শক্তি সমীকরণ',
          nameEn: 'Relativistic Mass & Mass-Energy Equivalence',
        },
        {
          sortOrder: 4,
          slug: 'blackbody-planck-quantum',
          nameBn: 'কৃষ্ণবস্তুর বিকিরণ ও প্লাঙ্কের কোয়ান্টাম তত্ত্ব',
          nameEn: "Blackbody Radiation & Planck's Quantum Theory",
        },
        {
          sortOrder: 5,
          slug: 'photoelectric-effect-einstein',
          nameBn: 'আলোক তড়িৎ ক্রিয়া ও আইনস্টাইনের সমীকরণ',
          nameEn: "Photoelectric Effect & Einstein's Equation",
        },
        {
          sortOrder: 6,
          slug: 'compton-effect-scattering',
          nameBn: 'কম্পটন ক্রিয়া ও তরঙ্গদৈর্ঘ্য পরিবর্তন',
          nameEn: 'Compton Effect & Wavelength Shift',
        },
        {
          sortOrder: 7,
          slug: 'x-rays-production-properties',
          nameBn: 'এক্স-রে উৎপাদন, ধর্ম ও ন্যূনতম তরঙ্গদৈর্ঘ্য',
          nameEn: 'X-Ray Production, Properties & Cutoff Wavelength',
        },
        {
          sortOrder: 8,
          slug: 'de-broglie-wave-uncertainty',
          nameBn: 'ডি ব্রগলি বস্তু তরঙ্গ ও হাইজেনবার্গের অনিশ্চয়তা নীতি',
          nameEn: 'De Broglie Matter Waves & Uncertainty Principle',
        },
      ],
      9: [
        {
          sortOrder: 1,
          slug: 'fundamentals-rutherford-atomic-model',
          nameBn: 'মৌলিক ধারণা, রাদারফোর্ডের পরমাণু মডেল ও নিউক্লিয়াসের গঠন',
          nameEn: 'Fundamentals, Rutherford Model & Nuclear Structure',
        },
        {
          sortOrder: 2,
          slug: 'bohr-model-radius-energy',
          nameBn: 'বোরের পরমাণু মডেল, কক্ষপথের ব্যাসার্ধ ও শক্তি',
          nameEn: 'Bohr Model, Orbital Radius & Energy Levels',
        },
        {
          sortOrder: 3,
          slug: 'hydrogen-spectrum-rydberg',
          nameBn: 'হাইড্রোজেন পারমাণবিক বর্ণালী ও রিডবার্গ সূত্র',
          nameEn: 'Hydrogen Spectrum & Rydberg Formula',
        },
        {
          sortOrder: 4,
          slug: 'radioactivity-alpha-beta-gamma',
          nameBn: 'তেজস্ক্রিয়তা ও আলফা, বিটা, গামা রশ্মি',
          nameEn: 'Radioactivity & Alpha, Beta, Gamma Rays',
        },
        {
          sortOrder: 5,
          slug: 'radioactive-decay-half-life',
          nameBn: 'তেজস্ক্রিয় ক্ষয় সূত্র, অর্ধায়ু ও গড় আয়ু',
          nameEn: 'Radioactive Decay Law, Half-Life & Mean Life',
        },
        {
          sortOrder: 6,
          slug: 'mass-defect-binding-energy',
          nameBn: 'ভর ত্রুটি, বন্ধন শক্তি ও নিউক্লীয় বল',
          nameEn: 'Mass Defect, Binding Energy & Nuclear Force',
        },
        {
          sortOrder: 7,
          slug: 'nuclear-fission-fusion-reactors',
          nameBn: 'নিউক্লীয় ফিশন, ফিউশন ও শৃঙ্খল বিক্রিয়া',
          nameEn: 'Nuclear Fission, Fusion & Chain Reaction',
        },
      ],
      10: [
        {
          sortOrder: 1,
          slug: 'fundamentals-energy-bands-materials',
          nameBn: 'মৌলিক ধারণা ও পদার্থের শক্তি ব্যান্ড তত্ত্ব',
          nameEn: 'Fundamentals & Energy Band Theory',
        },
        {
          sortOrder: 2,
          slug: 'intrinsic-extrinsic-doping',
          nameBn: 'বিশুদ্ধ ও অবিশুদ্ধ অর্ধপরিবাহী (ডোপিং)',
          nameEn: 'Intrinsic & Extrinsic Semiconductors (Doping)',
        },
        {
          sortOrder: 3,
          slug: 'pn-junction-diode-biasing',
          nameBn: 'p-n জাংশন ডায়োড, বিভব প্রাচীর ও বায়াসিং',
          nameEn: 'p-n Junction Diode, Potential Barrier & Biasing',
        },
        {
          sortOrder: 4,
          slug: 'diode-rectifier-circuits',
          nameBn: 'একমুখীকরণ বা রেকটিফায়ার (অর্ধ-তরঙ্গ ও পূর্ণ-তরঙ্গ)',
          nameEn: 'Half-Wave & Full-Wave Rectifiers',
        },
        {
          sortOrder: 5,
          slug: 'bjt-transistor-currents-alpha-beta',
          nameBn: 'ট্রানজিস্টর, প্রবাহ বিবর্ধন গুণক ও প্রবাহ লাভ',
          nameEn: 'BJT Transistor, Current Amplification & Gain',
        },
        {
          sortOrder: 6,
          slug: 'transistor-amplifier-switch',
          nameBn: 'অ্যামপ্লিফায়ার ও সুইচ হিসেবে ট্রানজিস্টর',
          nameEn: 'Transistor as Amplifier & Electronic Switch',
        },
        {
          sortOrder: 7,
          slug: 'number-systems-binary-conversion',
          nameBn: 'সংখ্যা পদ্ধতি ও বাইনারি রূপান্তর',
          nameEn: 'Number Systems & Binary Conversions',
        },
        {
          sortOrder: 8,
          slug: 'logic-gates-boolean-truth-tables',
          nameBn: 'লজিক গেট, সত্যক সারণি ও বুলিয়ান বীজগণিত',
          nameEn: 'Logic Gates, Truth Tables & Boolean Algebra',
        },
      ],
      11: [
        {
          sortOrder: 1,
          slug: 'fundamentals-celestial-units-telescopes',
          nameBn: 'মৌলিক ধারণা, জ্যোতির্বৈজ্ঞানিক একক ও দূরবীক্ষণ যন্ত্র',
          nameEn: 'Fundamentals, Astronomical Units & Telescopes',
        },
        {
          sortOrder: 2,
          slug: 'universe-origin-big-bang-hubble',
          nameBn: 'মহাবিশ্বের উৎপত্তি, বিগ ব্যাং ও হাবলের সূত্র',
          nameEn: "Big Bang Theory, Redshift & Hubble's Law",
        },
        {
          sortOrder: 3,
          slug: 'galaxies-milky-way-classification',
          nameBn: 'গ্যালাক্সি, ছায়াপথ ও মহাজাগতিক কাঠামো',
          nameEn: 'Galaxies, Milky Way & Cosmic Structures',
        },
        {
          sortOrder: 4,
          slug: 'stellar-evolution-life-cycle',
          nameBn: 'নক্ষত্রের জন্ম, বিবর্তন ও জীবনচক্র',
          nameEn: 'Star Formation & Stellar Life Cycle',
        },
        {
          sortOrder: 5,
          slug: 'chandrasekhar-limit-black-holes',
          nameBn: 'চন্দ্রশেখর সীমা, কৃষ্ণবিবর ও সোয়ার্জশিল্ড ব্যাসার্ধ',
          nameEn: 'Chandrasekhar Limit, Black Holes & Schwarzschild Radius',
        },
        {
          sortOrder: 6,
          slug: 'cosmology-fate-of-universe',
          nameBn: 'বিশ্বতত্ত্ব ও মহাবিশ্বের সম্ভাব্য পরিণতি',
          nameEn: 'Cosmology & Ultimate Fate of the Universe',
        },
      ],
    },
  },
  CHEM: {
    1: {
      1: [
        {
          sortOrder: 1,
          slug: 'fundamentals-lab-safety-ppe',
          nameBn: 'মৌলিক ধারণা, ল্যাব নিরাপত্তা ও সুরক্ষা পোশাক',
          nameEn: 'Fundamentals, Lab Safety & PPE',
        },
        {
          sortOrder: 2,
          slug: 'glassware-cleaning-heating',
          nameBn: 'কাচসামগ্রী ব্যবহার, পরিষ্কারকরণ ও তাপদান কৌশল',
          nameEn: 'Glassware, Cleaning & Heating Techniques',
        },
        {
          sortOrder: 3,
          slug: 'chemical-balance-rider-constant',
          nameBn: 'রাসায়নিক নিক্তি (পল-বুঙ্গি, সার্টোরিয়াস ও ডিজিটাল) ও রাইডার ধ্রুবক',
          nameEn: 'Chemical Balances & Rider Constant',
        },
        {
          sortOrder: 4,
          slug: 'semi-micro-micro-analysis',
          nameBn: 'সেমি-মাইক্রো ও মাইক্রো বিশ্লেষণ পদ্ধতি',
          nameEn: 'Semi-Micro & Micro Analysis Methods',
        },
        {
          sortOrder: 5,
          slug: 'hazard-symbols-chemical-storage',
          nameBn: 'রাসায়নিক দ্রব্যের ঝুঁকি প্রতীক, সংরক্ষণ ও বর্জ্য ব্যবস্থাপনা',
          nameEn: 'Hazard Symbols, Storage & Waste Disposal',
        },
        {
          sortOrder: 6,
          slug: 'lab-accidents-first-aid',
          nameBn: 'ল্যাবরেটরি দুর্ঘটনা, অগ্নিনির্বাপণ ও প্রাথমিক চিকিৎসা',
          nameEn: 'Lab Accidents, Fire Safety & First Aid',
        },
      ],
      2: [
        {
          sortOrder: 1,
          slug: 'fundamentals-atomic-particles-isotopes',
          nameBn: 'মৌলিক ধারণা, পরমাণুর মূল কণিকা ও আইসোটোপ',
          nameEn: 'Fundamentals, Subatomic Particles & Isotopes',
        },
        {
          sortOrder: 2,
          slug: 'rutherford-bohr-atomic-models',
          nameBn: 'রাদারফোর্ড ও বোর পরমাণু মডেল',
          nameEn: 'Rutherford & Bohr Atomic Models',
        },
        {
          sortOrder: 3,
          slug: 'quantum-numbers-orbitals',
          nameBn: 'কোয়ান্টাম সংখ্যা, অরবিট ও অরবিটালের আকৃতি',
          nameEn: 'Quantum Numbers, Orbits & Orbital Shapes',
        },
        {
          sortOrder: 4,
          slug: 'electron-configuration-principles',
          nameBn: 'ইলেকট্রন বিন্যাস: আউফবাউ, হুন্ড ও পাউলির বর্জন নীতি',
          nameEn: 'Electron Configuration Principles',
        },
        {
          sortOrder: 5,
          slug: 'atomic-spectrum-rydberg-uv-ir',
          nameBn: 'পারমাণবিক বর্ণালী, রিডবার্গ সমীকরণ ও UV/IR/MRI প্রয়োগ',
          nameEn: 'Atomic Spectrum, Rydberg & UV/IR/MRI Uses',
        },
        {
          sortOrder: 6,
          slug: 'flame-test-ion-identification',
          nameBn: 'শিখা পরীক্ষা ও দ্রবণে ক্যাটায়ন-অ্যানায়ন শনাক্তকরণ',
          nameEn: 'Flame Test & Cation-Anion Identification',
        },
        {
          sortOrder: 7,
          slug: 'solubility-ksp-precipitation',
          nameBn: 'দ্রাব্যতা, দ্রাব্যতা গুণফল (Ksp) ও অধঃক্ষেপণের শর্ত',
          nameEn: 'Solubility, Ksp & Precipitation Condition',
        },
        {
          sortOrder: 8,
          slug: 'common-ion-effect-salt-purity',
          nameBn: 'সম-আয়ন প্রভাব ও লবণের বিশুদ্ধতা',
          nameEn: 'Common Ion Effect & Salt Purification',
        },
        {
          sortOrder: 9,
          slug: 'crystallization-distillation',
          nameBn: 'কেলাসন, পাতন, আংশিক পাতন ও ঊর্ধ্বপাতন',
          nameEn: 'Crystallization, Distillation & Sublimation',
        },
        {
          sortOrder: 10,
          slug: 'solvent-extraction-distribution-law',
          nameBn: 'দ্রাবক নিষ্কাশন ও বণ্টন সূত্র',
          nameEn: 'Solvent Extraction & Distribution Law',
        },
        {
          sortOrder: 11,
          slug: 'chromatography-rf-separation',
          nameBn: 'ক্রোমাটোগ্রাফি ও Rf মান নির্ণয়',
          nameEn: 'Chromatography & Rf Value',
        },
      ],
      3: [
        {
          sortOrder: 1,
          slug: 'fundamentals-periodic-blocks',
          nameBn: 'মৌলিক ধারণা, পর্যায় সারণি ও ব্লকভিত্তিক মৌল',
          nameEn: 'Fundamentals, Periodic Table & Blocks',
        },
        {
          sortOrder: 2,
          slug: 'transition-elements-complex-ions',
          nameBn: 'অবস্থান্তর মৌল, রঙিন যৌগ ও জটিল আয়ন',
          nameEn: 'Transition Elements, Colors & Complex Ions',
        },
        {
          sortOrder: 3,
          slug: 'periodic-trends-size-ie-ea-en',
          nameBn: 'পর্যায়বৃত্ত ধর্ম: আকার, আয়নীকরণ শক্তি, ইলেকট্রন আসক্তি ও তড়িৎ ঋণাত্মকতা',
          nameEn: 'Periodic Trends: Size, IE, EA & EN',
        },
        {
          sortOrder: 4,
          slug: 'ionic-covalent-coordinate-bonds',
          nameBn: 'আয়নিক, সমযোজী ও সন্নিবেশ সমযোজী বন্ধন',
          nameEn: 'Ionic, Covalent & Coordinate Bonds',
        },
        {
          sortOrder: 5,
          slug: 'fajan-rules-polarization',
          nameBn: 'ফাজানের নীতি ও সমযোজী বৈশিষ্ট্য (পোলারায়ন)',
          nameEn: "Fajan's Rules & Polarization",
        },
        {
          sortOrder: 6,
          slug: 'orbital-overlap-hybridization',
          nameBn: 'অরবিটালের অধিক্রমণ ও সংকরায়ন',
          nameEn: 'Orbital Overlap & Hybridization',
        },
        {
          sortOrder: 7,
          slug: 'vsepr-molecular-geometry-angles',
          nameBn: 'VSEPR তত্ত্ব, মুক্তজোড় ইলেকট্রন ও বন্ধন কোণ',
          nameEn: 'VSEPR Theory, Lone Pairs & Bond Angles',
        },
        {
          sortOrder: 8,
          slug: 'dipole-moment-polarity-h-bonding',
          nameBn: 'পোলারিটি, ডাইপোল মোমেন্ট ও হাইড্রোজেন বন্ধন',
          nameEn: 'Polarity, Dipole Moment & Hydrogen Bonding',
        },
        {
          sortOrder: 9,
          slug: 'van-der-waals-metallic-bonding',
          nameBn: 'ভ্যান্ডারওয়ালস বল ও ধাতব বন্ধন',
          nameEn: 'Van der Waals Forces & Metallic Bonding',
        },
        {
          sortOrder: 10,
          slug: 'inorganic-compound-nomenclature',
          nameBn: 'অজৈব যৌগের নামকরণ (IUPAC ও প্রচলিত)',
          nameEn: 'Nomenclature of Inorganic Compounds',
        },
      ],
      4: [
        {
          sortOrder: 1,
          slug: 'fundamentals-green-chemistry-types',
          nameBn: 'মৌলিক ধারণা, গ্রিন কেমিস্ট্রি ও বিক্রিয়ার প্রকারভেদ',
          nameEn: 'Fundamentals, Green Chemistry & Reaction Types',
        },
        {
          sortOrder: 2,
          slug: 'reaction-rate-order-arrhenius',
          nameBn: 'বিক্রিয়ার হার, ক্রম, আণবিকত্ব ও সক্রিয়ণ শক্তি',
          nameEn: 'Reaction Rate, Order & Activation Energy',
        },
        {
          sortOrder: 3,
          slug: 'catalysis-types-mechanism',
          nameBn: 'প্রভাবক, প্রকারভেদ ও প্রভাবনের কৌশল',
          nameEn: 'Catalysis, Types & Mechanism',
        },
        {
          sortOrder: 4,
          slug: 'chemical-equilibrium-le-chatelier',
          nameBn: 'রাসায়নিক সাম্যাবস্থা ও লা-শাতেলিয়ার নীতি',
          nameEn: "Chemical Equilibrium & Le Chatelier's Principle",
        },
        {
          sortOrder: 5,
          slug: 'equilibrium-constants-kp-kc',
          nameBn: 'ভরক্রিয়া সূত্র এবং Kp ও Kc গণনা',
          nameEn: 'Law of Mass Action & Kp, Kc Calculations',
        },
        {
          sortOrder: 6,
          slug: 'acid-base-strength-ostwald-kw',
          nameBn: 'এসিড-ক্ষারের তীব্রতা, অসওয়াল্ডের লঘুকরণ সূত্র ও Kw',
          nameEn: 'Acid-Base Strength, Ostwald Dilution & Kw',
        },
        {
          sortOrder: 7,
          slug: 'ph-poh-calculations-indicators',
          nameBn: 'pH, pOH গণনা ও ব্যবহারিক গুরুত্ব',
          nameEn: 'pH, pOH Calculations & Applications',
        },
        {
          sortOrder: 8,
          slug: 'buffer-solution-henderson-blood',
          nameBn: 'বাফার দ্রবণ, ক্রিয়া-কৌশল ও হেন্ডারসন-হ্যাসেলবাল্ক সমীকরণ',
          nameEn: 'Buffer Solutions, Mechanism & Henderson Equation',
        },
        {
          sortOrder: 9,
          slug: 'thermochemistry-hess-bond-energy',
          nameBn: 'তাপ-রসায়ন, হেসের সূত্র ও বন্ধন শক্তি',
          nameEn: "Thermochemistry, Hess's Law & Bond Energy",
        },
      ],
      5: [
        {
          sortOrder: 1,
          slug: 'fundamentals-food-security-chemistry',
          nameBn: 'মৌলিক ধারণা, খাদ্য নিরাপত্তা ও খাদ্য নষ্ট হওয়ার কারণ',
          nameEn: 'Fundamentals, Food Security & Spoilage',
        },
        {
          sortOrder: 2,
          slug: 'food-preservatives-canning',
          nameBn: 'প্রাকৃতিক ও কৃত্রিম ফুড প্রিজারভেটিভস এবং কৌটাজাতকরণ',
          nameEn: 'Food Preservatives & Canning Process',
        },
        {
          sortOrder: 3,
          slug: 'vinegar-preparation-mechanism',
          nameBn: 'ভিনেগার (মল্ট ভিনেগার) প্রস্তুতি ও খাদ্য সংরক্ষণ কৌশল',
          nameEn: 'Vinegar Preparation & Preservation Mechanism',
        },
        {
          sortOrder: 4,
          slug: 'suspensions-colloids-milk-butter',
          nameBn: 'সাসপেনশন, কোলয়েড, ইমালশন এবং দুধ-মাখন রসায়ন',
          nameEn: 'Suspensions, Colloids, Emulsions & Dairy Chemistry',
        },
        {
          sortOrder: 5,
          slug: 'toiletries-cosmetics-perfumes',
          nameBn: 'টয়লেট্রিজ, প্রসাধনী ও সুগন্ধি সামগ্রী',
          nameEn: 'Toiletries, Cosmetics & Perfumes',
        },
        {
          sortOrder: 6,
          slug: 'glass-toilet-cleaners-soaps',
          nameBn: 'গ্লাস ক্লিনার, টয়লেট ক্লিনার, সাবান ও ডিটারজেন্ট',
          nameEn: 'Glass Cleaners, Toilet Cleaners, Soaps & Detergents',
        },
      ],
    },
    2: {
      1: [
        {
          sortOrder: 1,
          slug: 'fundamentals-atmosphere-layers',
          nameBn: 'বায়ুমণ্ডলের স্তরবিন্যাস, উপাদান ও ঘূর্ণিঝড়',
          nameEn: 'Atmosphere Layers, Composition & Cyclones',
        },
        {
          sortOrder: 2,
          slug: 'boyle-charles-avogadro-laws',
          nameBn: 'বয়েল, চার্লস, অ্যাভোগাড্রো ও সমন্বিত গ্যাস সূত্র',
          nameEn: 'Boyle, Charles, Avogadro & Combined Gas Laws',
        },
        {
          sortOrder: 3,
          slug: 'dalton-partial-pressure-graham',
          nameBn: 'ডাল্টনের আংশিক চাপ ও গ্রাহামের ব্যাপন সূত্র',
          nameEn: "Dalton's Partial Pressure & Graham's Diffusion Law",
        },
        {
          sortOrder: 4,
          slug: 'kinetic-theory-rms-velocity',
          nameBn: 'গ্যাসের গতিতত্ত্ব ও বর্গমূল গড় বর্গবেগ',
          nameEn: 'Kinetic Theory of Gases & RMS Velocity',
        },
        {
          sortOrder: 5,
          slug: 'real-gas-van-der-waals',
          nameBn: 'বাস্তব গ্যাস, বিচ্যুতি ও ভ্যান ডার ওয়ালস সমীকরণ',
          nameEn: 'Real Gases, Deviation & Van der Waals Equation',
        },
        {
          sortOrder: 6,
          slug: 'acid-base-theories-conjugate',
          nameBn: 'অম্ল-ক্ষার মতবাদ ও অনুবন্ধী অম্ল-ক্ষার',
          nameEn: 'Acid-Base Theories & Conjugate Pairs',
        },
        {
          sortOrder: 7,
          slug: 'greenhouse-ozone-acid-rain',
          nameBn: 'গ্রিনহাউস প্রভাব, ওজোন স্তর ক্ষয় ও অ্যাসিড বৃষ্টি',
          nameEn: 'Greenhouse Effect, Ozone Depletion & Acid Rain',
        },
        {
          sortOrder: 8,
          slug: 'water-quality-do-bod-cod',
          nameBn: 'পানির বিশুদ্ধতার মানদণ্ড: DO, BOD, COD, TDS ও খরতা',
          nameEn: 'Water Quality: DO, BOD, COD, TDS & Hardness',
        },
        {
          sortOrder: 9,
          slug: 'heavy-metals-pollution-flue-gas',
          nameBn: 'ভারী ধাতু দূষণ, আর্সেনিক ও দূষক নিয়ন্ত্রণ',
          nameEn: 'Heavy Metal Toxicity, Arsenic & Pollution Control',
        },
      ],
      2: [
        {
          sortOrder: 1,
          slug: 'fundamentals-classification-iupac',
          nameBn: 'জৈব যৌগের শ্রেণিবিভাগ, কার্যকরী মূলক ও IUPAC নামকরণ',
          nameEn: 'Classification, Functional Groups & IUPAC Naming',
        },
        {
          sortOrder: 2,
          slug: 'isomerism-stereo-optical',
          nameBn: 'সমাণুতা: গাঠনিক, জ্যামিতিক ও আলোক সমাণুতা',
          nameEn: 'Structural, Geometric & Optical Isomerism',
        },
        {
          sortOrder: 3,
          slug: 'aromaticity-huckel-benzene',
          nameBn: 'অ্যারোমেটিসিটি, হাকেল নীতি ও বেনজিন প্রতিস্থাপন',
          nameEn: 'Aromaticity, Huckel Rule & Benzene Substitution',
        },
        {
          sortOrder: 4,
          slug: 'reaction-mechanisms-sn-e',
          nameBn: 'জৈব বিক্রিয়ার কৌশল: ইলেকট্রোফাইল, নিউক্লিওফাইল ও SN/E',
          nameEn: 'Mechanisms: Electrophiles, Nucleophiles, SN1/SN2 & E1/E2',
        },
        {
          sortOrder: 5,
          slug: 'alkanes-alkenes-markovnikov',
          nameBn: 'অ্যালকেন ও অ্যালকিন: প্রস্তুতি, ওজোনোলাইসিস ও মার্কনিকভ',
          nameEn: 'Alkanes & Alkenes: Ozonolysis & Markovnikov Rule',
        },
        {
          sortOrder: 6,
          slug: 'alkynes-haloalkanes-grignard',
          nameBn: 'অ্যালকাইন, অ্যালকাইল হ্যালাইড ও গ্রিগনার্ড বিকারক',
          nameEn: 'Alkynes, Haloalkanes & Grignard Reagent',
        },
        {
          sortOrder: 7,
          slug: 'alcohols-phenols-ethers',
          nameBn: 'অ্যালকোহল, ফেনল ও ইথার: প্রস্তুতি, অম্লতা ও লুকাস পরীক্ষা',
          nameEn: 'Alcohols, Phenols, Ethers & Lucas Test',
        },
        {
          sortOrder: 8,
          slug: 'aldehydes-ketones-tests',
          nameBn: 'অ্যালডিহাইড ও কিটোন: টলেন, ফেহলিং, অ্যালডল ও ক্যানিজারো',
          nameEn: 'Aldehydes & Ketones: Tollens, Fehling, Aldol & Cannizzaro',
        },
        {
          sortOrder: 9,
          slug: 'carboxylic-acids-derivatives',
          nameBn: 'কার্বক্সিলিক অ্যাসিড ও জাতক: এস্টার, অ্যামাইড ও অম্লতা',
          nameEn: 'Carboxylic Acids & Derivatives: Esters, Amides & Acidity',
        },
        {
          sortOrder: 10,
          slug: 'amines-diazonium-salts',
          nameBn: 'অ্যামিন ও ডায়াজোনিয়াম লবণ: ক্ষারকত্ব ও কার্বিলঅ্যামিন পরীক্ষা',
          nameEn: 'Amines & Diazonium Salts: Basicity & Carbylamine Test',
        },
        {
          sortOrder: 11,
          slug: 'polymers-plastics-drugs',
          nameBn: 'পলিমার, প্লাস্টিক, প্যারাসিটামল ও ডেটল',
          nameEn: 'Polymers, Plastics, Paracetamol & Dettol',
        },
        {
          sortOrder: 12,
          slug: 'biomolecules-carbs-proteins',
          nameBn: 'জৈব অণু: কার্বোহাইড্রেট, অ্যামাইনো অ্যাসিড, প্রোটিন ও লিপিড',
          nameEn: 'Biomolecules: Carbohydrates, Amino Acids, Proteins & Lipids',
        },
      ],
      3: [
        {
          sortOrder: 1,
          slug: 'fundamentals-mole-stoichiometry',
          nameBn: 'মোল ধারণা, অ্যাভোগাড্রো সংখ্যা ও রাসায়নিক গণনা',
          nameEn: 'Mole Concept, Avogadro Number & Stoichiometry',
        },
        {
          sortOrder: 2,
          slug: 'solution-concentration-units',
          nameBn: 'দ্রবণের ঘনমাত্রা: মোলারিটি, মোলালিটি, ppm, ppb ও শতকরা',
          nameEn: 'Concentration Units: Molarity, Molality, ppm & ppb',
        },
        {
          sortOrder: 3,
          slug: 'standard-solutions-dilution',
          nameBn: 'প্রমাণ দ্রবণ: প্রাইমারি-সেকেন্ডারি পদার্থ ও লঘুকরণ',
          nameEn: 'Primary/Secondary Standards & Dilution',
        },
        {
          sortOrder: 4,
          slug: 'acid-base-titration-neutralization',
          nameBn: 'অম্ল-ক্ষার টাইট্রেশন, প্রশমন বিন্দু ও মিশ্রণের প্রকৃতি',
          nameEn: 'Acid-Base Titration, Neutralization & Mixture Nature',
        },
        {
          sortOrder: 5,
          slug: 'acid-base-indicators-curves',
          nameBn: 'নির্দেশক, বর্ণ পরিবর্তন, pH পরিসর ও টাইট্রেশন লেখচিত্র',
          nameEn: 'Indicators, Color Changes, pH Range & Curves',
        },
        {
          sortOrder: 6,
          slug: 'oxidation-number-redox-agents',
          nameBn: 'জারণ সংখ্যা, জারক-বিজারক ও অসামঞ্জস্য বিক্রিয়া',
          nameEn: 'Oxidation Numbers, Redox Agents & Disproportionation',
        },
        {
          sortOrder: 7,
          slug: 'redox-balancing-titration',
          nameBn: 'আয়ন-ইলেকট্রন সমতাকরণ, জারণ-বিজারণ টাইট্রেশন ও আয়োডিমিতি',
          nameEn: 'Ion-Electron Balancing, Redox Titration & Iodometry',
        },
        {
          sortOrder: 8,
          slug: 'beer-lambert-colorimetry-hplc',
          nameBn: 'বিয়ার-ল্যাম্বার্ট সূত্র, কালারিমিতি ও স্পেকট্রোফটোমেট্রি',
          nameEn: 'Beer-Lambert Law, Colorimetry & Spectrophotometry',
        },
      ],
      4: [
        {
          sortOrder: 1,
          slug: 'fundamentals-conductors-electrolytes',
          nameBn: 'পরিবাহী, তড়িৎ বিশ্লেষ্য ও পরিবাহিতার প্রকারভেদ',
          nameEn: 'Conductors, Electrolytes & Conductance Types',
        },
        {
          sortOrder: 2,
          slug: 'electrolysis-preferential-discharge',
          nameBn: 'তড়িৎ বিশ্লেষণ ও আয়নের অগ্রাধিকার চার্জমুক্তি',
          nameEn: 'Electrolysis & Preferential Ion Discharge',
        },
        {
          sortOrder: 3,
          slug: 'faraday-laws-calculations',
          nameBn: 'ফ্যারাডের তড়িৎ বিশ্লেষণ সূত্র ও গাণিতিক সমস্যা',
          nameEn: "Faraday's Laws of Electrolysis & Calculations",
        },
        {
          sortOrder: 4,
          slug: 'electrochemical-series-spontaneity',
          nameBn: 'তড়িৎ রাসায়নিক সারি, সক্রিয়তা ও পাত্র সংরক্ষণ',
          nameEn: 'Electrochemical Series, Activity & Container Storage',
        },
        {
          sortOrder: 5,
          slug: 'galvanic-cell-emf-salt-bridge',
          nameBn: 'গ্যালভানিক কোষ, লবণ সেতু, কোষ ডায়াগ্রাম ও প্রমাণ বিভব',
          nameEn: 'Galvanic Cell, Salt Bridge, Notation & Standard EMF',
        },
        {
          sortOrder: 6,
          slug: 'reference-electrodes-she-calomel',
          nameBn: 'নির্দেশক ও প্রমাণ তড়িৎদ্বার: SHE ও ক্যালোমেল',
          nameEn: 'Reference Electrodes: SHE & Calomel',
        },
        {
          sortOrder: 7,
          slug: 'nernst-equation-ph-cell',
          nameBn: 'নার্নস্ট সমীকরণ, ঘনমাত্রা কোষ ও pH নির্ণয়',
          nameEn: 'Nernst Equation, Concentration Cells & pH Measurement',
        },
        {
          sortOrder: 8,
          slug: 'batteries-lead-lithium-fuel-cell',
          nameBn: 'ব্যাটারি ও ফুয়েল সেল: লেড স্টোরেজ, লিথিয়াম-আয়ন ও হাইড্রোজেন',
          nameEn: 'Batteries: Lead-Acid, Lithium-Ion & Fuel Cells',
        },
      ],
      5: [
        {
          sortOrder: 1,
          slug: 'fundamentals-gas-coal-resources',
          nameBn: 'বাংলাদেশের প্রাকৃতিক গ্যাস, কয়লা ক্ষেত্র ও জ্বালানি মান',
          nameEn: 'Natural Gas, Coal Fields & Calorific Value',
        },
        {
          sortOrder: 2,
          slug: 'urea-fertilizer-production',
          nameBn: 'ইউরিয়া সার উৎপাদন, মূলনীতি ও দূষণ',
          nameEn: 'Urea Fertilizer Manufacturing & Pollution',
        },
        {
          sortOrder: 3,
          slug: 'glass-ceramic-manufacturing',
          nameBn: 'কাচ ও সিরামিক শিল্প: কাঁচামাল, সংযুক্তি ও অ্যানিলিং',
          nameEn: 'Glass & Ceramic Industry: Composition & Annealing',
        },
        {
          sortOrder: 4,
          slug: 'pulp-paper-manufacturing',
          nameBn: 'পাল্প ও কাগজ উৎপাদন: কুকিং লিকার, বিটিং ও ব্লিচিং',
          nameEn: 'Pulp & Paper Production: Cooking Liquor & Bleaching',
        },
        {
          sortOrder: 5,
          slug: 'cement-manufacturing-setting',
          nameBn: 'সিমেন্ট শিল্প: পোর্টল্যান্ড উপাদান, ক্লিঙ্কার ও জিপসাম',
          nameEn: 'Cement Industry: Portland Composition, Clinker & Gypsum',
        },
        {
          sortOrder: 6,
          slug: 'leather-tanning-etp-pollution',
          nameBn: 'চামড়া ট্যানিং, ক্রোম ট্যানিং ও শিল্প বর্জ্য ETP',
          nameEn: 'Leather Tanning, Chrome Tanning & Industrial ETP',
        },
        {
          sortOrder: 7,
          slug: 'recycling-nanotechnology-industry',
          nameBn: 'রিসাইক্লিং, লোহা-স্টিল-কপার পুনর্ব্যবহার ও ন্যানোপ্রযুক্তি',
          nameEn: 'Metal/Paper/Plastic Recycling & Nanotechnology',
        },
      ],
    },
  },
  HMATH: {
    1: {
      1: [
        {
          sortOrder: 1,
          slug: 'fundamentals-matrix-types',
          nameBn: 'মৌলিক ধারণা ও ম্যাট্রিক্সের প্রকারভেদ',
          nameEn: 'Fundamentals and Types of Matrices',
        },
        {
          sortOrder: 2,
          slug: 'matrix-algebra-transpose',
          nameBn: 'ম্যাট্রিক্সের সমতা, যোগ-বিয়োগ ও ট্রান্সপোজ',
          nameEn: 'Matrix Equality, Addition, Subtraction and Transpose',
        },
        {
          sortOrder: 3,
          slug: 'matrix-multiplication-powers',
          nameBn: 'ম্যাট্রিক্সের গুণন ও ঘাত',
          nameEn: 'Matrix Multiplication and Powers',
        },
        {
          sortOrder: 4,
          slug: 'determinant-evaluation-properties',
          nameBn: 'নির্ণায়কের মান, অনুরাশি, সহগুণক ও ধর্ম',
          nameEn: 'Determinant Evaluation, Minors, Cofactors and Properties',
        },
        {
          sortOrder: 5,
          slug: 'singular-nonsingular-matrices',
          nameBn: 'ব্যতিক্রমী ও অব্যতিক্রমী ম্যাট্রিক্স',
          nameEn: 'Singular and Non-Singular Matrices',
        },
        {
          sortOrder: 6,
          slug: 'adjoint-inverse-matrix',
          nameBn: 'অ্যাডজয়েন্ট ও বিপরীত ম্যাট্রিক্স',
          nameEn: 'Adjoint and Inverse Matrix',
        },
        {
          sortOrder: 7,
          slug: 'linear-systems-cramers-rule',
          nameBn: 'ক্রেমারের নিয়ম ও সমীকরণ জোট সমাধান',
          nameEn: "Linear Systems and Cramer's Rule",
        },
        {
          sortOrder: 8,
          slug: 'determinant-equations-identities',
          nameBn: 'নির্ণায়কের সমীকরণ ও বীজগাণিতিক অভেদ',
          nameEn: 'Determinant Equations and Algebraic Identities',
        },
      ],
      2: [
        {
          sortOrder: 1,
          slug: 'fundamentals-vector-types',
          nameBn: 'মৌলিক ধারণা, প্রকারভেদ ও ভেক্টর যোগ-বিয়োগ',
          nameEn: 'Fundamentals, Vector Types and Addition Laws',
        },
        {
          sortOrder: 2,
          slug: 'position-section-vectors',
          nameBn: 'অবস্থান ভেক্টর, বিভক্তিকরণ ও জ্যামিতিক প্রয়োগ',
          nameEn: 'Position Vectors, Section Formula and Geometry',
        },
        {
          sortOrder: 3,
          slug: '3d-components-unit-vector',
          nameBn: 'ত্রিমাত্রিক উপাংশ, একক ভেক্টর ও দিক কোসাইন',
          nameEn: '3D Components, Unit Vector and Direction Cosines',
        },
        {
          sortOrder: 4,
          slug: 'dot-product-angle-orthogonality',
          nameBn: 'ডট গুণন, মধ্যবর্তী কোণ ও লম্ব হওয়ার শর্ত',
          nameEn: 'Dot Product, Angle and Orthogonality',
        },
        {
          sortOrder: 5,
          slug: 'projection-component-vectors',
          nameBn: 'লম্ব অভিক্ষেপ ও ভেক্টর উপাংশ',
          nameEn: 'Scalar Projection and Vector Component',
        },
        {
          sortOrder: 6,
          slug: 'cross-product-parallel-area',
          nameBn: 'ক্রস গুণন, সমান্তরাল শর্ত ও ক্ষেত্রফল',
          nameEn: 'Cross Product, Parallelism and Area',
        },
        {
          sortOrder: 7,
          slug: 'scalar-triple-product-coplanarity',
          nameBn: 'স্কেলার ত্রিগুণন, আয়তন ও সমতলীয় শর্ত',
          nameEn: 'Scalar Triple Product, Volume and Coplanarity',
        },
      ],
      3: [
        {
          sortOrder: 1,
          slug: 'cartesian-polar-coordinates',
          nameBn: 'কার্তেসীয় ও পোলার স্থানাঙ্ক',
          nameEn: 'Cartesian and Polar Coordinates',
        },
        {
          sortOrder: 2,
          slug: 'distance-equidistant-points',
          nameBn: 'দুই বিন্দুর দূরত্ব ও সমদূরবর্তী বিন্দু',
          nameEn: 'Distance Between Points and Equidistant Problems',
        },
        {
          sortOrder: 3,
          slug: 'section-formula-centroid',
          nameBn: 'বিভক্তিকরণ সূত্র, মধ্যবিন্দু ও ভরকেন্দ্র',
          nameEn: 'Section Formula, Midpoint and Centroid',
        },
        {
          sortOrder: 4,
          slug: 'area-collinearity-polygons',
          nameBn: 'বহুভুজের ক্ষেত্রফল ও সমরেখ হওয়ার শর্ত',
          nameEn: 'Area of Polygons and Collinearity',
        },
        {
          sortOrder: 5,
          slug: 'locus-equations',
          nameBn: 'সঞ্চারপথের সমীকরণ',
          nameEn: 'Equation of a Locus',
        },
        {
          sortOrder: 6,
          slug: 'slope-inclination-collinearity',
          nameBn: 'রেখার ঢাল ও অক্ষের সাথে উৎপন্ন কোণ',
          nameEn: 'Slope and Angle of Inclination',
        },
        {
          sortOrder: 7,
          slug: 'straight-line-equations',
          nameBn: 'বিভিন্ন আকারে সরলরেখার সমীকরণ',
          nameEn: 'Standard Forms of Straight Line Equations',
        },
        {
          sortOrder: 8,
          slug: 'intersection-concurrent-lines',
          nameBn: 'ছেদবিন্দু ও সমবিন্দু সরলরেখা',
          nameEn: 'Intersection and Concurrent Lines',
        },
        {
          sortOrder: 9,
          slug: 'angle-parallel-perpendicular',
          nameBn: 'দুই রেখার মধ্যবর্তী কোণ, সমান্তরাল ও লম্ব রেখা',
          nameEn: 'Angle Between Lines, Parallel and Perpendicular Lines',
        },
        {
          sortOrder: 10,
          slug: 'perpendicular-distance-reflection',
          nameBn: 'লম্ব দূরত্ব, পাদবিন্দু ও প্রতিবিম্ব',
          nameEn: 'Perpendicular Distance, Foot and Reflection',
        },
        {
          sortOrder: 11,
          slug: 'angle-bisectors',
          nameBn: 'কোণের সমদ্বিখণ্ডক',
          nameEn: 'Angle Bisectors',
        },
      ],
      4: [
        {
          sortOrder: 1,
          slug: 'fundamentals-circle-equations',
          nameBn: 'বৃত্তের আদর্শ ও সাধারণ সমীকরণ, কেন্দ্র ও ব্যাসার্ধ',
          nameEn: 'Standard and General Circle Equations, Center and Radius',
        },
        {
          sortOrder: 2,
          slug: 'diameter-point-circle-equations',
          nameBn: 'ব্যাসের প্রান্তবিন্দু ও নির্দিষ্ট বিন্দুগামী বৃত্ত',
          nameEn: 'Diameter Form and Circle Through Given Points',
        },
        {
          sortOrder: 3,
          slug: 'axes-intercepts-touching',
          nameBn: 'অক্ষদ্বয়ের খণ্ডিতাংশ ও অক্ষ স্পর্শ করার শর্ত',
          nameEn: 'Axes Intercepts and Touching Conditions',
        },
        {
          sortOrder: 4,
          slug: 'point-position-chord-properties',
          nameBn: 'বিন্দুর অবস্থান ও জ্যা সংক্রান্ত সমস্যা',
          nameEn: 'Point Position and Chord Properties',
        },
        {
          sortOrder: 5,
          slug: 'line-circle-tangency-condition',
          nameBn: 'সরলরেখা ও বৃত্তের ছেদ এবং স্পর্শের শর্ত',
          nameEn: 'Line-Circle Intersection and Tangency Condition',
        },
        {
          sortOrder: 6,
          slug: 'tangent-normal-equations',
          nameBn: 'স্পর্শক, অভিলম্ব ও স্পর্শ-জ্যা এর সমীকরণ',
          nameEn: 'Tangent, Normal and Chord of Contact Equations',
        },
        {
          sortOrder: 7,
          slug: 'tangent-length-pair-tangents',
          nameBn: 'স্পর্শকের দৈর্ঘ্য ও বহিঃস্থ বিন্দু থেকে স্পর্শক',
          nameEn: 'Length of Tangent and Tangents from External Point',
        },
        {
          sortOrder: 8,
          slug: 'two-circles-relative-position',
          nameBn: 'দুইটি বৃত্তের আপেক্ষিক অবস্থান ও লম্বভাবে ছেদ',
          nameEn: 'Relative Position of Two Circles and Orthogonality',
        },
        {
          sortOrder: 9,
          slug: 'common-chord-radical-axis',
          nameBn: 'সাধারণ জ্যা, মূল অক্ষ ও ছেদবিন্দুগামী বৃত্ত',
          nameEn: 'Common Chord, Radical Axis and Circle Family',
        },
      ],
      5: [
        {
          sortOrder: 1,
          slug: 'fundamentals-counting-factorial',
          nameBn: 'গণনার মৌলিক নীতি, ফ্যাক্টোরিয়াল ও সূত্রাবলি',
          nameEn: 'Counting Principles, Factorials and Core Formulas',
        },
        {
          sortOrder: 2,
          slug: 'word-arrangements-repetition',
          nameBn: 'শব্দের অক্ষর বিন্যাস ও পুনরাবৃত্তি',
          nameEn: 'Word Arrangements and Identical Elements',
        },
        {
          sortOrder: 3,
          slug: 'restricted-permutations',
          nameBn: 'শর্তসাপেক্ষ বিন্যাস',
          nameEn: 'Restricted Permutations',
        },
        {
          sortOrder: 4,
          slug: 'number-formation-permutations',
          nameBn: 'অঙ্ক দিয়ে সংখ্যা গঠন',
          nameEn: 'Number Formation Permutations',
        },
        {
          sortOrder: 5,
          slug: 'circular-permutations',
          nameBn: 'চক্রাকার বিন্যাস',
          nameEn: 'Circular Permutations',
        },
        {
          sortOrder: 6,
          slug: 'combination-selections-committees',
          nameBn: 'কমিটি গঠন ও শর্তসাপেক্ষ সমাবেশ',
          nameEn: 'Committees and Conditional Selections',
        },
        {
          sortOrder: 7,
          slug: 'geometry-combinations',
          nameBn: 'জ্যামিতিক সমাবেশ',
          nameEn: 'Geometric Combinations',
        },
        {
          sortOrder: 8,
          slug: 'selection-arrangement-grouping',
          nameBn: 'মিশ্র বাছাই-বিন্যাস ও দলবিন্যাস',
          nameEn: 'Combined Selection-Arrangement and Grouping',
        },
      ],
      6: [
        {
          sortOrder: 1,
          slug: 'angle-measurement-radian-degree',
          nameBn: 'কোণ পরিমাপের পদ্ধতি ও ডিগ্রি-রেডিয়ান রূপান্তর',
          nameEn: 'Angle Measurement and Degree-Radian Conversion',
        },
        {
          sortOrder: 2,
          slug: 'arc-length-sector-area',
          nameBn: 'বৃত্তচাপের দৈর্ঘ্য ও বৃত্তকলার ক্ষেত্রফল',
          nameEn: 'Arc Length and Area of Circular Sector',
        },
        {
          sortOrder: 3,
          slug: 'trigonometric-ratios-quadrants',
          nameBn: 'চতুর্ভাগভিত্তিক ত্রিকোণমিতিক অনুপাত ও চিহ্ন',
          nameEn: 'Trigonometric Ratios and Quadrant Signs',
        },
        {
          sortOrder: 4,
          slug: 'trigonometric-identities-simplification',
          nameBn: 'ত্রিকোণমিতিক অভেদ ও মান নির্ণয়',
          nameEn: 'Trigonometric Identities and Value Evaluation',
        },
        {
          sortOrder: 5,
          slug: 'trigonometric-graphs-periodicity',
          nameBn: 'ত্রিকোণমিতিক ফাংশনের লেখচিত্র ও পর্যায়কাল',
          nameEn: 'Graphs and Periodicity of Trigonometric Functions',
        },
        {
          sortOrder: 6,
          slug: 'trigonometric-domain-range',
          nameBn: 'ত্রিকোণমিতিক ফাংশনের ডোমেন ও রেঞ্জ',
          nameEn: 'Domain and Range of Trigonometric Functions',
        },
      ],
      7: [
        {
          sortOrder: 1,
          slug: 'associated-angles-quadrant-reduction',
          nameBn: 'সংযুক্ত কোণ ও ঋণাত্মক কোণের ত্রিকোণমিতিক অনুপাত',
          nameEn: 'Associated and Negative Angle Reduction',
        },
        {
          sortOrder: 2,
          slug: 'compound-angles-sum-difference',
          nameBn: 'যৌগিক কোণের সূত্র (যোগ ও বিয়োগফল)',
          nameEn: 'Compound Angle Formulas',
        },
        {
          sortOrder: 3,
          slug: 'sum-to-product-transformation',
          nameBn: 'যোগফল থেকে গুণফল ও গুণফল থেকে যোগফল রূপান্তর',
          nameEn: 'Sum-to-Product and Product-to-Sum Formulas',
        },
        {
          sortOrder: 4,
          slug: 'multiple-angles-double-triple',
          nameBn: 'গুণিতক কোণের ত্রিকোণমিতিক অনুপাত',
          nameEn: 'Multiple Angles: Double and Triple',
        },
        {
          sortOrder: 5,
          slug: 'submultiple-half-angles',
          nameBn: 'উপগুণিতক বা অর্ধকোণের ত্রিকোণমিতিক অনুপাত',
          nameEn: 'Submultiple and Half-Angle Formulas',
        },
        {
          sortOrder: 6,
          slug: 'conditional-triangle-identities',
          nameBn: 'ত্রিভুজের কোণ-সংক্রান্ত শর্তসাপেক্ষ অভেদ',
          nameEn: 'Conditional Identities for Triangle Angles',
        },
        {
          sortOrder: 7,
          slug: 'sine-cosine-projection-rules',
          nameBn: 'ত্রিভুজের সাইন, কোসাইন ও প্রজেকশন সূত্র',
          nameEn: 'Sine, Cosine and Projection Rules of Triangles',
        },
        {
          sortOrder: 8,
          slug: 'triangle-area-half-angle-sides',
          nameBn: 'ত্রিভুজের ক্ষেত্রফল ও বাহু-অর্ধকোণ সূত্র',
          nameEn: 'Triangle Area and Half-Angle Side Formulas',
        },
      ],
      8: [
        {
          sortOrder: 1,
          slug: 'fundamentals-relations-functions',
          nameBn: 'অন্বয়, ফাংশনের মৌলিক ধারণা ও ফাংশনের মান',
          nameEn: 'Fundamentals of Relations, Functions and Evaluation',
        },
        {
          sortOrder: 2,
          slug: 'domain-codomain-range',
          nameBn: 'ফাংশনের ডোমেন, কোডোমেন ও রেঞ্জ',
          nameEn: 'Domain, Codomain and Range of Functions',
        },
        {
          sortOrder: 3,
          slug: 'types-of-functions',
          nameBn: 'ফাংশনের প্রকারভেদ (এক-এক, সার্বিক, জোড়-বিজোড়)',
          nameEn: 'Types of Functions: One-to-One, Onto, Even-Odd',
        },
        {
          sortOrder: 4,
          slug: 'composite-functions',
          nameBn: 'সংযোজিত ফাংশন',
          nameEn: 'Composite Functions',
        },
        {
          sortOrder: 5,
          slug: 'inverse-functions',
          nameBn: 'বিপরীত ফাংশন',
          nameEn: 'Inverse Functions',
        },
        {
          sortOrder: 6,
          slug: 'special-functions-modulus-floor',
          nameBn: 'পরমমান, ফ্লোর-সিলিং ও খণ্ডিত ফাংশন',
          nameEn: 'Modulus, Step and Piecewise Functions',
        },
        {
          sortOrder: 7,
          slug: 'graphs-transformations-symmetry',
          nameBn: 'ফাংশনের লেখচিত্র, রূপান্তর ও প্রতিসাম্য',
          nameEn: 'Graphs of Functions, Transformations and Symmetry',
        },
      ],
      9: [
        {
          sortOrder: 1,
          slug: 'limits-algebraic-infinity',
          nameBn: 'ফাংশনের সীমা: বীজগাণিতিক ও অসীম লিমিট',
          nameEn: 'Algebraic Limits and Limits at Infinity',
        },
        {
          sortOrder: 2,
          slug: 'limits-trigonometric-exponential',
          nameBn: 'ত্রিকোণমিতিক, সূচকীয় ও লগারিদমিক লিমিট',
          nameEn: 'Trigonometric, Exponential and Logarithmic Limits',
        },
        {
          sortOrder: 3,
          slug: 'continuity-differentiability',
          nameBn: 'ফাংশনের অবিচ্ছিন্নতা, অন্তরীকরণযোগ্যতা ও মূল নিয়ম',
          nameEn: 'Continuity, Differentiability and First Principles',
        },
        {
          sortOrder: 4,
          slug: 'basic-derivatives-product-quotient',
          nameBn: 'মৌলিক অন্তরীকরণ ও গুণ-ভাগ সূত্র',
          nameEn: 'Basic Derivatives, Product and Quotient Rules',
        },
        {
          sortOrder: 5,
          slug: 'chain-rule-inverse-trig-derivatives',
          nameBn: 'চেইন রুল ও বিপরীত ত্রিকোণমিতিক অন্তরীকরণ',
          nameEn: 'Chain Rule and Inverse Trigonometric Derivatives',
        },
        {
          sortOrder: 6,
          slug: 'implicit-logarithmic-differentiation',
          nameBn: 'অব্যক্ত ও লগারিদমিক অন্তরীকরণ',
          nameEn: 'Implicit and Logarithmic Differentiation',
        },
        {
          sortOrder: 7,
          slug: 'parametric-relative-differentiation',
          nameBn: 'পরামিতিক ও সাপেক্ষ অন্তরীকরণ',
          nameEn: 'Parametric and Relative Differentiation',
        },
        {
          sortOrder: 8,
          slug: 'successive-higher-order-derivatives',
          nameBn: 'পর্যায়ক্রমিক ও উচ্চতর ক্রমের অন্তরজ',
          nameEn: 'Successive and Higher-Order Derivatives',
        },
        {
          sortOrder: 9,
          slug: 'tangent-normal-rate-of-change',
          nameBn: 'স্পর্শক, অভিলম্ব ও পরিবর্তনের হার',
          nameEn: 'Tangents, Normals and Rates of Change',
        },
        {
          sortOrder: 10,
          slug: 'increasing-decreasing-critical-points',
          nameBn: 'ক্রমবর্ধমান-ক্রমহ্রাসমান ফাংশন ও চরম বিন্দু',
          nameEn: 'Increasing, Decreasing Functions and Critical Points',
        },
        {
          sortOrder: 11,
          slug: 'maxima-minima-optimization',
          nameBn: 'গুরুমান, লঘুমান ও চরমমান প্রয়োগ',
          nameEn: 'Maxima, Minima and Optimization',
        },
      ],
      10: [
        {
          sortOrder: 1,
          slug: 'fundamentals-standard-integrals',
          nameBn: 'মৌলিক যোগজীকরণ ও আদর্শ সূত্রাবলি',
          nameEn: 'Fundamentals and Standard Integrals',
        },
        {
          sortOrder: 2,
          slug: 'integration-by-substitution',
          nameBn: 'প্রতিস্থাপন পদ্ধতিতে যোগজীকরণ',
          nameEn: 'Integration by Substitution',
        },
        {
          sortOrder: 3,
          slug: 'trigonometric-integrals-identities',
          nameBn: 'ত্রিকোণমিতিক অভেদ ও প্রতিস্থাপনভিত্তিক যোগজ',
          nameEn: 'Trigonometric Integrals and Substitutions',
        },
        {
          sortOrder: 4,
          slug: 'special-quadratic-standard-forms',
          nameBn: 'দ্বিঘাত ও বর্গমূলযুক্ত বিশেষ আদর্শ যোগজ',
          nameEn: 'Special Quadratic and Radical Standard Forms',
        },
        {
          sortOrder: 5,
          slug: 'integration-by-parts',
          nameBn: 'অংশায়ন পদ্ধতিতে যোগজীকরণ',
          nameEn: 'Integration by Parts',
        },
        {
          sortOrder: 6,
          slug: 'partial-fractions-rational-integrals',
          nameBn: 'আংশিক ভগ্নাংশে যোগজীকরণ',
          nameEn: 'Integration by Partial Fractions',
        },
        {
          sortOrder: 7,
          slug: 'definite-integrals-evaluation',
          nameBn: 'নির্দিষ্ট যোগজের মান নির্ণয়',
          nameEn: 'Evaluation of Definite Integrals',
        },
        {
          sortOrder: 8,
          slug: 'definite-integral-properties',
          nameBn: 'নির্দিষ্ট যোগজের ধর্ম ও বিশেষ সূত্র',
          nameEn: 'Properties of Definite Integrals',
        },
        {
          sortOrder: 9,
          slug: 'area-under-between-curves',
          nameBn: 'যোগজীকরণের সাহায্যে ক্ষেত্রফল নির্ণয়',
          nameEn: 'Area Under and Between Curves',
        },
      ],
    },
    2: {
      1: [
        {
          sortOrder: 1,
          slug: 'fundamentals-real-number-axioms',
          nameBn: 'বাস্তব সংখ্যার শ্রেণিবিভাগ, স্বীকার্য ও মৌলিক ধর্ম',
          nameEn: 'Real Number Classification, Axioms and Properties',
        },
        {
          sortOrder: 2,
          slug: 'intervals-number-line-representation',
          nameBn: 'ব্যবধি ও সংখ্যারেখায় প্রকাশ',
          nameEn: 'Intervals and Number Line Representation',
        },
        {
          sortOrder: 3,
          slug: 'upper-lower-bounds-supremum-infimum',
          nameBn: 'ঊর্ধ্বসীমা, নিম্নসীমা, সুপ্রিমাম ও ইনফিমাম',
          nameEn: 'Upper-Lower Bounds, Supremum and Infimum',
        },
        {
          sortOrder: 4,
          slug: 'absolute-value-properties-equations',
          nameBn: 'পরমমানের ধর্ম ও পরমমান সমীকরণ',
          nameEn: 'Absolute Value Properties and Equations',
        },
        {
          sortOrder: 5,
          slug: 'absolute-value-inequalities',
          nameBn: 'পরমমান চিহ্নযুক্ত অসমতা সমাধান',
          nameEn: 'Solving Absolute Value Inequalities',
        },
        {
          sortOrder: 6,
          slug: 'linear-quadratic-rational-inequalities',
          nameBn: 'রৈখিক, দ্বিঘাত ও ভগ্নাংশ অসমতা সমাধান',
          nameEn: 'Linear, Quadratic and Rational Inequalities',
        },
        {
          sortOrder: 7,
          slug: 'mean-inequalities-am-gm',
          nameBn: 'গাণিতিক গড় ও জ্যামিতিক গড় অসমতা',
          nameEn: 'Arithmetic and Geometric Mean Inequalities',
        },
      ],
      2: [
        {
          sortOrder: 1,
          slug: 'fundamentals-linear-programming',
          nameBn: 'যোগাশ্রয়ী প্রোগ্রামের মৌলিক ধারণা ও উপাদান',
          nameEn: 'Fundamentals and Components of Linear Programming',
        },
        {
          sortOrder: 2,
          slug: 'mathematical-model-formulation',
          nameBn: 'বাস্তব সমস্যা থেকে গাণিতিক মডেল গঠন',
          nameEn: 'Mathematical Model Formulation',
        },
        {
          sortOrder: 3,
          slug: 'two-variable-inequality-graphs',
          nameBn: 'দুই চলকবিশিষ্ট রৈখিক অসমতার লেখচিত্র',
          nameEn: 'Graphs of Two-Variable Linear Inequalities',
        },
        {
          sortOrder: 4,
          slug: 'feasible-region-corner-points',
          nameBn: 'অনুকূল বা সম্ভাব্য অঞ্চল ও কৌণিক বিন্দু',
          nameEn: 'Feasible Region and Corner Points',
        },
        {
          sortOrder: 5,
          slug: 'optimal-value-maximization-minimization',
          nameBn: 'অভিষ্ট ফাংশনের সর্বোচ্চ ও সর্বনিম্ন মান নির্ণয়',
          nameEn: 'Optimal Value: Maximization and Minimization',
        },
        {
          sortOrder: 6,
          slug: 'special-cases-lp-solutions',
          nameBn: 'যোগাশ্রয়ী প্রোগ্রামের বিশেষ ক্ষেত্র',
          nameEn: 'Special Cases of Linear Programming Solutions',
        },
      ],
      3: [
        {
          sortOrder: 1,
          slug: 'fundamentals-imaginary-unit-powers',
          nameBn: 'জটিল সংখ্যার মৌলিক ধারণা ও i-এর ঘাত',
          nameEn: 'Fundamentals of Complex Numbers and Powers of i',
        },
        {
          sortOrder: 2,
          slug: 'arithmetic-conjugate-complex-numbers',
          nameBn: 'জটিল সংখ্যার গাণিতিক প্রক্রিয়া ও অনুবন্ধী',
          nameEn: 'Arithmetic Operations and Complex Conjugates',
        },
        {
          sortOrder: 3,
          slug: 'modulus-properties',
          nameBn: 'জটিল সংখ্যার মডুলাস ও ধর্ম',
          nameEn: 'Modulus of Complex Numbers and Properties',
        },
        {
          sortOrder: 4,
          slug: 'argument-principal-value',
          nameBn: 'জটিল সংখ্যার আর্গুমেন্ট ও মুখ্য আর্গুমেন্ট',
          nameEn: 'Argument and Principal Argument',
        },
        {
          sortOrder: 5,
          slug: 'polar-euler-form-de-moivre',
          nameBn: 'পোলার আকার, অয়লার রূপ ও ডি-ময়ভারের উপপাদ্য',
          nameEn: 'Polar Form, Euler Form and De Moivre Theorem',
        },
        {
          sortOrder: 6,
          slug: 'square-root-complex-numbers',
          nameBn: 'জটিল সংখ্যার বর্গমূল নির্ণয়',
          nameEn: 'Square Root of Complex Numbers',
        },
        {
          sortOrder: 7,
          slug: 'cube-roots-of-unity-omega',
          nameBn: 'এককের ঘনমূল (ω) ও তার ধর্মাবলি',
          nameEn: 'Cube Roots of Unity and Properties',
        },
        {
          sortOrder: 8,
          slug: 'higher-roots-complex-equations',
          nameBn: 'এককের চতুর্থমূল, ষষ্ঠমূল ও জটিল সমীকরণ',
          nameEn: 'Higher Roots of Unity and Complex Equations',
        },
        {
          sortOrder: 9,
          slug: 'argand-diagram-locus-geometry',
          nameBn: 'আর্গান্ড চিত্র ও জটিল সংখ্যার সঞ্চারপথ',
          nameEn: 'Argand Diagram and Locus in Complex Plane',
        },
      ],
      4: [
        {
          sortOrder: 1,
          slug: 'fundamentals-polynomials-factor-theorem',
          nameBn: 'বহুপদীর মৌলিক ধারণা, ভাগশেষ ও উৎপাদক উপপাদ্য',
          nameEn: 'Fundamentals of Polynomials, Remainder and Factor Theorems',
        },
        {
          sortOrder: 2,
          slug: 'quadratic-formula-solving',
          nameBn: 'দ্বিঘাত সমীকরণের সমাধান ও প্রমিত রূপ',
          nameEn: 'Solving Quadratic Equations and Standard Form',
        },
        {
          sortOrder: 3,
          slug: 'discriminant-nature-of-roots',
          nameBn: 'নিশ্চায়ক ও দ্বিঘাত সমীকরণের মূলের প্রকৃতি',
          nameEn: 'Discriminant and Nature of Roots',
        },
        {
          sortOrder: 4,
          slug: 'conjugate-irrational-complex-roots',
          nameBn: 'অনুবন্ধী অমূলদ ও জটিল মূল-সংক্রান্ত সমস্যা',
          nameEn: 'Conjugate Irrational and Complex Roots',
        },
        {
          sortOrder: 5,
          slug: 'quadratic-roots-coefficients-symmetric',
          nameBn: 'দ্বিঘাত সমীকরণের মূল-সহগ সম্পর্ক ও প্রতিসম রাশি',
          nameEn: 'Quadratic Root-Coefficient Relations and Symmetric Functions',
        },
        {
          sortOrder: 6,
          slug: 'forming-new-quadratic-equations',
          nameBn: 'প্রদত্ত মূল থেকে নতুন দ্বিঘাত সমীকরণ গঠন',
          nameEn: 'Forming New Quadratic Equations from Roots',
        },
        {
          sortOrder: 7,
          slug: 'common-root-condition',
          nameBn: 'দুটি দ্বিঘাত সমীকরণের সাধারণ মূল থাকার শর্ত',
          nameEn: 'Common Root Condition for Quadratic Equations',
        },
        {
          sortOrder: 8,
          slug: 'cubic-higher-degree-vieta',
          nameBn: 'ত্রিঘাত ও উচ্চঘাত সমীকরণের মূল-সহগ সম্পর্ক',
          nameEn: 'Cubic and Higher-Degree Vieta Relations',
        },
        {
          sortOrder: 9,
          slug: 'roots-in-progression-solving-cubic',
          nameBn: 'প্রগমনে মূল এবং ত্রিঘাত সমীকরণ সমাধান',
          nameEn: 'Roots in Progression and Solving Cubic Equations',
        },
      ],
      5: [
        {
          sortOrder: 1,
          slug: 'fundamentals-pascal-binomial-expansion',
          nameBn: 'দ্বিপদী উপপাদ্যের মৌলিক ধারণা ও প্যাসকেলের ত্রিভুজ',
          nameEn: 'Fundamentals of Binomial Theorem and Pascal Triangle',
        },
        {
          sortOrder: 2,
          slug: 'general-term-rth-term',
          nameBn: 'দ্বিপদী বিস্তৃতির সাধারণ পদ ও নির্দিষ্ট পদ নির্ণয়',
          nameEn: 'General Term and Specific Term in Expansion',
        },
        {
          sortOrder: 3,
          slug: 'coefficient-of-specific-power',
          nameBn: 'বিস্তৃতিতে নির্দিষ্ট ঘাতের সহগ নির্ণয়',
          nameEn: 'Finding Coefficient of a Specific Power',
        },
        {
          sortOrder: 4,
          slug: 'term-independent-of-x',
          nameBn: 'x-বর্জিত বা ধ্রুবক পদ নির্ণয়',
          nameEn: 'Finding Term Independent of x',
        },
        {
          sortOrder: 5,
          slug: 'middle-term-binomial-expansion',
          nameBn: 'দ্বিপদী বিস্তৃতির মধ্যপদ নির্ণয়',
          nameEn: 'Middle Term of Binomial Expansion',
        },
        {
          sortOrder: 6,
          slug: 'binomial-coefficients-sum-identities',
          nameBn: 'দ্বিপদী সহগের সমষ্টি, অনুপাত ও সমীকরণ',
          nameEn: 'Sum, Ratio and Equations of Binomial Coefficients',
        },
        {
          sortOrder: 7,
          slug: 'negative-fractional-index-expansion',
          nameBn: 'ঋণাত্মক ও ভগ্নাংশ সূচকের দ্বিপদী বিস্তৃতি',
          nameEn: 'Binomial Expansion for Negative and Fractional Indices',
        },
        {
          sortOrder: 8,
          slug: 'convergence-validity-partial-fractions',
          nameBn: 'বিস্তৃতির বৈধতার শর্ত ও আংশিক ভগ্নাংশভিত্তিক বিস্তৃতি',
          nameEn: 'Validity Condition and Partial-Fraction Expansions',
        },
      ],
      6: [
        {
          sortOrder: 1,
          slug: 'fundamentals-conics-eccentricity',
          nameBn: 'কণিকের মৌলিক ধারণা ও উৎকেন্দ্রিকতা',
          nameEn: 'Fundamentals of Conics & Eccentricity',
        },
        {
          sortOrder: 2,
          slug: 'parabola-standard-elements',
          nameBn: 'পরাবৃত্তের আদর্শ সমীকরণ ও উপাদান',
          nameEn: 'Parabola Standard Form & Elements',
        },
        {
          sortOrder: 3,
          slug: 'parabola-shifted-vertex-general',
          nameBn: 'স্থানান্তরিত শীর্ষের পরাবৃত্ত ও সমীকরণ গঠন',
          nameEn: 'Shifted Parabola & Equation Formation',
        },
        {
          sortOrder: 4,
          slug: 'parabola-parametric-tangent-distance',
          nameBn: 'পরাবৃত্তের স্পর্শক, প্যারামেট্রিক ও উপকেন্দ্রিক দূরত্ব',
          nameEn: 'Parabola Tangent, Parametric & Focal Distance',
        },
        {
          sortOrder: 5,
          slug: 'ellipse-standard-eccentricity',
          nameBn: 'উপবৃত্তের আদর্শ সমীকরণ, উপাদান ও উৎকেন্দ্রিকতা',
          nameEn: 'Ellipse Standard Form & Eccentricity',
        },
        {
          sortOrder: 6,
          slug: 'ellipse-shifted-center-equation',
          nameBn: 'স্থানান্তরিত কেন্দ্রের উপবৃত্ত ও সমীকরণ গঠন',
          nameEn: 'Shifted Ellipse & Equation Formation',
        },
        {
          sortOrder: 7,
          slug: 'ellipse-parametric-tangent-auxiliary',
          nameBn: 'উপবৃত্তের প্যারামেট্রিক সমীকরণ ও স্পর্শক',
          nameEn: 'Ellipse Parametric Form & Tangent',
        },
        {
          sortOrder: 8,
          slug: 'hyperbola-standard-eccentricity',
          nameBn: 'অধিবৃত্তের আদর্শ সমীকরণ, উপাদান ও উৎকেন্দ্রিকতা',
          nameEn: 'Hyperbola Standard Form & Eccentricity',
        },
        {
          sortOrder: 9,
          slug: 'hyperbola-shifted-center-equation',
          nameBn: 'স্থানান্তরিত কেন্দ্রের অধিবৃত্ত ও সমীকরণ গঠন',
          nameEn: 'Shifted Hyperbola & Equation Formation',
        },
        {
          sortOrder: 10,
          slug: 'hyperbola-asymptotes-rectangular',
          nameBn: 'অধিবৃত্তের অসীমতট, আয়তাকার অধিবৃত্ত ও স্পর্শক',
          nameEn: 'Asymptotes, Rectangular Hyperbola & Tangent',
        },
      ],
      7: [
        {
          sortOrder: 1,
          slug: 'fundamentals-inverse-trig-principal',
          nameBn: 'বিপরীত ত্রিকোণমিতিক ফাংশনের ডোমেন, রেঞ্জ ও মুখ্যমান',
          nameEn: 'Inverse Trig Domain, Range & Principal Value',
        },
        {
          sortOrder: 2,
          slug: 'inverse-trig-complementary-conversion',
          nameBn: 'পূরক, বিপরীত ও ত্রিভুজ রূপান্তর অভেদ',
          nameEn: 'Complementary & Triangle Conversion Identities',
        },
        {
          sortOrder: 3,
          slug: 'inverse-trig-nested-evaluation',
          nameBn: 'মিশ্র ত্রিকোণমিতিক ও বিপরীত ফাংশনের মান নির্ণয়',
          nameEn: 'Nested Trig-of-Inverse Evaluation',
        },
        {
          sortOrder: 4,
          slug: 'inverse-trig-sum-difference-double',
          nameBn: 'বিপরীত বৃত্তীয় ফাংশনের যোগ, বিয়োগ ও দ্বিগুণ কোণ',
          nameEn: 'Inverse Trig Sum, Difference & Double Angle',
        },
        {
          sortOrder: 5,
          slug: 'inverse-trig-equations-solving',
          nameBn: 'বিপরীত ত্রিকোণমিতিক সমীকরণ সমাধান',
          nameEn: 'Solving Inverse Trigonometric Equations',
        },
        {
          sortOrder: 6,
          slug: 'trig-equations-basic-general-solution',
          nameBn: 'মৌলিক ত্রিকোণমিতিক সমীকরণের সাধারণ সমাধান',
          nameEn: 'Basic Trig Equations & General Solutions',
        },
        {
          sortOrder: 7,
          slug: 'trig-equations-linear-acos-bsin',
          nameBn: 'a cosθ + b sinθ = c আকারের সমীকরণ',
          nameEn: 'Linear a cosθ + b sinθ = c Equations',
        },
        {
          sortOrder: 8,
          slug: 'trig-equations-factoring-interval',
          nameBn: 'উৎপাদকে বিশ্লেষণ ও নির্দিষ্ট ব্যবধিতে সমাধান',
          nameEn: 'Factorable Trig Equations & Interval Solutions',
        },
      ],
      8: [
        {
          sortOrder: 1,
          slug: 'fundamentals-statics-forces-equilibrium',
          nameBn: 'স্থিতিবিদ্যা ও বলের মৌলিক ধারণা',
          nameEn: 'Fundamentals of Statics & Equilibrium',
        },
        {
          sortOrder: 2,
          slug: 'parallelogram-law-two-forces-resultant',
          nameBn: 'সামান্তরিক সূত্র ও দুই বলের লব্ধি',
          nameEn: 'Parallelogram Law & Resultant of Two Forces',
        },
        {
          sortOrder: 3,
          slug: 'resolution-components-of-forces',
          nameBn: 'বলের বিভাজন ও লম্বাংশ উপপাদ্য',
          nameEn: 'Resolution of Forces & Component Theorem',
        },
        {
          sortOrder: 4,
          slug: 'lamis-theorem-three-forces-equilibrium',
          nameBn: 'লামির উপপাদ্য ও তিনটি বলের সাম্যাবস্থা',
          nameEn: "Lami's Theorem & Three-Force Equilibrium",
        },
        {
          sortOrder: 5,
          slug: 'like-unlike-parallel-forces-resultant',
          nameBn: 'সদৃশ ও বিসদৃশ সমান্তরাল বলের লব্ধি',
          nameEn: 'Like & Unlike Parallel Forces Resultant',
        },
        {
          sortOrder: 6,
          slug: 'moments-varignons-theorem',
          nameBn: 'বলের ভ্রামক ও ভ্যারিগনের উপপাদ্য',
          nameEn: "Moments of Forces & Varignon's Theorem",
        },
        {
          sortOrder: 7,
          slug: 'couples-properties-equilibrium',
          nameBn: 'যুগল, যুগলের ভ্রামক ও সমতুল্যতা',
          nameEn: 'Couples, Moment of a Couple & Equilibrium',
        },
        {
          sortOrder: 8,
          slug: 'rigid-body-beam-ladder-equilibrium',
          nameBn: 'দৃঢ় বস্তু, তক্তা ও দণ্ডের সাম্যাবস্থা',
          nameEn: 'Equilibrium of Beams, Rods & Rigid Bodies',
        },
      ],
      9: [
        {
          sortOrder: 1,
          slug: 'fundamentals-kinematics-graphs',
          nameBn: 'গতিবিদ্যার মৌলিক ধারণা ও লেখচিত্র',
          nameEn: 'Fundamentals of Kinematics & Motion Graphs',
        },
        {
          sortOrder: 2,
          slug: 'rectilinear-uniform-acceleration',
          nameBn: 'সমত্বরণে সরলরৈখিক গতির সমীকরণ',
          nameEn: 'Rectilinear Motion with Uniform Acceleration',
        },
        {
          sortOrder: 3,
          slug: 'multi-stage-motion-catchup-problems',
          nameBn: 'পর্যায়ক্রমিক গতি, মন্দন ও মিলিত হওয়ার সমস্যা',
          nameEn: 'Multi-Stage Motion, Retardation & Catch-Up',
        },
        {
          sortOrder: 4,
          slug: 'relative-velocity-rain-boat-river',
          nameBn: 'আপেক্ষিক বেগ, বৃষ্টি-ছাতা ও নদী-নৌকা',
          nameEn: 'Relative Velocity, Rain-Umbrella & River-Boat',
        },
        {
          sortOrder: 5,
          slug: 'vertical-motion-under-gravity',
          nameBn: 'অভিকর্ষের অধীনে উল্লম্ব খাড়া গতি',
          nameEn: 'Vertical Motion Under Gravity',
        },
        {
          sortOrder: 6,
          slug: 'projectile-fundamentals-trajectory',
          nameBn: 'প্রাসের মৌলিক ধারণা ও সঞ্চারপথের সমীকরণ',
          nameEn: 'Projectile Motion & Trajectory Equation',
        },
        {
          sortOrder: 7,
          slug: 'projectile-height-time-range',
          nameBn: 'প্রাসের সর্বাধিক উচ্চতা, বিচরণকাল ও পাল্লা',
          nameEn: 'Projectile Max Height, Flight Time & Range',
        },
        {
          sortOrder: 8,
          slug: 'projectile-complementary-angles-target',
          nameBn: 'একই পাল্লার দুটি কোণ ও লক্ষ্যবস্তু ভেদ',
          nameEn: 'Complementary Angles & Target-Hit Problems',
        },
        {
          sortOrder: 9,
          slug: 'horizontal-oblique-projection-height',
          nameBn: 'নির্দিষ্ট উচ্চতা হতে আনুভূমিক ও তির্যক নিক্ষেপ',
          nameEn: 'Projection from an Elevated Height',
        },
      ],
      10: [
        {
          sortOrder: 1,
          slug: 'fundamentals-dispersion-range-quartile',
          nameBn: 'বিস্তার পরিমাপ, পরিসর ও চতুর্থক ব্যবধান',
          nameEn: 'Fundamentals of Dispersion, Range & Quartile',
        },
        {
          sortOrder: 2,
          slug: 'variance-standard-deviation',
          nameBn: 'ভেদাঙ্ক ও পরিমিত ব্যবধান নির্ণয়',
          nameEn: 'Variance & Standard Deviation',
        },
        {
          sortOrder: 3,
          slug: 'combined-variance-cv-consistency',
          nameBn: 'সম্মিলিত পরিমিত ব্যবধান ও বিভেদাঙ্ক',
          nameEn: 'Combined Variance & Coefficient of Variation',
        },
        {
          sortOrder: 4,
          slug: 'fundamentals-probability-sample-space',
          nameBn: 'সম্ভাবনার মৌলিক ধারণা, নমুনাক্ষেত্র ও ঘটনা',
          nameEn: 'Fundamentals of Probability & Sample Space',
        },
        {
          sortOrder: 5,
          slug: 'addition-law-mutually-exclusive',
          nameBn: 'সম্ভাবনার যোগসূত্র ও বর্জনশীল ঘটনা',
          nameEn: 'Addition Law & Mutually Exclusive Events',
        },
        {
          sortOrder: 6,
          slug: 'multiplication-law-independent-events',
          nameBn: 'সম্ভাবনার গুণনসূত্র ও স্বাধীন ঘটনা',
          nameEn: 'Multiplication Law & Independent Events',
        },
        {
          sortOrder: 7,
          slug: 'conditional-probability-bayes-theorem',
          nameBn: 'শর্তাধীন সম্ভাবনা ও বেইজের উপপাদ্য',
          nameEn: "Conditional Probability & Bayes' Theorem",
        },
        {
          sortOrder: 8,
          slug: 'probability-using-combinatorics',
          nameBn: 'বিন্যাস ও সমাবেশের সাহায্যে সম্ভাবনা',
          nameEn: 'Probability Using Permutations & Combinations',
        },
      ],
    },
  },
};

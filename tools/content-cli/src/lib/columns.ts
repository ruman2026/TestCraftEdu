/** Spreadsheet columns (docs/QUESTION_DATA_FORMAT.md §5). Row 1 of a tab = `key`, row 2 = Bengali label. */
export interface Column {
  key: string;
  bn: string;
  /** Dropdown values (static) or the name of a dynamic list built from the structure file. */
  list?: readonly string[] | 'subject' | 'paper' | 'body' | 'syllabus_variant';
  width?: number;
}

const YN = ['yes', 'no'] as const;
export const EXAM_KINDS = [
  'HSC_BOARD',
  'SSC_BOARD',
  'ADMISSION',
  'TEST_EXAM',
  'MODEL_TEST',
  'OTHER',
] as const;
export const KEY_SOURCES = ['BOOK_KEY', 'BOARD_OFFICIAL', 'TEAM', 'NONE'] as const;
export const VARIANT_TYPES = [
  'EXACT_REPEAT',
  'REWORDED',
  'OPTIONS_CHANGED',
  'NUMBERS_CHANGED',
  'CONCEPT_SAME',
] as const;
export const MCQ_FORMAT_LABELS = ['সাধারণ', 'বহুপদী'] as const;
export const CQ_LABEL_CHARS = ['ক', 'খ', 'গ', 'ঘ'] as const;
export const COGNITIVE = ['KNOWLEDGE', 'COMPREHENSION', 'APPLICATION', 'HIGHER_ABILITY'] as const;

const appearance: Column[] = [
  { key: 'board', bn: 'বোর্ড', list: 'body' },
  { key: 'year', bn: 'সাল' },
  { key: 'exam_kind', bn: 'পরীক্ষার ধরন', list: EXAM_KINDS },
  { key: 'section', bn: 'অংশ', list: ['MCQ', 'CQ', 'COMBINED'] },
  { key: 'set', bn: 'সেট' },
  { key: 'q_no', bn: 'প্রশ্ন নং' },
  { key: 'syllabus_variant', bn: 'সিলেবাস', list: 'syllabus_variant' },
];
const mapping: Column[] = [
  { key: 'subject', bn: 'বিষয়', list: 'subject' },
  { key: 'paper', bn: 'পত্র', list: 'paper' },
  { key: 'chapter', bn: 'অধ্যায়' },
  { key: 'topic', bn: 'টপিক' },
];

export const MCQ_COLUMNS: Column[] = [
  { key: 'import_key', bn: 'ইমপোর্ট কী' },
  ...appearance,
  ...mapping,
  { key: 'stem', bn: 'প্রশ্ন', width: 50 },
  { key: 'opt1', bn: 'ক' },
  { key: 'opt2', bn: 'খ' },
  { key: 'opt3', bn: 'গ' },
  { key: 'opt4', bn: 'ঘ' },
  { key: 'opt5', bn: 'ঙ (ঐচ্ছিক)' },
  { key: 'opt6', bn: 'চ (ঐচ্ছিক)' },
  { key: 'mcq_format', bn: 'ধরন', list: MCQ_FORMAT_LABELS },
  { key: 'stimulus_key', bn: 'উদ্দীপক কী' },
  { key: 'stimulus_order', bn: 'উদ্দীপক ক্রম' },
  { key: 'exam_only', bn: 'শুধু পরীক্ষা', list: YN },
  { key: 'key', bn: 'উত্তর (ক/খ/গ/ঘ বা ১–৪)', list: ['ক', 'খ', 'গ', 'ঘ', '1', '2', '3', '4'] },
  { key: 'key_source', bn: 'উত্তরের উৎস', list: KEY_SOURCES },
  { key: 'difficulty', bn: 'কাঠিন্য', list: ['EASY', 'MEDIUM', 'HARD'] },
  { key: 'explanation_concept', bn: 'ধারণা' },
  { key: 'explanation_reasoning', bn: 'যুক্তি' },
  { key: 'misconception', bn: 'ভুল ধারণা' },
  { key: 'note1', bn: 'ক-এর নোট' },
  { key: 'note2', bn: 'খ-এর নোট' },
  { key: 'note3', bn: 'গ-এর নোট' },
  { key: 'note4', bn: 'ঘ-এর নোট' },
  { key: 'source_ref', bn: 'সূত্র' },
  { key: 'family_key', bn: 'ফ্যামিলি কী' },
  { key: 'variant_type', bn: 'ভ্যারিয়েন্ট', list: VARIANT_TYPES },
  { key: 'image_files', bn: 'ছবি (; দিয়ে আলাদা)' },
  { key: 'image_alt_bn', bn: 'ছবির বিবরণ (; দিয়ে আলাদা)' },
  { key: 'checked_by', bn: 'যাচাইকারী' },
];

export const CQ_COLUMNS: Column[] = [
  { key: 'import_key', bn: 'ইমপোর্ট কী' },
  ...appearance,
  ...mapping,
  { key: 'stem', bn: 'উদ্দীপক (প্রথম সারিতে)', width: 50 },
  { key: 'sub_label', bn: 'ক/খ/গ/ঘ', list: CQ_LABEL_CHARS },
  { key: 'sub_prompt', bn: 'প্রশ্ন', width: 50 },
  { key: 'sub_marks', bn: 'নম্বর' },
  { key: 'sub_cognitive', bn: 'জ্ঞানস্তর', list: COGNITIVE },
  { key: 'sub_answer', bn: 'উত্তর', width: 50 },
  { key: 'sub_answer_source_ref', bn: 'সূত্র' },
  { key: 'difficulty', bn: 'কাঠিন্য', list: ['EASY', 'MEDIUM', 'HARD'] },
  { key: 'image_files', bn: 'ছবি (; দিয়ে আলাদা)' },
  { key: 'image_alt_bn', bn: 'ছবির বিবরণ (; দিয়ে আলাদা)' },
  { key: 'checked_by', bn: 'যাচাইকারী' },
];

export const STIMULUS_COLUMNS: Column[] = [
  { key: 'stimulus_key', bn: 'উদ্দীপক কী' },
  { key: 'title_bn', bn: 'শিরোনাম' },
  { key: 'body', bn: 'উদ্দীপক', width: 60 },
  { key: 'image_files', bn: 'ছবি (; দিয়ে আলাদা)' },
  { key: 'image_alt_bn', bn: 'ছবির বিবরণ (; দিয়ে আলাদা)' },
];

export const TABS = { mcq: 'MCQ', cq: 'CQ', stimuli: 'stimuli' } as const;
export const TAB_COLUMNS = { mcq: MCQ_COLUMNS, cq: CQ_COLUMNS, stimuli: STIMULUS_COLUMNS } as const;

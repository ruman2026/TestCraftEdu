import type { ImportBatchDTO, ImportRowDetailDTO, RollbackPreviewDTO } from '@/dto/admin/imports';

/**
 * Gate 1 mock data for ADM-04 to ADM-06, OV-04, OV-05 (UI_PAGE_INVENTORY preview mock data).
 * Nothing here is verified academic content: the stems are placeholders shaped like real rows.
 */

/** ADM-04: golden-dataset-v1.zip, 50 records: CREATE 48, HELD_DUPLICATE 1, ERROR 1. */
export const WIZARD_FILE = { name: 'golden-dataset-v1.zip', sizeLabel: '1.8 MB' };
export const WIZARD_COUNTS = {
  total: 50,
  byAction: { CREATE: 48, HELD_DUPLICATE: 1, ERROR: 1 },
} as const;

const KATEX_ROW: ImportRowDetailDTO = {
  id: 'row-14',
  position: 14,
  importKey: 'golden-v1:phy:q014',
  action: 'ERROR',
  decision: null,
  questionCode: null,
  messages: [
    {
      level: 'ERROR',
      code: 'KATEX_PARSE',
      message: 'প্রশ্ন ১৪: সূত্রে বন্ধনী মেলেনি',
      field: 'stem',
    },
  ],
  stemText: 'একটি বস্তুর বেগ v = u + at হলে, ত্বরণ ${a = \\frac{v - u}{t}$ — এখানে a এর মান কত?',
  optionTexts: ['১ m/s²', '২ m/s²', '৫ m/s²', '১০ m/s²'],
  heldAgainst: null,
};

const HELD_ROW: ImportRowDetailDTO = {
  id: 'row-27',
  position: 27,
  importKey: 'golden-v1:phy:q027',
  action: 'HELD_DUPLICATE',
  decision: null,
  questionCode: null,
  messages: [
    {
      level: 'WARNING',
      code: 'DUPLICATE_HELD',
      message: 'আগের একটা প্রশ্নের সাথে প্রায় হুবহু মিলে গেছে',
    },
  ],
  stemText: 'নিউটনের দ্বিতীয় সূত্র অনুযায়ী বল কিসের সমানুপাতিক?',
  optionTexts: ['ভরবেগের পরিবর্তনের হার', 'বেগের বর্গ', 'সরণ', 'কাজ'],
  heldAgainst: {
    publicCode: 'Q7K2M9P',
    stemText: 'নিউটনের ২য় সূত্র অনুসারে বল কিসের সমানুপাতিক?',
  },
};

export const WIZARD_ROWS: ImportRowDetailDTO[] = [KATEX_ROW, HELD_ROW];
export const WIZARD_ROWS_DECIDED: ImportRowDetailDTO[] = [
  KATEX_ROW,
  { ...HELD_ROW, decision: 'SAME_ADD_APPEARANCE' },
];

/** The 50 rows were fine except the two above: a clean file for the "nothing to look at" case. */
export const WIZARD_COUNTS_CLEAN = { total: 48, byAction: { CREATE: 48 } } as const;

export const WIZARD_FILE_ERRORS = [
  {
    code: 'SCHEMA_VERSION',
    message: 'ফাইলের ফরম্যাটের সংস্করণ এই সিস্টেম নেয় না। ফরম্যাট সংস্করণ ১.০ লাগবে।',
  },
];
export const WIZARD_FILE_ERRORS_EN = [
  {
    code: 'SCHEMA_VERSION',
    message: 'This file format version is not supported. Format version 1.0 is needed.',
  },
];

/** ADM-05. */
export const HISTORY_BATCHES: ImportBatchDTO[] = [
  {
    id: 'b-2026-12-21',
    fileName: 'chemistry2-batch-2026-12-21.json',
    mode: 'UPSERT',
    status: 'PARTIAL',
    counts: { total: 12, byAction: { CREATE: 9, NEW_VERSION: 2, ERROR: 1 } },
    createdByName: 'রুমান আহমেদ',
    createdAt: '2026-12-21T04:10:00Z',
    committedAt: '2026-12-21T04:14:00Z',
  },
  {
    id: 'b-physics1',
    fileName: 'physics1-dhaka-2025.zip',
    mode: 'UPSERT',
    status: 'COMMITTED',
    counts: { total: 27, byAction: { CREATE: 25, NEW_VERSION: 2 } },
    createdByName: 'রুমান আহমেদ',
    createdAt: '2026-12-18T09:00:00Z',
    committedAt: '2026-12-18T09:06:00Z',
  },
  {
    id: 'b-golden',
    fileName: 'golden-dataset-v1.zip',
    mode: 'CREATE_ONLY',
    status: 'VALIDATED',
    counts: { total: 50, byAction: { CREATE: 48, HELD_DUPLICATE: 1, ERROR: 1 } },
    createdByName: 'রুমান আহমেদ',
    createdAt: '2026-12-17T11:30:00Z',
    committedAt: null,
  },
  {
    id: 'b-old',
    fileName: 'math1-test-run.json',
    mode: 'CREATE_ONLY',
    status: 'ROLLED_BACK',
    counts: { total: 8, byAction: { CREATE: 8 } },
    createdByName: 'রুমান আহমেদ',
    createdAt: '2026-12-10T07:00:00Z',
    committedAt: '2026-12-10T07:02:00Z',
  },
];

/** ADM-06: batch 2026-12-21, one error row at `options[2].text`. */
export const REPORT_BATCH: ImportBatchDTO = HISTORY_BATCHES[0]!;
export const REPORT_BATCH_CLEAN: ImportBatchDTO = {
  ...HISTORY_BATCHES[1]!,
};
export const REPORT_BATCH_ROLLED_BACK: ImportBatchDTO = {
  ...REPORT_BATCH,
  status: 'ROLLED_BACK',
};
export const REPORT_BATCH_COMMITTING: ImportBatchDTO = {
  ...REPORT_BATCH,
  status: 'COMMITTING',
  committedAt: null,
};

const row = (
  position: number,
  action: ImportRowDetailDTO['action'],
  code: string | null,
  extra: Partial<ImportRowDetailDTO> = {},
): ImportRowDetailDTO => ({
  id: `r-${position}`,
  position,
  importKey: `chem2-2026-12-21:q${String(position).padStart(3, '0')}`,
  action,
  decision: null,
  questionCode: code,
  messages: [],
  stemText: 'নিচের কোনটি ক্ষারীয় দ্রবণ?',
  optionTexts: ['HCl', 'NaOH', 'NaCl', 'H₂SO₄'],
  heldAgainst: null,
  ...extra,
});

export const REPORT_ROWS: ImportRowDetailDTO[] = [
  row(7, 'ERROR', null, {
    messages: [
      {
        level: 'ERROR',
        code: 'KATEX_PARSE',
        message: 'প্রশ্ন ৭: অপশন ৩ এর সূত্রে বন্ধনী মেলেনি',
        field: 'options[2].text',
      },
    ],
    optionTexts: ['HCl', 'NaOH', '$\\ce{H2SO4', 'NaCl'],
  }),
  row(1, 'CREATE', 'Q3F8T2K'),
  row(2, 'CREATE', 'Q9D4M6W'),
  row(3, 'NEW_VERSION', 'Q5H2R7C', {
    messages: [
      {
        level: 'WARNING',
        code: 'VERSION_NOT_CURRENT',
        message: 'প্রশ্নটা প্রকাশিত, তাই নতুন সংস্করণ আপাতত চালু হয়নি',
      },
    ],
  }),
  row(4, 'CREATE', 'Q2B7N4X'),
  row(5, 'NEW_VERSION', 'Q8V3J1Z'),
  row(6, 'CREATE', 'Q6C9P5L'),
  row(8, 'CREATE', 'Q4G1S8T'),
  row(9, 'CREATE', 'Q1M6D3R'),
  row(10, 'CREATE', 'Q7W2F9H'),
  row(11, 'CREATE', 'Q3T5K8B'),
  row(12, 'CREATE', 'Q9L4C2N'),
];

export const REPORT_COUNTS_CLEAN_ROWS: ImportRowDetailDTO[] = REPORT_ROWS.filter(
  (r) => r.action !== 'ERROR',
);

/** OV-05. */
export const ROLLBACK_PREVIEW: RollbackPreviewDTO = {
  deleteCount: 7,
  archiveCount: 2,
  versionCount: 2,
  untouchedCount: 0,
};
export const ROLLBACK_PREVIEW_ARCHIVE_ONLY: RollbackPreviewDTO = {
  deleteCount: 0,
  archiveCount: 9,
  versionCount: 2,
  untouchedCount: 1,
};

# QUESTION_DATA_FORMAT.md

Document version 1.0.1 · Import file format, schemaVersion **1.0** (the v1.0.1 additions below are optional fields, so files written for v1.0 still validate). Derived from PRD v1.0.1 sections D.3.8, E and F; the PRD is authoritative. The schema lives in code at `packages/content-format/schema/import-1.0.json` and is used by both the content CLI and the server.

## 1. Package layout

- **JSON only:** `records.json` (assets already in the media library, referenced by `sha256:`).
- **ZIP:** `records.json` + `assets/…` files referenced by `assets[].file`. Files exported by the content CLI contain both `assets/original/<name>` (the unchanged source file, kept as the record of truth) and `assets/web/<name>.webp` (the optimized derivative, §6). `assets[].file` points to the original; the CLI writes `assets[].webFile` and both sha256 values into `manifest.json`. SVGs have no WebP derivative: `assets/web/<name>.svg` is the sanitized, minified SVG.
- **`manifest.json`** (ZIP, written by the CLI): `{ "cliVersion", "katexVersion", "files": [{ "path", "sha256", "bytes", "width", "height", "derivedFrom" }] }`. The server re-hashes every file and rejects the package on any mismatch (`ASSET_HASH_MISMATCH`).

Limits: ZIP ≤ 20 MB uncompressed JSON + 200 MB assets; ≤ 5,000 records per file; each original image ≤ 2 MB.

## 2. Rich text rules (all text fields marked *rich*)

- Plain text with a constrained Markdown subset: paragraphs, line breaks, `**bold**`, `*italic*`, simple pipe tables, ordered/unordered lists.
- Math: inline `$…$`, display `$$…$$` (KaTeX, pinned version, `strict: "warn"`, macros from the allow-list in `content-format`).
- Chemistry: `\ce{…}` inside math or as inline text (mhchem).
- Images: `![alt text](asset:sha256:<64 hex>)` or `![alt text](asset:file:<path in zip>)`.
- No raw HTML. Any `<` that is not inside math is escaped.
- Text must be Unicode (NFC is applied on import). Bijoy/ANSI text is rejected (§4, `BIJOY_DETECTED`); math, numbers, units and symbols such as `×` are never treated as Bijoy.

### 2.1 Multiple-completion MCQs (বহুপদী সমাপ্তিসূচক)

Set `"mcqFormat": "MULTIPLE_COMPLETION"`. The stem contains the lead-in, then each statement on its own line numbered with lowercase Roman numerals `i.`, `ii.`, `iii.` (ASCII, followed by a full stop and a space), then the question line. Options are the combinations, written with the same numerals. The answer is still one `correctOption`; scoring is unchanged. The renderer lays the statements out as a list; the CLI warns (`MULTI_COMPLETION_FORMAT`) if `MULTIPLE_COMPLETION` is set but fewer than two numbered statement lines are found, or if statement lines are found in a `STANDARD` question.

```json
{
  "importKey": "dhaka-2023-phy1-mcq-07",
  "type": "MCQ", "language": "BN", "mcqFormat": "MULTIPLE_COMPLETION",
  "stem": "সরল ছন্দিত স্পন্দনের ক্ষেত্রে—\ni. ত্বরণ সরণের সমানুপাতিক\nii. সাম্যাবস্থানে বেগ সর্বোচ্চ\niii. প্রান্তীয় অবস্থানে গতিশক্তি সর্বোচ্চ\nনিচের কোনটি সঠিক?",
  "options": [ {"text": "i ও ii"}, {"text": "i ও iii"}, {"text": "ii ও iii"}, {"text": "i, ii ও iii"} ],
  "answer": { "correctOption": 1, "keySource": "BOOK_KEY" }
}
```

### 2.2 Passage / stimulus MCQs (উদ্দীপক-ভিত্তিক)

Shared stimuli are declared once in the top-level `stimuli` array and referenced from each member record:

- `stimuli[]`: `{ "stimulusKey", "body" (rich), "titleBn"?, "assets"? }`. `stimulusKey` follows the `importKey` pattern and is unique within the file (`STIMULUS_KEY_DUPLICATE`).
- Member record: `"stimulus": { "stimulusKey": "…", "order": 1 }`. `order` starts at 1 and is unique and gap-free within a stimulus (`STIMULUS_ORDER`). Only MCQ records may reference a stimulus. A stimulus with no member records is an error (`STIMULUS_UNUSED`); a reference to an undeclared key is an error (`STIMULUS_MISSING`).
- On import the server creates (or reuses, by `contentHash` of the normalized body + asset refs) one immutable `StimulusGroup` and sets `Question.stimulusGroupId/stimulusOrder` and `QuestionVersion.stimulusGroupId`. In UPSERT mode a changed stimulus body creates a new `StimulusGroup` and a new version of every member in the file (the stimulus `contentHash` is part of each member's `versionHash`).
- Exams, custom exams and Set A/B/C keep a stimulus block together and in `order`; the block moves as one unit (PRD G.2, H.4).

```json
{
  "schemaVersion": "1.0", "mode": "CREATE_ONLY",
  "stimuli": [
    { "stimulusKey": "rajshahi-2022-chem2-stim-03",
      "body": "নিচের বিক্রিয়াটি লক্ষ করো: $\\ce{N2 + 3H2 <=> 2NH3}$, $\\Delta H = -92\\ \\text{kJ}$" }
  ],
  "records": [
    { "importKey": "rajshahi-2022-chem2-mcq-11", "type": "MCQ", "language": "BN",
      "stimulus": { "stimulusKey": "rajshahi-2022-chem2-stim-03", "order": 1 },
      "stem": "চাপ বৃদ্ধি করলে সাম্যাবস্থা কোন দিকে সরবে?",
      "options": [ {"text": "সম্মুখ দিকে"}, {"text": "পশ্চাৎ দিকে"}, {"text": "সরবে না"}, {"text": "বলা যায় না"} ],
      "answer": { "correctOption": 1, "keySource": "BOOK_KEY" } },
    { "importKey": "rajshahi-2022-chem2-mcq-12", "type": "MCQ", "language": "BN",
      "stimulus": { "stimulusKey": "rajshahi-2022-chem2-stim-03", "order": 2 },
      "stem": "তাপমাত্রা বৃদ্ধি করলে $K_c$-এর মান—",
      "options": [ {"text": "বাড়বে"}, {"text": "কমবে"}, {"text": "অপরিবর্তিত থাকবে"}, {"text": "শূন্য হবে"} ],
      "answer": { "correctOption": 2, "keySource": "BOOK_KEY" } }
  ]
}
```

## 3. JSON Schema (draft 2020-12)

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://hsc.example/schema/import-1.0.json",
  "type": "object",
  "required": ["schemaVersion", "mode", "records"],
  "additionalProperties": false,
  "properties": {
    "schemaVersion": { "const": "1.0" },
    "batchLabel": { "type": "string", "maxLength": 200 },
    "mode": { "enum": ["CREATE_ONLY", "UPSERT"] },
    "stimuli": { "type": "array", "maxItems": 2000, "items": { "$ref": "#/$defs/stimulusDef" } },
    "cli": {
      "type": "object",
      "properties": {
        "version": { "type": "string" },
        "katexVersion": { "type": "string" },
        "promptVersion": { "type": "string" },
        "modelLabels": { "type": "array", "items": { "type": "string" } },
        "samplingSeed": { "type": "integer" }
      }
    },
    "records": {
      "type": "array", "minItems": 1, "maxItems": 5000,
      "items": { "oneOf": [ { "$ref": "#/$defs/mcq" }, { "$ref": "#/$defs/cq" } ] }
    }
  },
  "$defs": {
    "importKey": { "type": "string", "pattern": "^[a-z0-9][a-z0-9-]{4,78}[a-z0-9]$" },
    "rich": { "type": "string", "minLength": 1, "maxLength": 20000 },
    "origin": { "enum": ["HUMAN", "AI_DRAFTED", "AI_DRAFTED_HUMAN_EDITED"] },
    "common": {
      "type": "object",
      "required": ["importKey", "type", "language", "stem"],
      "properties": {
        "importKey": { "$ref": "#/$defs/importKey" },
        "language": { "enum": ["BN", "EN"] },
        "isSample": { "type": "boolean", "default": false },
        "examOnly": { "type": "boolean", "default": false },
        "publish": { "type": "boolean", "default": false },
        "stem": { "$ref": "#/$defs/rich" },
        "difficulty": { "enum": ["EASY", "MEDIUM", "HARD", null] },
        "mappings": { "type": "array", "maxItems": 5, "items": { "$ref": "#/$defs/mapping" } },
        "replaceMappings": { "type": "boolean", "default": false },
        "appearances": { "type": "array", "maxItems": 50, "items": { "$ref": "#/$defs/appearance" } },
        "family": { "$ref": "#/$defs/family" },
        "rights": { "$ref": "#/$defs/rights" },
        "triage": { "$ref": "#/$defs/triage" },
        "assets": { "type": "array", "items": { "$ref": "#/$defs/asset" } },
        "changeNote": { "type": ["string", "null"], "maxLength": 500 },
        "changeKind": { "enum": ["TYPO", "ANSWER_KEY_CORRECTION", "EXPLANATION", "FORMATTING", "OTHER", null] }
      }
    },
    "mcq": {
      "allOf": [ { "$ref": "#/$defs/common" } ],
      "type": "object",
      "required": ["type", "options", "answer"],
      "properties": {
        "type": { "const": "MCQ" },
        "mcqFormat": { "enum": ["STANDARD", "MULTIPLE_COMPLETION"], "default": "STANDARD" },
        "stimulus": {
          "type": ["object", "null"], "required": ["stimulusKey", "order"], "additionalProperties": false,
          "properties": {
            "stimulusKey": { "$ref": "#/$defs/importKey" },
            "order": { "type": "integer", "minimum": 1, "maximum": 20 }
          }
        },
        "options": {
          "type": "array", "minItems": 2, "maxItems": 6,
          "items": { "type": "object", "required": ["text"], "additionalProperties": false,
                     "properties": { "text": { "$ref": "#/$defs/rich" } } }
        },
        "answer": {
          "type": "object", "required": ["correctOption", "keySource"], "additionalProperties": false,
          "properties": {
            "correctOption": { "type": "integer", "minimum": 1, "maximum": 6 },
            "keySource": { "enum": ["BOOK_KEY", "BOARD_OFFICIAL", "TEAM", "NONE"] }
          }
        },
        "marks": { "type": "number", "minimum": 0, "default": 1 },
        "explanation": {
          "type": "object", "required": ["tier", "origin"], "additionalProperties": false,
          "properties": {
            "tier": { "enum": [1, 2] },
            "concept": { "$ref": "#/$defs/rich" },
            "reasoning": { "$ref": "#/$defs/rich" },
            "misconception": { "$ref": "#/$defs/rich" },
            "optionNotes": { "type": "array", "maxItems": 6, "items": { "type": ["string", "null"] } },
            "sourceRef": { "type": ["string", "null"], "maxLength": 300 },
            "origin": { "$ref": "#/$defs/origin" },
            "generator": { "type": ["string", "null"] },
            "styleGuideVersion": { "type": ["string", "null"] }
          }
        }
      }
    },
    "cq": {
      "allOf": [ { "$ref": "#/$defs/common" } ],
      "type": "object",
      "required": ["type", "subQuestions"],
      "properties": {
        "type": { "const": "CQ" },
        "subQuestions": {
          "type": "array", "minItems": 1, "maxItems": 4,
          "items": {
            "type": "object", "required": ["label", "prompt", "marks"], "additionalProperties": false,
            "properties": {
              "label": { "enum": ["KA", "KHA", "GA", "GHA"] },
              "prompt": { "$ref": "#/$defs/rich" },
              "marks": { "type": "number", "exclusiveMinimum": 0, "maximum": 10 },
              "cognitiveLevel": { "enum": ["KNOWLEDGE", "COMPREHENSION", "APPLICATION", "HIGHER_ABILITY", null] },
              "answer": {
                "type": "object", "required": ["text", "origin"], "additionalProperties": false,
                "properties": {
                  "text": { "$ref": "#/$defs/rich" },
                  "origin": { "$ref": "#/$defs/origin" },
                  "sourceRef": { "type": ["string", "null"] }
                }
              }
            }
          }
        }
      }
    },
    "mapping": {
      "type": "object", "required": ["subject", "paper", "chapter"], "additionalProperties": false,
      "properties": {
        "subject": { "type": "string", "pattern": "^[A-Z0-9_]{2,12}$" },
        "paper": { "type": "integer", "minimum": 0, "maximum": 4 },
        "chapter": { "type": "integer", "minimum": 1, "maximum": 60 },
        "topic": { "type": ["string", "null"], "pattern": "^[a-z0-9-]{2,60}$" },
        "primary": { "type": "boolean", "default": false }
      }
    },
    "stimulusDef": {
      "type": "object", "required": ["stimulusKey", "body"], "additionalProperties": false,
      "properties": {
        "stimulusKey": { "$ref": "#/$defs/importKey" },
        "titleBn": { "type": ["string", "null"], "maxLength": 200 },
        "body": { "$ref": "#/$defs/rich" },
        "assets": { "type": "array", "items": { "$ref": "#/$defs/asset" } }
      }
    },
    "appearance": {
      "type": "object",
      "required": ["body", "examKind", "year", "subject", "section", "questionNumber", "sortKey"],
      "additionalProperties": false,
      "if": { "properties": { "examKind": { "enum": ["HSC_BOARD", "SSC_BOARD"] } } },
      "then": { "properties": { "set": { "type": "null" } } },
      "properties": {
        "body": { "type": "string", "pattern": "^[A-Z0-9_]{2,12}$" },
        "examKind": { "enum": ["HSC_BOARD", "SSC_BOARD", "ADMISSION", "TEST_EXAM", "MODEL_TEST", "OTHER"] },
        "year": { "type": "integer", "minimum": 1990, "maximum": 2100 },
        "subject": { "type": "string" },
        "paper": { "type": ["integer", "null"] },
        "section": { "enum": ["MCQ", "CQ", "COMBINED"] },
        "set": { "type": ["string", "null"], "maxLength": 8, "$comment": "Must be null for HSC_BOARD/SSC_BOARD (one canonical board paper); put the printed set in citation" },
        "syllabusVariant": { "type": ["string", "null"], "pattern": "^[A-Z0-9_]{2,24}$", "$comment": "e.g. SHORT_2022; omitted/null = full syllabus" },
        "unit": { "type": ["string", "null"], "maxLength": 16 },
        "questionNumber": { "type": "string", "maxLength": 16 },
        "sortKey": { "type": "integer", "minimum": 1 },
        "marks": { "type": ["number", "null"] },
        "citation": { "type": ["string", "null"], "maxLength": 300 }
      }
    },
    "family": {
      "type": ["object", "null"], "required": ["familyKey", "variantType"], "additionalProperties": false,
      "properties": {
        "familyKey": { "type": "string", "pattern": "^[a-z0-9][a-z0-9-]{2,78}[a-z0-9]$" },
        "variantType": { "enum": ["EXACT_REPEAT", "REWORDED", "OPTIONS_CHANGED", "NUMBERS_CHANGED", "CONCEPT_SAME"] },
        "titleBn": { "type": ["string", "null"] }
      }
    },
    "rights": {
      "type": "object", "additionalProperties": false,
      "properties": {
        "rightsStatus": { "enum": ["UNKNOWN", "ORIGINAL", "OFFICIAL_EXAM_PAPER", "LICENSED", "TEACHER_OWNED", "THIRD_PARTY_UNLICENSED"] },
        "sourceType": { "enum": ["BOARD_PAPER", "UNIVERSITY_PAPER", "TEXTBOOK", "GUIDE_BOOK", "TEST_PAPER", "TEAM_ORIGINAL", "OTHER", null] },
        "sourceNote": { "type": ["string", "null"], "maxLength": 500 }
      }
    },
    "triage": {
      "type": "object", "required": ["status"], "additionalProperties": false,
      "properties": {
        "status": { "enum": ["GREEN", "YELLOW", "RED", "NOT_RUN"] },
        "codes": { "type": "array", "items": { "type": "string" } },
        "aiAnswer": { "type": ["integer", "null"] },
        "aiConfidence": { "enum": ["HIGH", "MEDIUM", "LOW", null] },
        "humanCheckedBy": { "type": ["string", "null"], "maxLength": 40 },
        "humanCheckedAt": { "type": ["string", "null"], "format": "date-time" }
      }
    },
    "asset": {
      "type": "object", "required": ["ref"], "additionalProperties": false,
      "properties": {
        "ref": { "type": "string", "pattern": "^(sha256:[0-9a-f]{64}|file:.+)$" },
        "file": { "type": "string" },
        "webFile": { "type": "string" },
        "altBn": { "type": "string" },
        "altEn": { "type": "string" }
      }
    }
  }
}
```

## 4. Server-side checks beyond the schema

| Check | Error code |
| --- | --- |
| `correctOption` ≤ number of options | `ANSWER_OUT_OF_RANGE` |
| No two options with identical normalized text | `OPTION_DUPLICATE` |
| Same `duplicateHash` (normalized stem + sorted options / CQ prompts) as another question's current version with a different import key | `HELD_DUPLICATE` (row held; importer chooses same / variant / different) |
| UPSERT: `versionHash` (all versioned fields, incl. answer key, explanations, `mcqFormat`, stimulus `contentHash`, asset hashes) equal to the current version | `SKIP_IDENTICAL` (info); otherwise `NEW_VERSION` |
| `mcqFormat` consistent with numbered statement lines (§2.1) | `MULTI_COMPLETION_FORMAT` (warning) |
| Stimulus keys unique, referenced, declared; orders gap-free; MCQ only (§2.2) | `STIMULUS_KEY_DUPLICATE`, `STIMULUS_MISSING`, `STIMULUS_UNUSED`, `STIMULUS_ORDER`, `STIMULUS_NOT_MCQ` |
| Board paper (`HSC_BOARD`/`SSC_BOARD`) appearance with non-null `set` | `BOARD_SET_NOT_ALLOWED` |
| `syllabusVariant` code exists | `UNKNOWN_SYLLABUS_VARIANT` |
| `examOnly: true` set by a non–Content Admin | `EXAM_ONLY_NOT_ALLOWED` |
| Package file hashes match `manifest.json` | `ASSET_HASH_MISMATCH` |
| `optionNotes` length equals options length when present | `OPTION_NOTES_LENGTH` |
| CQ labels unique and in order ক→ঘ | `CQ_LABEL_ORDER` |
| CQ total marks = sum of sub-question marks (warning if ≠ 10) | `CQ_MARKS` (warning) |
| Every rich field renders (KaTeX/mhchem) | `KATEX_PARSE`, `MHCHEM_PARSE` |
| Every `asset:` reference resolves | `ASSET_MISSING` |
| Codes resolve (subject, paper, chapter, topic, body) | `UNKNOWN_SUBJECT`, `UNKNOWN_CHAPTER`, … |
| Exam source exists or importer may create it | `EXAM_SOURCE_NOT_ALLOWED` |
| Appearance slot free | `APPEARANCE_SLOT_TAKEN` |
| Bijoy detection on Bengali-language fields, after removing math (`$…$`, `$$…$$`, `\ce{}`), numbers and ASCII units/symbols: error only when no U+0980–U+09FF characters remain **and** genuine Bijoy signatures appear (`‡ ˆ ¨ Š ¯ ©` inside words, tokens such as `Av`, `Ges`, `K‡i`, `nq`). `×` and other math symbols are not signatures. Pure math, numbers, units or English text are never flagged | `BIJOY_DETECTED` (error), `BIJOY_SUSPECTED` (warning, borderline) |
| Triage RED | `TRIAGE_RED` |
| `keySource = NONE` without `humanCheckedBy` | `UNCONFIRMED_AI_KEY` |
| UPSERT with different content and no `changeNote` | `CHANGE_NOTE_REQUIRED` |
| Type change on existing key | `TYPE_CHANGE_NOT_ALLOWED` |
| `publish: true` by a non–Content Admin | `PUBLISH_NOT_ALLOWED` |

## 5. Spreadsheet template (content team)

The CLI's `sheet2json` reads these columns (one row per MCQ). Column headers are in Bengali and English in the template; dropdowns enforce codes.

| Column | Maps to |
| --- | --- |
| import_key | importKey (CLI can generate from board/year/number columns) |
| board, year, exam_kind, section, set, q_no, syllabus_variant | appearances[0] (`set` left empty for board papers) |
| subject, paper, chapter, topic | mappings[0] (primary) |
| stem, opt1–opt4 (opt5, opt6 optional) | stem, options |
| mcq_format (সাধারণ / বহুপদী) | mcqFormat (`STANDARD` / `MULTIPLE_COMPLETION`) |
| stimulus_key, stimulus_order | stimulus (passage members) |
| exam_only | examOnly (Content Admin only) |
| key (ক/খ/গ/ঘ or 1–4), key_source | answer |
| difficulty | difficulty |
| explanation_concept, explanation_reasoning, misconception, note1–note4, source_ref | explanation |
| family_key, variant_type | family |
| image_files | assets |
| checked_by | triage.humanCheckedBy |

CQ template: one row per sub-question, grouped by `import_key`, with `stimulus` repeated or filled only on the first row.

Stimulus sheet (MCQ passages): a separate tab `stimuli` with columns `stimulus_key`, `title_bn`, `body`, `image_files`; `sheet2json` writes them to the top-level `stimuli` array.

## 6. Image optimization (content CLI export, PRD F.7)

| Source | Output |
| --- | --- |
| PNG / JPEG / WebP | `sharp` WebP derivative: width ≤ 800 px (never upscaled), aspect ratio kept, quality 82, metadata stripped. **Alpha preserved:** images with an alpha channel stay transparent (`sharp(...).webp({ quality: 82, alphaQuality: 100 })`); only images without alpha are encoded opaque. Never flatten onto white |
| SVG | Not rasterized. Sanitized (remove `<script>`, `on*` attributes, external `href`/`xlink:href`, `<foreignObject>`), then minified |
| Any | Original kept unchanged in `assets/original/` and uploaded to R2 as the source of record; the student site and PDFs use the derivative. Both sha256 values go into `manifest.json` |

Checks before export: width ≥ 300 px, original ≤ 2 MB, Bengali alt text present (`ALT_MISSING`). The Golden Dataset includes a transparent raster diagram to prove alpha is kept (PRD N.3).

## 7. How the server handles a file (as built, P1-S6)

- **Mode.** The wizard's choice ("শুধু নতুন প্রশ্ন" = `CREATE_ONLY`, "নতুন প্রশ্ন + বদলানো প্রশ্ন" = `UPSERT`) is stored on the batch and wins over the file's `mode` header, which is only the default.
- **ZIP.** `records.json` and `manifest.json` are read first, then every file under `assets/` is streamed, hashed and compared with `manifest.json` (path, sha256 and byte count). A file the manifest does not list, a listed file that is missing, or any difference is `ASSET_HASH_MISMATCH`; the package is rejected as a whole and nothing is stored. Other package errors: `PACKAGE_INVALID` (not a ZIP, unsafe file name, unknown image type, more than 6,000 entries), `RECORDS_MISSING`, `MANIFEST_MISSING` (assets present but no manifest), `ASSET_TOO_LARGE` (> 2 MB), `PACKAGE_TOO_LARGE` (records.json > 20 MB or assets > 200 MB). Sizes are counted from the bytes that actually come out of the archive, not from its headers.
- **References.** On upload `asset:file:<path>` in text and `file:<path>` in `assets[].ref` are rewritten to the `sha256:` form using the manifest, so the rest of the pipeline sees one kind of reference. A path the manifest does not know stays as written and becomes `ASSET_MISSING` on its row. The dry run treats packaged images as present; the commit job creates their `MediaAsset` rows (idempotent: `sha256` is unique) before the first record and rewrites `asset:sha256:<hex>` to `asset:<mediaId>`.
- **Which files become media.** Every image listed in the manifest becomes one `MediaAsset` (both `assets/original/…` and `assets/web/…`), stored under `media/<2 hex>/<sha256>.<ext>` (question HTML holds the relative URL `/media/<2 hex>/<sha256>.<ext>`). An `assets/original/` file that no text in the package references is archived under `originals/<2 hex>/…` instead: it is never served and cannot be referenced later. **Decision (founder): records reference the `assets/web/` derivative** (optimized WebP, or sanitized SVG) by its hash, in `asset:sha256:<hex>` or `asset:file:assets/web/…`. `assets/original/` is kept as the source of record and is not referenced by content. The content CLI export (P1-S7) must write web-derivative references; the server does not reject an original reference, so a record that references one shows the original file.
- **Duplicate file.** The file's own sha256 (the whole ZIP, for a package) is recorded; uploading a file already committed shows the date and lets the admin continue (everything then imports as `SKIP_IDENTICAL`).
- **Failed rows.** After a commit that left errors or undecided duplicates, the server keeps a small, valid import file holding only those rows (and the passages they use), and the report offers it as "ভুল সারি ডাউনলোড". Fix it and upload it again; it is a normal JSON import. It uses `sha256:` references, which resolve because the images are in the media library by then.
- **`UNCONFIRMED_AI_KEY`.** Implemented as an error (the row is not imported) when `keySource = NONE` and there is no `humanCheckedBy`. The PRD does not say whether this blocks or only warns; this is the stricter reading.
- **Also added** (not in the table in §4): `IMPORT_KEY_DUPLICATE_IN_FILE` (the same key twice in one file), `VARIANT_NEEDS_FAMILY`, `CHANGE_KIND_REQUIRED`, `NEAR_DUPLICATE` (warning; pg_trgm similarity ≥ 0.85 within the subject).
- **Plain-language messages.** The admin screens show a short Bengali title for each known code (`imports.codes` in `src/i18n`) and keep the server's own text and the field path (`options[2].text`) below it; unknown codes show the server text.


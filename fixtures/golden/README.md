# Golden Dataset (PRD N.3)

Two datasets share one layout. The default loader (`loadGolden()`) returns **`real/` when it exists, otherwise
`sample/`**; the golden tests check both on every run.

| Folder    | In git | What it is                                                                                                                                                                                  |
| --------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `sample/` | yes    | A **structural fixture**: 27 placeholder questions that exercise every N.3 shape. `isSample: true`, `verified: false`, never `publish`. **Not content, not verified.**                      |
| `real/`   | yes    | The 50 Golden questions (`isSample: false`), as `content-cli export` writes them. **`verified: false` until the founder has spot-checked the 16 authored ones** (see "The real set" below). |

## The sample is not academic content

Every stem, option, note and answer in `sample/` is placeholder text written to test rendering and import
(`[নমুনা …]`). Answer keys are arbitrary. Every record carries `isSample: true` and an import key starting with
`golden-sample-`; none sets `publish`, so an import can only ever produce drafts. Tests fail if that stops being true
(`apps/web/src/lib/golden/golden.test.ts`). Do not copy sample text into real questions and do not cite it.

The sample **does not satisfy** the Phase 1 exit criteria (50 hand-checked questions, 500 real questions imported).
That gate stays open until `real/dataset.json` says `"verified": true`.

## Layout (the same in both folders)

```
dataset.json        { "dataset": "...", "isSample": bool, "verified": bool }
records.json        import file (QUESTION_DATA_FORMAT §3), image refs as asset:file:assets/web/<name>
manifest.json       every file under assets/ with sha256 and bytes (the server re-hashes them)
assets/original/    the unchanged source images
assets/web/         the optimised derivatives the records point at (WebP with alpha, sanitised SVG)
negative/*.json     files the importer must reject (Bijoy stem, broken formula); sample/ only
```

`real/` is exactly what `content-cli export` writes, unzipped (`records.json`, `manifest.json` with `recordsSha256`,
`assets/`), plus `dataset.json` and its own `negative/` (a Bijoy-encoded stem and a broken formula). `records.json` is
excluded from Prettier so its bytes keep matching the manifest hash. When `real/` has no `negative/`, the loader falls
back to `sample/negative/`.

## The real set (50 questions)

- **34 existing questions** taken read-only from the team's working sheets (board papers and book keys, answers as
  supplied by the source books). Their `syllabusVariant` fields were dropped. One board question is deliberately left
  **unmapped** (its chapter mapping removed) to cover the "unmapped board question" case.
- **16 authored questions** (`golden-real-a*` keys, `rights: ORIGINAL / TEAM_ORIGINAL`, `appearances: []` except the
  three-appearance one) cover the N.3 shapes the working sheets lack: ZWJ/ZWNJ, composed য়/ড়, display KaTeX with an
  integral, a matrix, a transparent raster diagram, a 6-option MCQ, a CQ with non-standard marks, a passage group of 3
  with an SVG figure, `examOnly`, a family pair with different answers, a three-appearance question, a two-mapping
  question and an English-language question. Their keys are `TEAM`, not yet founder-verified.
- The three appearances on `golden-real-a11-electron-three-appearances` are **test data, not real board citations**
  (the citation text says so). Replace them with a real repeated question when one is found.
- The composed য়/ড় code points in `golden-real-a02-…` are on purpose; the importer normalises them.
- Full-Syllabus-Only: no `syllabusVariant` or `SHORT_2022` anywhere (a test checks it).
- Unrestricted Question Sources (`CLAUDE.md`): questions from any source are accepted. `rights`, `sourceType` and `sourceNote` on these records are optional metadata only; nothing here or in the loaders gates a commit, import or publish on them.

## Regenerate the sample

```
node fixtures/golden/build-sample.mjs
```

The output is deterministic (no clock, no randomness). Needs `pnpm install` once (it borrows `sharp` from
`tools/content-cli`). Commit the changed files under `sample/`.

## Run the tests against either set

```
pnpm test                                                   # coverage + rendering unit tests
pnpm test:int                                               # import twice, one-key change, Needs chapter, strict DTOs
pnpm --filter @hsc/web exec playwright test --project flows -g "Golden Dataset"   # real browser, 360 px
GOLDEN_USE_SAMPLE=1 pnpm test                               # make loadGolden() default to the sample (other suites)
```

Tests never hardcode an answer, explanation or key. They read them from the loaded dataset, so swapping in `real/`
needs no test edits. The N.3 coverage predicates (`apps/web/src/lib/golden/coverage.ts`) look at the data itself, and
a dedicated block asserts `real/` holds exactly 50 questions (no sample flag, no placeholder text, manifest hashes, alpha WebP, own negative files).

## Full-Syllabus-Only

Bangladesh SSC and HSC now follow the full syllabus only (CLAUDE.md founder override of PRD N.3). No record, appearance,
structure file or coverage predicate uses a short-syllabus variant, and N.3's "short-syllabus paper" item is dropped.
The nullable `SyllabusVariant` / `syllabusVariantId` schema columns stay in the database, unused.

## Academic prerequisites

The records map to codes that must exist in the database you import into:

- Subjects `PHY` (paper 1: chapters 1 and 2, with topic `kinetic-energy` under chapter 1) and `CHEM` (paper 2: chapter 1).
- Exam bodies `DHA`, `RAJ`, `ALL_BOARDS`.

The academic seed (`apps/worker` `seed-academic`) creates the subjects, papers and boards but deliberately **no chapters
or topics**. Integration and E2E tests create all of this themselves; to import the sample into a dev database, add
the chapters in `/admin/academic`.
The real set will map to whatever chapters the team has entered.

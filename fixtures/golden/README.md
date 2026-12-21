# Golden Dataset (PRD N.3)

Two datasets share one layout. Tests load **`real/` when it exists, otherwise `sample/`**.

| Folder    | In git               | What it is                                                                                                                                                             |
| --------- | -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `sample/` | yes                  | A **structural fixture**: 27 placeholder questions that exercise every N.3 shape. `isSample: true`, `verified: false`, never `publish`. **Not content, not verified.** |
| `real/`   | **no** (git-ignored) | The 50 hand-checked HSC questions, once the content team has run them through `content-cli`.                                                                           |

## The sample is not academic content

Every stem, option, note and answer in `sample/` is placeholder text written to test rendering and import
(`[নমুনা …]`). Answer keys are arbitrary. Every record carries `isSample: true` and an import key starting with
`golden-sample-`; none sets `publish`, so an import can only ever produce drafts. Tests fail if that stops being true
(`apps/web/src/lib/golden/golden.test.ts`). Do not copy sample text into real questions and do not cite it.

The sample **does not satisfy** the Phase 1 exit criteria (50 hand-checked questions, 500 real questions imported).
That gate stays open until `real/` exists and `dataset.json` says `"verified": true`.

## Layout (the same in both folders)

```
dataset.json        { "dataset": "...", "isSample": bool, "verified": bool }
records.json        import file (QUESTION_DATA_FORMAT §3), image refs as asset:file:assets/web/<name>
manifest.json       every file under assets/ with sha256 and bytes (the server re-hashes them)
assets/original/    the unchanged source images
assets/web/         the optimised derivatives the records point at (WebP with alpha, sanitised SVG)
negative/*.json     files the importer must reject (Bijoy stem, broken formula); sample/ only
```

`real/` is exactly what `content-cli export` writes, unzipped: unzip `import.zip` into `fixtures/golden/real/`, add
`dataset.json` (`{ "dataset": "real", "isSample": false, "verified": true }` once the content lead has signed off).
No `negative/` folder is needed there: tests always read the rejected files from `sample/`. Real questions may be copyrighted exam material, which is why the
folder is git-ignored: keep the source of truth in private storage.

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
GOLDEN_USE_SAMPLE=1 pnpm test                               # force the sample even when real/ exists
```

Tests never hardcode an answer, explanation or key. They read them from the loaded dataset, so swapping in `real/`
needs no test edits. The N.3 coverage predicates (`apps/web/src/lib/golden/coverage.ts`) look at the data itself, and
when `real/` is present a test also asserts it holds exactly 50 questions and is marked verified.

## Academic prerequisites

The records map to codes that must exist in the database you import into:

- Subjects `PHY` (paper 1: chapters 1 and 2, with topic `kinetic-energy` under chapter 1) and `CHEM` (paper 2: chapter 1).
- Exam bodies `DHA`, `RAJ`, `ALL_BOARDS`.
- Syllabus variant `SHORT_2022` (curriculum NCTB_2013) containing PHY paper 1 chapter 1.

The academic seed (`apps/worker` `seed-academic`) creates the subjects, papers and boards but deliberately **no chapters
or topics**, and there is no admin screen for syllabus variants yet. Integration and E2E tests create all of this
themselves; to import the sample into a dev database, add the chapters in `/admin/academic` and the variant by SQL.
The real set will map to whatever chapters the team has entered.

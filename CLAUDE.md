# CLAUDE.md — HSC Question Bank & Exam Platform

You are the coding agent for this repository. `docs/02_PRD_v1.0.1.md` (PRD v1.0.1) is the authoritative specification; `docs/DATABASE_SCHEMA.md`, `docs/DEPLOYMENT.md` and `docs/QUESTION_DATA_FORMAT.md` are derived from it. This file tells you how to work. If this file and the PRD ever disagree, the PRD wins and you must report the conflict.

## Before you write code

1. Identify the slice you are working on (PRD section B: `P1-S1` … `P3-…`). Work on one slice at a time.
2. Read the PRD sections that slice depends on. Quote the section numbers in your plan.
3. If a business rule is missing or ambiguous, **stop and ask**. Do not invent rules, limits, prices, copy or academic content.
4. Do not start a slice from the next phase until the current phase's exit criteria (PRD B.x) pass.

## Hard rules (never break)

- **No runtime AI.** No AI SDK, API call, or AI key in `apps/web`, `apps/worker` or `apps/pdf-worker`. AI code lives only in `tools/content-cli`. CI fails if this is violated.
- **No answers in public HTML.** SSR/ISR pages, OpenGraph tags, JSON-LD and sitemaps never contain correct options, explanations or CQ answers. Answers reach the browser only through `/api/questions/[publicCode]/reveal` and `/api/practice/check`, which return `409 IN_EXAM` while the user has an open attempt containing that question. `examOnly` questions never appear in public lists, search, practice, sitemaps or the Paper Builder (PRD D.3.1, K.7, L.2). Run the public-page leak test (PRD N.7) for any change to public pages or these APIs.
- **Never expose answers in exam mode.** Exam endpoints use DTO builders in `src/dto/exam/*` with explicit Prisma `select`. Never `include` answer-bearing relations; never return Prisma models directly; every response passes a Zod `.strict()` schema. Run the leak test (PRD N.7) for any change touching exams, practice check or DTOs.
- **CQ answers never reach the PDF worker.** `buildCqQuestionPayload` must not reference `CqSubQuestionAnswer`. The `pdf_worker` DB role has no grants on answer tables. Do not widen those grants.
- **QuestionVersion history is immutable.** Never `update`/`delete` `QuestionVersion`, `McqOption`, `McqAnswerKey`, `QuestionExplanation`, `OptionExplanation`, `CqSubQuestion`, `CqSubQuestionAnswer`. Edits create a new version (PRD E.2).
- **History pins versions.** Attempts, exam questions (after publish), appearances and paper snapshots reference exact `questionVersionId`.
- **Exam device lease.** Answer saves and submissions are accepted only from the attempt's `activeDeviceId` with the current `leaseEpoch`; anything else gets `409 DEVICE_SUPERSEDED`. Switching device requires the student's explicit confirmation (PRD G.7.1). Ranked exams stay strict on time; only unranked attempts use `adjustedAnsweredAt` for late sync, and scoring is idempotent (PRD G.8).
- **Stimulus blocks stay whole.** Passage questions sharing a `StimulusGroup` are shuffled, selected and placed into Sets A/B/C as one block in `stimulusOrder` (PRD D.3.8, G.2, H.4). Never split a block.
- **Transactions and locks** exactly as PRD D.10: payment approval, entitlement creation, quota reserve/consume/release, attempt start, answer saves, submission, one import record per transaction.
- **Authorize on the server** with `authorize(user, action, resource)` in every route and server action, before any data access. Default deny.
- **Never change schema or product behaviour silently.** Schema changes go through Prisma migrations plus SQL for triggers/partial indexes; describe every deviation from the PRD in the PR description.
- **Never treat sample data as verified**, never publish `isSample` questions in production lists, never fabricate questions or answers.

## Founder policy overrides

- **Full-Syllabus-Only (overrides PRD short-syllabus UI/template items).** Bangladesh SSC and HSC exams now follow the full syllabus exclusively; there is no short syllabus. Do not implement short-syllabus filter chips, badges, tags or spreadsheet columns in Phase 2 student/admin UI or in the `generate-template` CLI tool. Leave the nullable `SyllabusVariant` / `syllabusVariantId` schema columns unused (`null`); do not run a destructive migration to drop them.

- **Unrestricted Question Sources.** Questions collected from any source or origin are accepted. Never block, reject, warn-gate, or pause commits, CLI exports, bulk imports, or publishing based on question source, origin, or `rightsStatus`. `rightsStatus`, `sourceType` and `sourceNote` stay purely optional metadata fields, never a gate. The admin takedown/hide action stays intact for future use.

## Engineering rules

- TypeScript `strict`, `noUncheckedIndexedAccess`; no `any` in domain code; no `// @ts-ignore` without a comment explaining why.
- Validate every input with Zod (routes, server actions, job payloads, imports).
- `$queryRawUnsafe` is forbidden; use Prisma or `$queryRaw` tagged templates.
- **IDs:** UUIDv7 comes from Prisma's client-side `@default(uuid(7))`; PostgreSQL 17 has no native generator, so columns have no DB default. The Prisma version is pinned exactly in `package.json`. Every raw SQL insert, seed and data migration passes explicit UUIDs generated in code.
- **Search rows:** call `refreshQuestionSearch(questionId, tx)` inside the same transaction as every write listed in PRD D.3.7 (publish, status, `examOnly`, mappings, appearances, family, stimulus, archive). Never update `QuestionSearch` columns piecemeal. The nightly reconciliation job is a safety net, not the mechanism.
- **User cache:** call `invalidateUserCache(userId)` unconditionally after the committing transaction of the six actions in PRD I.6: `approvePayment`, `reversePayment`, `grantEntitlement`, `revokeEntitlement`, `suspendUser`, `changeUserRole`. The database is authoritative: payment, quota, exam-start and admin actions re-read entitlements and roles inside their own transactions.
- **Hashes:** `duplicateHash` is only for duplicate detection; `versionHash` is only for UPSERT version decisions (PRD E.7). Do not reintroduce a single `contentHash` on versions.
- **Board appearances** use one canonical `ExamSource` per board paper with `setCode = null`; all-board papers use body `ALL_BOARDS` (PRD D.4.3).
- Cursor pagination for lists; respect max page sizes (PRD L.3).
- No new dependencies without a one-line justification in the PR. No Redis, no search engine, no microservices, no GraphQL.
- No repository/service base classes over Prisma. Plain functions in feature modules.
- Shared content formatting (normalization, KaTeX/mhchem config, hashing) lives in `packages/content-format` and is used by the app **and** the CLI. Do not duplicate it.
- Every student screen has loading, empty, error and success states, and works at 360 px.
- Bengali UI copy comes from the copy files (`src/i18n/bn.ts`, `en.ts`); do not hardcode strings in components.

## Resource rules (4 GB RAM / 60 GB disk allocation on a shared VPS)

- Never add a long-running service or container without founder approval.
- Keep memory bounded: stream imports, cap in-process caches (LRU with max entries), no unbounded arrays of query results.
- Every pg-boss queue sets `retentionSeconds`, `deleteAfterSeconds`, `expireInSeconds` and `warningQueueSize`; enqueue paths enforce the app-level caps in PRD M.7.
- Never build Docker images on the VPS. Images are built in CI.
- Temp files go to tmpfs and are deleted after use; large files go to R2.
- Logs are JSON to stdout; never write log files inside containers; never log exam, practice-check or payment bodies.

## Testing rules

- Add tests for every critical business rule in the same PR (PRD N.4 lists the suites).
- Integration tests run against real PostgreSQL, not mocks, for constraints, triggers and transactions.
- After a failing run, re-run only the failing tests while fixing; run the full suite before marking a slice done.
- The Golden Dataset (`fixtures/golden/`) is the shared fixture for rendering, leak, import and PDF tests.

## Definition of Done (per slice)

- Acceptance criteria for the slice pass; tests added and green in CI.
- Type check and lint clean.
- Permissions reviewed (guest/role/owner tests exist for new routes).
- Tested at 360 px and desktop for UI slices.
- Docs updated where behaviour changed (PRD deviations listed in the PR).
- Report: what was done, what remains, which tests passed or failed. Never claim a feature is production-ready if anything is incomplete.

## Repository layout

```
apps/web            Next.js App Router (student, admin, teacher UI + API)
apps/worker         pg-boss worker (same image as web, different entrypoint)
apps/pdf-worker     Playwright PDF renderer (Phase 3)
packages/db         Prisma schema, migrations, SQL (triggers, roles), seed
packages/runtime    Structured JSON logger (with redaction) and Zod env parsing shared by web and worker
packages/content-format  normalization, hashing, KaTeX/mhchem render config, import JSON schema
tools/content-cli   Offline AI content CLI (the ONLY place AI is allowed)
fixtures/golden     Golden Dataset
infra/              docker-compose.yml, nginx, postgres conf, systemd slice, backup scripts
docs/               02_PRD_v1.0.1.md, DATABASE_SCHEMA.md, DEPLOYMENT.md, QUESTION_DATA_FORMAT.md, DESIGN_SYSTEM.md
```

## Commands

Node 24 LTS (`.nvmrc`), pnpm 12. Run from the repo root.

- `pnpm install` then `pnpm db:generate` (generates the Prisma client; it is git-ignored)
- `pnpm dev` (web on :3000; needs `DATABASE_URL`, see `.env.example`)
- `pnpm typecheck`, `pnpm lint` (ESLint + Prettier check), `pnpm format`
- `pnpm test` (unit); `pnpm test:int` (real PostgreSQL: first run `docker compose -f infra/docker-compose.dev.yml --profile test up -d --wait db-test minio-test`)
- `pnpm db:migrate` (dev DB: `docker compose -f infra/docker-compose.dev.yml up -d --wait db`)
- `pnpm check:prisma-pin`, `pnpm check:ai-guard` (also run in CI)
- `pnpm e2e` runs Playwright: the Gate 1 UI gallery (axe, 360/1280 screenshots) and the real auth flows. The flows need a migrated `hsc_e2e` database in the test container: `docker exec hsc-dev-db-test-1 psql -U hsc_owner -d postgres -c "CREATE DATABASE hsc_e2e"` once, then `DATABASE_URL=postgresql://hsc_owner:hsc_test_password@localhost:5433/hsc_e2e pnpm --filter @hsc/db exec prisma migrate deploy` (kept apart from `hsc_test` so e2e emails never pollute integration tests)
- Image: `docker build -f infra/Dockerfile .` (local smoke test only; CI builds the release image, never the VPS)

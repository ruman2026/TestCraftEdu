# PRD v1.0.1 — HSC Question Bank & Exam Practice Platform

Version 1.0.1 · 19 December 2026 · Status: Draft for founder review · Single authoritative product specification

This document defines what to build, in what order, and what "done" means. It is written for the founder, the content team and Claude Code. It replaces all earlier product documents. It does not patch them.

---

## 0. Document control

### 0.1 Source status

| Source | Status | Use in this PRD |
| --- | --- | --- |
| Founder's latest instructions (master prompt and Infrastructure Resource Allocation decision, 19 Dec 2026) | Received | Highest priority |
| Founder's v1.0.1 revision instructions (19 technical fixes, 19 Dec 2026) | Received | Applied throughout; see 0.6 |
| Locked Product Decisions document | **Not yet received** | Requirements that depend on it are tagged **[LD-PENDING]**. Its known content, as quoted in the master prompt's Non-Negotiable Product Principles, is applied. |
| Gap Analysis and Technical Recommendations | **Not yet received** | Risks were analysed independently (section 0.4). Final audit item 2 waits for it. |
| PRD v2.0, including section 27 founder decisions | Received | Reference for requirements |
| Research & Strategy Report v1.0 | Written with this PRD | Adopted findings are stated here as requirements |

When the two pending documents arrive, every **[LD-PENDING]** item is checked against them and this PRD is reissued with a changed-items list. Until then, each tagged item carries the most practical default so that Phase 1 work can start.

### 0.2 Priority rule for conflicts

1. Founder's latest explicit instructions
2. Locked Product Decisions
3. Approved Gap Analysis recommendations
4. PRD v2.0
5. Technical judgment

### 0.3 Conflicts found and how this PRD resolves them

| # | Conflict | Resolution | Reason |
| --- | --- | --- | --- |
| C1 | PRD v2.0 §27.1 says build all website features first, then launch. The master prompt defines four phases with exit criteria. | Four phases. Phase 2 is the public student launch; teacher features follow in Phase 3. | Latest instruction wins. Launching students first also brings revenue and feedback sooner. |
| C2 | PRD v2.0 §27.3 allowed exporting a CQ paper with answers. The master prompt requires a CQ question-only PDF and says CQ answer text must never enter the Teacher CQ PDF worker payload. | Teacher CQ PDFs are question-only. No CQ answer PDF exists in Phase 3. | Latest instruction wins. A CQ answer PDF can be proposed later as a separate decision. |
| C3 | PRD v2.0 §§5.4, 8.4 required review gates; §27.1 removed verification at launch. The master prompt keeps verification fields from Day 1 and puts verification UI in Phase 4. | Fields exist from Day 1; no gate is enforced in the app; enforcement switches (admin settings) default to off. Human checks happen in the offline CLI stage. | Consistent with both the founder decision and the master prompt. |
| C4 | PRD v2.0 placed University Admission browsing in P0. The master prompt puts University Admission in Phase 4. | Phase 4. The data model already supports universities as exam bodies, so no rewrite is needed. | Latest instruction wins. |
| C5 | PRD v2.0 listed Reviewer and Support roles in P0. The master prompt asks not to expand the role system unnecessarily. | Four staff roles at launch: Super Admin, Admin, Content Admin, Content Editor. Reviewer arrives with the Phase 4 verification UI. | Smallest role set that supports five content members and payment approval. **[LD-PENDING]** |
| C6 | PRD v2.0 §5.5 included admin rescoring of past attempts after a key correction. | Phase 2 shows a correction notice on affected past attempts; scores do not change. Rescoring tool is Phase 4. | Rescoring touches immutable history and leaderboard fairness; it is not needed for launch. |
| C7 | PRD v2.0 §5.7 required rights restrictions; §27.1 removed source restrictions. | Rights fields exist and are recorded; publishing is not blocked by rights status. A takedown action exists. | Founder decision; fields protect the future. |
| C8 | Master prompt §4 lists "one 4GB RAM VPS"; the infrastructure decision allocates 4GB of a shared 8GB VPS. | Design for the 4GB / 60GB allocation inside a shared server, with an enforced aggregate cap. | Locked infrastructure decision. |

### 0.4 Pre-writing risk analysis (summary)

The following risks were analysed before writing. Each is resolved in the section shown.

| Area | Main risks | Resolved in |
| --- | --- | --- |
| Contradictions | C1–C8 above | 0.3 |
| Missing business rules | Guest limits, plan limits, PDF quota unit, deadline grace, payment stacking, family rules | C, G, H, I (defaults marked) |
| Data integrity | Edits altering history, duplicate imports, orphaned mappings, one question in two families | D, E |
| Answer leakage | Correct option or explanation reaching the client in exam mode; leakage via timing, option IDs, HTML, caching, PDF payloads | D.6, G.9, H.6, L.2 |
| Exam edge cases | Refresh, two tabs, clock skew, offline at deadline, duplicate submit, expired attempt | G |
| Offline sync | Out-of-order saves, lost local queue, late delivery | G.5–G.7 |
| Import | Same file twice, changed content under the same key, same content under a new key, partial failure | E |
| Payments | Duplicate transaction ID, wrong amount, double approval, approval race, stacking, reversal | I |
| PDF quota | Double-click generation, concurrent requests exceeding quota, failed jobs consuming quota, re-downloads | H.8 |
| CQ answer leakage | CQ answers in exam DTOs, guest pages or the PDF worker | D.6, H.6 |
| Bengali, formula, diagram | Bijoy text, NFC variants (য় composed vs decomposed), KaTeX errors, missing fonts in Chromium, broken image links | E.9, F, H.5 |
| VPS constraints | Memory spikes from Chromium and Next.js builds, unbounded queues, logs, images, temp files | M |
| Scope | Inheriting every PRD v2.0 feature | B, O |

### 0.5 Terminology

| Term | Meaning |
| --- | --- |
| Question | The stable identity of one question. Never deleted once referenced. |
| QuestionVersion | One immutable snapshot of a question's content, answer and explanation. |
| Current version | The version a Question currently publishes (`Question.currentVersionId`). |
| MCQ | Single-correct multiple-choice question. |
| CQ | Creative question (সৃজনশীল প্রশ্ন): a stimulus (উদ্দীপক) with sub-questions ক, খ, গ, ঘ. |
| QuestionFamily | A human-confirmed group of questions that test the same idea in different forms. |
| FamilyMember | Link from one Question to its family, with a variant type. |
| ExamBody | An organisation that sets exams: an education board, a university, an institution. |
| ExamSource | One real exam paper event (for example Dhaka Board, HSC 2025, Physics 1st Paper, MCQ). |
| QuestionAppearance | A record that a Question appeared in an ExamSource at a given question number. |
| Board Questions | The browsing section Board → Year → Subject → Paper built from appearances. |
| Mapping | A link from a Question to a Chapter or Topic (QuestionAcademicMapping). |
| Practice | Untimed answering with immediate feedback. |
| Exam | Timed answering with no feedback until submission. |
| Attempt | One student's run through one exam. |
| Snapshot | The frozen list of question versions, order and option order used by an attempt or paper. |
| Entitlement | The right to a plan for a time window. Separate from payments. |
| Quota | A counted allowance (for example PDF generations per month). |
| Content team | The five people who prepare and import questions. |
| Golden Dataset | 50 hand-checked questions covering every difficult case, used by tests and previews. |

### 0.6 Revision history

| Version | Date | Summary |
| --- | --- | --- |
| 1.0 | 19 Dec 2026 | First complete PRD |
| 1.0.1 | 19 Dec 2026 | 19 technical fixes requested by the founder (table below). Phases, slices, scope, Open Decisions Q1–Q15 and all `[LD-PENDING]` tags unchanged. New numeric thresholds are configurable `AppSetting` defaults, not founder decisions |

**v1.0.1 changelog**

| Fix # | Change | PRD sections | Other files |
| --- | --- | --- | --- |
| 1 | No answer-bearing fields in public SSR/ISR HTML; answers only via reveal/check APIs with `409 IN_EXAM`; `Question.examOnly` for non-public exam questions | C.4, D.3.1, G.9, K.7, L.2, B.2 (criterion 4), N.4.1, N.7, P | DATABASE_SCHEMA §1, CLAUDE.md |
| 2 | Single Active Device Lease (`activeDeviceId`, `leaseEpoch`, claim flow, `409 DEVICE_SUPERSEDED`) replaces cross-device merge | D.6, G.5, G.6, G.7, G.7.1, G.12, B.2 (criterion 7), N.4.1 | DATABASE_SCHEMA §1 |
| 3 | `adjustedAnsweredAt` for unranked late sync; ranked never trusts client time; `EXPIRED_EMPTY → AUTO_SUBMITTED`; idempotent rescoring; `finalizedAt` | D.6, G.4, G.5, G.8, G.12, N.4.1 | DATABASE_SCHEMA §1 |
| 4 | `StimulusGroup` passage MCQs with atomic block shuffling; multiple-completion (বহুপদী) MCQ convention (`mcqFormat`) | D.3.1, D.3.2, D.3.8, D.11, E.10, G.2, G.10, H.4, N.3, N.4.1 | DATABASE_SCHEMA §1–2, QUESTION_DATA_FORMAT §2.1–2.2, §3 |
| 5 | `contentHash` split into `duplicateHash` (duplicates) and `versionHash` (UPSERT) | D.3.2, E.7, E.8, L.7, M.11, B.1 (criterion 1), N.4.1, N.5 | DATABASE_SCHEMA §1, QUESTION_DATA_FORMAT §4 |
| 6 | Rollback reference checks cover every referencing table; exact delete order | E.8 (step 6), N.4.1 | DATABASE_SCHEMA §2 (rollback function) |
| 7 | Search uses `word_similarity` (`<%`, threshold 0.35) plus `ILIKE` fallback for 2–3 character queries; EXPLAIN verification in P2-S3 | C.5, L.8, N.4.1 | DATABASE_SCHEMA §2 |
| 8 | Bijoy detector ignores math/units/`×`; `UserQuestionState.lastSelectedOptionId` | D.5, E.9, N.4.1, N.5 | DATABASE_SCHEMA §1 |
| 9 | `ALL_BOARDS` exam body; `SyllabusVariant` for short syllabus; one canonical board ExamSource (`setCode = null`) | A.3, C.3, D.2, D.4.2, D.4.3, E.4, N.3, N.4.1 | DATABASE_SCHEMA §1–2, QUESTION_DATA_FORMAT §3–4 |
| 10 | Representative reassignment on member removal; synchronous `refreshQuestionSearch` plus nightly reconciliation | D.3.7, D.4.1, M.12, N.4.1 | DATABASE_SCHEMA §2 |
| 11 | UUIDv7 generated client-side by Prisma (no native `uuidv7()` in PostgreSQL 17); pinned Prisma; explicit UUIDs in raw SQL | D.1, P, R(c) | DATABASE_SCHEMA header, CLAUDE.md |
| 12 | Partial unique index on active `trxId` (`PENDING`, `APPROVED`) | D.7, I.3, I.4, I.5, N.4.1 | DATABASE_SCHEMA §1–2 |
| 13 | `invalidateUserCache(userId)` after six actions; database stays authoritative | C.1, I.6, N.4.1 | CLAUDE.md |
| 14 | Guest reveal limit per signed `deviceId` cookie; IP range only as a high ceiling (default 250/day) | K.3, L.4, N.4.1 | — |
| 15 | All-or-nothing download gate (`filesReadyAt`); `EXPIRED` status; re-queue existing rows; per-teacher daily free-regeneration cap (default 8) | D.8, H.8, H.9, H.10, N.4.1 | DATABASE_SCHEMA §1 |
| 16 | Writable tmpfs for the Next.js cache under `read_only`; trusted proxy headers; Better Auth `baseURL`/`trustedOrigins` | L.5, M.7, N.4.1 | DEPLOYMENT §2, §2.2 |
| 17 | `walg.env` mounted into `db`; `pg_stat_archiver.failed_count` alerting | M.9, M.10, M.12, N.4.1 | DEPLOYMENT §2, §5, §7 |
| 18 | External transactional email provider (choice open) and SPF/DKIM/DMARC checklist | C.1, I.4, M.2, N.4.1 | DEPLOYMENT §2.3 |
| 19 | CLI `sharp` WebP derivatives (≤ 800 px, alpha kept, originals kept, SVG sanitized); canonical URLs, OpenGraph, link previews, `lang="bn"` | F.2, F.7, K.7, N.4.1 | QUESTION_DATA_FORMAT §1, §6 |

Research & Strategy Report: no change needed. Its Part 2.5 "board questions with answers" remains true for users (answers appear on tap); only the delivery mechanism changed.

---

## A. Executive Summary

### A.1 Product vision

A fast, friendly, Bengali-first web platform where an HSC Science student can open any board question from any board and year, understand why the answer is right and why the other options are wrong, see where the same question or idea has appeared before, and practise with timed exams that never lose an answer. Later, teachers use the same bank to build printable papers.

### A.2 Target users

| User | Phase | Need |
| --- | --- | --- |
| HSC Science student (Class 11–12, Bengali version) | 2 | Board-question practice, explanations, exams, tracking mistakes |
| Guest visitor (often from search) | 2 | Find a board paper and its answers quickly |
| Content team member | 1 | Prepare, import and correct questions without technical knowledge |
| Platform admin | 2 | Approve payments, manage plans, handle reports |
| Teacher / coaching-centre owner | 3 | Build printable MCQ and CQ papers with sets and answer keys |
| SSC, admission and other segments | 4+ | Same platform, new academic data |

### A.3 Initial scope

HSC Science, Bengali version, NCTB curriculum. Subjects: Physics (1st, 2nd Paper), Chemistry (1st, 2nd Paper), Higher Mathematics (1st, 2nd Paper), Biology (1st, 2nd Paper), ICT (single paper). MCQ and CQ in the data model from Day 1. Board questions from the nine general education boards (Dhaka, Rajshahi, Cumilla, Jashore, Chattogram, Barishal, Sylhet, Dinajpur, Mymensingh), plus combined all-board papers (`ALL_BOARDS`, "সকল বোর্ড", e.g. HSC 2018), held as data so more boards can be added. Short-syllabus years are tagged, not duplicated (D.2).

### A.4 Core value proposition

"Every HSC board question, explained properly, and where it has come before." Faster and lighter than competitor apps on a budget phone, deeper and more trustworthy than free PDFs.

### A.5 Product principles

1. **One question, one record.** Reuse by reference. Board Questions, chapter lists, families, exams and papers all point to the same Question.
2. **History is immutable.** Content changes create new QuestionVersions. Exams, attempts, appearances and papers keep the exact version they used.
3. **Academic structure is data.** Levels, curricula, subjects, papers, chapters, topics, boards, universities and sessions are rows managed in the Admin Panel.
4. **No runtime AI.** The website, Admin Panel and workers make no AI API calls and hold no AI API keys. AI is used only in the offline content CLI.
5. **The server protects answers.** Exam responses never contain correct answers or explanations before submission.
6. **Mobile-first for budget Android, 360 px, slow networks.**
7. **Honest content.** Empty areas look empty; counts are real; every question has a Report a mistake action.
8. **Small and maintainable.** A modular monolith with workers on a 4GB allocation. No new service without a measured need.

### A.6 Launch objectives (Phase 2 public launch)

| Objective | Measure | Target in first 60 days after launch |
| --- | --- | --- |
| Content depth | Published HSC Science board MCQs with explanations | ≥ 6,000 (three most recent years, nine boards, nine papers) |
| Activation | New accounts that answer ≥ 10 questions in first session | ≥ 40% |
| Retention | Week-4 retention of activated students | ≥ 20% |
| Habit | Median questions answered per active student per week | ≥ 60 |
| Trust | Valid mistake reports per 1,000 question views | ≤ 2 and falling |
| Reliability | Exam attempts with lost answers (support-confirmed) | 0 |
| Performance | p75 Largest Contentful Paint on question pages, 4G mobile | ≤ 2.5 s |
| Revenue | Paying students | Tracked; target set by founder after pricing test |

Registration count alone is not a success measure.

### A.7 Explicit exclusions (all phases unless the founder approves a change)

- Runtime AI of any kind (chatbot, tutor, solver, recommendations, AI marking, AI-generated questions at runtime).
- Automated grading of CQ or written answers.
- Video lessons and live classes.
- Native mobile apps (the web app is installable as a PWA in Phase 2+).
- OMR scanning.
- Public leaderboards that show personal data.
- Behavioural ad targeting. Ads are not part of Phases 1–3.

---

## B. Four-Phase Development Roadmap

Each phase is built in **vertical slices**: schema, server logic, API, UI, and tests for one capability, merged together. A phase is complete only when all its exit criteria pass. Do not start a phase before the previous phase exits, except for content preparation, which runs in parallel throughout.

### B.1 Phase 1 — Foundation & Data Proof

**Goal:** Prove the data model and the content pipeline with real questions before building student screens.

**Features**

| ID | Slice | Contents |
| --- | --- | --- |
| P1-S1 | Project skeleton | Repository, strict TypeScript, lint, formatting, Prisma, Docker Compose (dev and prod profiles), CI (type check, lint, test, build image), environment config, structured logging, health endpoints |
| P1-S2 | Authentication & roles | Better Auth (email + password, Google), database sessions, roles (Student, Content Editor, Content Admin, Admin, Super Admin), server-side permission helpers, audit log table |
| P1-S3 | Academic structure | Level, CurriculumVersion, Group, Subject, Paper, Chapter, Topic, ExamBody; Admin CRUD screens with ordering and status; seed data for HSC Science |
| P1-S4 | Question core | Question, QuestionVersion, MCQ options and answer key, CQ sub-questions and answers, explanations, media assets, rendered HTML generation, immutability enforcement |
| P1-S5 | Mapping, families, appearances | QuestionAcademicMapping, QuestionFamily, FamilyMember, ExamSource, QuestionAppearance with constraints |
| P1-S6 | Import pipeline | JSON schema, dry-run validation, import batches and rows, idempotent commit as a background job, import report, rollback |
| P1-S7 | Offline AI CLI | Sheet → JSON conversion, normalization, Bijoy detection, KaTeX/mhchem validation, AI independent solve, key comparison, triage report, export of import-ready JSON |
| P1-S8 | Golden Dataset | 50 hand-checked questions (section N.3) imported; admin read-only question preview using the student renderer |
| P1-S9 | Foundation tests & ops | Database constraint tests, versioning tests, import idempotency tests, backup to R2 and one restore test, resource monitoring script |

**Dependencies:** VPS access with the 4GB / 60GB allocation; Cloudflare account with R2 bucket; Google OAuth credentials; GitHub repository; a content team lead to own the Golden Dataset.

**Acceptance criteria**

1. Importing the Golden Dataset twice produces identical database state (row counts, `duplicateHash` and `versionHash` values) after the second run; changing only one answer key in the file and re-importing in UPSERT mode creates exactly one new version.
2. Editing a question's stem creates version 2; version 1 remains readable and unchanged; any SQL `UPDATE` on a version's content columns fails.
3. A question can map to two chapters and to zero chapters; an unmapped question appears in the "Needs chapter" admin list.
4. A question with three appearances (two boards, two years) lists all three; inserting the same appearance twice is rejected by a unique constraint.
5. A question cannot be added to two families (unique constraint).
6. Every Golden Dataset formula renders with KaTeX in the admin preview; a deliberately broken formula in an import file produces a row error naming the field.
7. A Bijoy-encoded stem in a sheet is flagged Red by the CLI.
8. The CLI marks a question whose book key disagrees with the AI solve as Red with code `KEY_MISMATCH`.
9. A Content Editor cannot open import or academic-structure screens; a Student cannot open any admin route (server returns 403).
10. A nightly encrypted backup reaches R2 and a restore into a fresh database passes row-count and checksum checks.
11. All project containers together stay under 4GB RSS during an import of 2,000 questions.

**Testing requirements:** unit tests for normalization, hashing, schema validation and rendering; integration tests against a real PostgreSQL (Testcontainers or a Compose test service) for constraints, versioning and import; CLI tests with fixture sheets; one backup-restore test.

**Definition of Done (each slice):** code merged with tests passing in CI; types strict with no `any` in domain code; permissions checked on the server; migrations committed; admin screens usable at 360 px and 1280 px; documentation updated where behaviour changed.

**Exit criteria:** all 11 acceptance criteria pass; the content team has imported at least 500 real questions through the CLI and wizard; the founder has reviewed the admin preview of 20 random questions.

**Explicitly deferred from Phase 1:** student-facing pages, exams, payments, search UI, PDF, teacher features, verification UI.

### B.2 Phase 2 — Student MVP (public launch)

**Goal:** A student can find any imported board question, understand it, practise, take exams and pay for Premium.

**Features**

| ID | Slice | Contents |
| --- | --- | --- |
| P2-S1 | Public browsing & SEO | Home, subject/paper/chapter pages, Board Questions pages, question pages, guest preview limits, sitemap, metadata |
| P2-S2 | Practice | Chapter and topic practice, board paper practice, immediate feedback, explanations, why-wrong notes, Appeared-in list, Variations tab |
| P2-S3 | Search & filters | Normalized Bengali/English search, filters, cursor pagination |
| P2-S4 | Personal study | Bookmarks, My Mistakes (Mistake Notebook), per-question status, "continue where you left off", daily goal and streak |
| P2-S5 | Reports | Report a mistake (and copyright concern), admin report queue, fix-and-close flow |
| P2-S6 | Exam engine | Self-built exams (chapter, board paper, mixed), admin-scheduled model tests, snapshots, server timing, IndexedDB answer queue, submission, scoring, results, review |
| P2-S7 | Student dashboard | Progress by subject and chapter, recent exams, weak chapters, notices |
| P2-S8 | Plans & bKash | Plans, feature limits, entitlement checks, bKash Send Money submission, admin approval/rejection, audit history |
| P2-S9 | Admin Panel (full) | Question editor with live preview, version history and diff, bulk actions with undo, duplicate review, family and appearance management, content progress dashboard, users, notices, settings |
| P2-S10 | Launch hardening | Rate limiting, anti-scraping limits, load test of exam endpoints, backup automation with retention, monitoring alerts, privacy policy, terms, refund policy pages |

**Dependencies:** Phase 1 exit; ≥ 6,000 published MCQs targeted for launch (launch may proceed with fewer if the founder approves; empty areas show honest empty states); bKash receiving account decided (section I.10); legal pages reviewed.

**Acceptance criteria**

1. A guest reaches a specific board paper (for example Dhaka 2025 Physics 1st Paper) from the home page in four taps or fewer and sees questions in printed order.
2. A board question also appears in its chapter list; the database holds one Question row for it.
3. In practice mode, checking an answer shows the correct option, the explanation and, where present, why-wrong notes; the API call that returns these is made only after the student's answer is recorded.
4. In exam mode, no API response, HTML, JavaScript bundle, cache entry or service worker cache contains the correct option, the answer key or the explanation before the attempt is submitted (automated test in N.7). No public board or question page HTML (SSR/ISR) contains any answer-bearing field, and the reveal/check APIs return `409 IN_EXAM` for questions in the user's open attempt.
5. A student who goes offline for 5 minutes mid-exam and returns before the deadline loses no answers; the server holds the latest answer for every question.
6. Refreshing the exam page restores the timer (from the server deadline) and all answers.
7. Submitting twice (double tap, retry after timeout) produces one result; a submit from a superseded device is refused (`409 DEVICE_SUPERSEDED`).
8. A student's attempt is unchanged after the question is edited; the result page shows a correction notice if the answer key changed in a later version.
9. Search for "নিউটন" and "newton" and "১ম সূত্র" / "1ম সূত্র" returns matching questions; Bengali digits and English digits match each other.
10. bKash payment with a duplicate transaction ID is rejected with a clear message; two admins approving the same payment at the same time produce one entitlement.
11. Premium activates within one request of approval and appears on the student's next page load.
12. Guest preview limits apply and reset as specified (section K.3).
13. Pages pass budget checks: question page JavaScript ≤ 150 KB gzipped; works at 360 px; usable on throttled Fast 3G.
14. 100 simulated concurrent exam users (start, 25 saves each, submit) complete with p95 save latency under 500 ms and no errors, while all containers stay within their memory limits.
15. Mistake report from a student appears in the admin queue; fixing the question closes the report and the reporter sees "Fixed" on their report list.

**Testing requirements:** everything in N marked Phase 2, including answer-leak tests, offline sync tests, payment concurrency tests, end-to-end tests on a 360 px viewport, load test.

**Definition of Done:** as Phase 1, plus every student screen has loading, empty, error and success states; Bengali copy reviewed by the content team; tested on one real budget Android device.

**Exit criteria:** all acceptance criteria pass; no open critical or high security issue; restore test passed in the last 30 days; founder approves launch.

**Explicitly deferred from Phase 2:** teacher features, PDFs, rescoring, verification UI, referral, payment gateway, phone OTP, university admission, push notifications, email marketing, leaderboards, offline question packs, ads.

### B.3 Phase 3 — Teacher Portal & PDF

**Goal:** Teachers build and print papers from the bank within a quota, and run simple online exams.

**Features:** teacher registration and approval; teacher plans and quotas; Paper Builder (select by chapter, board, year, family; reorder; swap with variation); MCQ question PDF and MCQ answer key PDF; CQ question-only PDF; Set A/B/C generation with per-set option order and answer keys; paper snapshots; background PDF rendering in an isolated Playwright worker with concurrency 1; quota reservation, consumption and release; PDF caching and R2 storage; authorized download; teacher online exams (link or join code, results table, CSV export); teacher private questions (limited, see H.11).

**Dependencies:** Phase 2 exit; Bengali and math PDF quality check passed with the Golden Dataset; teacher plans priced.

**Acceptance criteria**

1. A teacher builds a 25-question MCQ paper, generates Sets A, B, C, and downloads question PDFs and answer keys; each set's answer key matches its own option order.
2. A CQ paper PDF never contains answer text; the PDF worker's payload for a CQ paper contains no answer fields (automated test), and the worker's database role cannot read answer tables.
3. Generating the same paper snapshot again reuses the cached PDF and does not consume quota; downloading again does not consume quota.
4. With 1 quota unit left, five simultaneous generate requests produce exactly one reservation; the rest are rejected with "quota used".
5. A failed or timed-out job releases its reservation; the teacher's remaining count is restored.
6. Bengali conjuncts, KaTeX formulas, mhchem equations and diagrams render correctly in PDFs of the Golden Dataset (visual regression within threshold).
7. Under a queue of 30 jobs, the PDF worker container stays within its memory limit and processes jobs one at a time.

**Testing requirements:** quota concurrency tests, CQ answer-exclusion tests, PDF visual regression, worker crash and restart tests, memory tests.

**Definition of Done / Exit:** as Phase 2, plus ten real teachers have generated papers and at least eight rate the PDF quality acceptable.

**Explicitly deferred from Phase 3:** CQ answer PDFs, organization accounts, batches with enrolment management, OMR, teacher analytics beyond the results table, custom branding beyond name and logo.

### B.4 Phase 4 — Growth & Advanced Features

Built in order of measured value. Candidates:

- Verification workflow UI (Reviewer role, review queues, `requireReviewBeforePublish` switch on)
- Official payment gateway integration (bKash PGW or aggregator) with webhooks
- University Admission module (admission sessions, units, admission model test blueprints)
- Referral system with abuse controls
- Organizations / institutions with member roles
- Rescoring tool for past attempts after key corrections
- Phone OTP sign-in
- SSC expansion (data only)
- In-app notifications and optional email
- Offline question packs (PWA)
- Advanced analytics (family-level accuracy, appearance trends)

Each Phase 4 item gets its own short spec section in a PRD revision before build, with acceptance criteria and exit criteria in the same format as Phases 1–3.


---

## C. Functional Requirements

Each feature lists purpose, behaviour, business rules, permissions, edge cases and acceptance criteria. Exams, PDFs, payments and admin have deeper sections (G, H, I, J); this section states their user-facing rules.

### C.0 Roles and permission matrix

| Capability | Guest | Student | Teacher (P3) | Content Editor | Content Admin | Admin | Super Admin |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Browse published questions | ✓ (limits) | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Practice, bookmarks, mistakes, exams | — | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Submit payment | — | ✓ | ✓ | — | — | — | — |
| Paper Builder, PDFs | — | — | ✓ | — | — | — | ✓ |
| Create/edit questions (new versions), mappings, families, appearances | — | — | — | ✓ | ✓ | — | ✓ |
| Publish / archive questions | — | — | — | ✓ (own subjects) [LD-PENDING] | ✓ | — | ✓ |
| Bulk import, rollback | — | — | — | — | ✓ | — | ✓ |
| Academic structure, exam bodies, exam sources | — | — | — | — | ✓ | — | ✓ |
| Handle reports | — | — | — | ✓ | ✓ | ✓ | ✓ |
| Approve/reject payments, grant entitlements | — | — | — | — | — | ✓ | ✓ |
| Plans, prices, limits, quotas | — | — | — | — | — | ✓ | ✓ |
| Approve teachers | — | — | — | — | — | ✓ | ✓ |
| Feature and system settings, role assignment | — | — | — | — | — | — | ✓ |
| View audit log | — | — | — | — | own actions | ✓ | ✓ |

A user may hold several roles (`UserRole` rows). Every rule is enforced on the server. Hiding a button is never the protection.

**Content Editor scope:** Editors may be assigned subjects (`EditorSubjectAssignment`). With no assignment they may edit all subjects. This keeps five members from stepping on each other without adding roles.

### C.1 Accounts and authentication

- **Purpose:** Let students save progress and pay; let staff work securely.
- **Behaviour:** Sign up and sign in with email + password or Google. Email verification required before payment submission and before teacher application (not before practice). Verification, password-reset and payment-status emails are sent through an **external transactional email provider** (provider open for the founder: e.g. Resend, Brevo or Amazon SES; DEPLOYMENT.md §2.3) by the worker's `email` queue, never synchronously in a request. Password reset by email link valid 30 minutes. Sessions are database-backed, 30-day rolling expiry for students, 12-hour expiry for staff roles. A "Devices" page lists active sessions with sign-out per session.
- **Business rules:** One account per email. Google sign-in with an email that already has a password account links after the user proves ownership by signing in with the password once. Profile fields collected: display name, HSC exam year (optional), group (default Science), version (Bengali/English, default Bengali). No phone number required in Phases 1–3 except as bKash sender number on payments.
- **Permissions:** Staff role assignment only by Super Admin. Staff accounts must use Google sign-in or a password of at least 12 characters. [LD-PENDING: 2FA for staff; recommended TOTP for Admin and Super Admin in Phase 2.]
- **Edge cases:** Unverified email trying to pay → prompt to verify with resend button (rate-limited to 3 per hour). Suspended account → all sessions revoked and `invalidateUserCache(userId)` called (I.6); sign-in shows a neutral suspension message with support contact. Role changes also call `invalidateUserCache` and revoke staff sessions when a staff role is removed. Deleted account (user request) → personal data removed or anonymised within 30 days; payments and audit records retained with user reference anonymised.
- **Acceptance:** Student can sign up, sign in on two devices, sign out one device remotely; staff session expires after 12 hours; a suspended user's open tab gets 401 on next request.

### C.2 Academic navigation

- **Purpose:** Let students browse by Subject → Paper → Chapter → Topic.
- **Behaviour:** Subject list for the student's level and group; paper list; chapter list with question counts (published only) and the student's completion percentage; topic list inside chapters when topics exist.
- **Business rules:** Only `ACTIVE` academic nodes appear. Counts come from a cached aggregate refreshed after publish/import (job) and at most every 10 minutes. Chapters with zero published questions show the empty state, not a hidden row.
- **Edge cases:** Chapter archived with questions mapped → questions keep mappings; chapter hidden from students; admin sees warning.
- **Acceptance:** Adding a new chapter in Admin makes it appear for students without a deploy.

### C.3 Board Questions

- **Purpose:** The fastest path to any board paper.
- **Behaviour:** Entry → choose Board (chips: all nine boards, "সকল বোর্ড" for combined all-board papers, plus an "All" filter that lists every board's papers) → Year (descending; short-syllabus years show a small "সংক্ষিপ্ত সিলেবাস" tag) → Subject → Paper → paper view listing questions in printed order with question numbers as printed. MCQ and CQ tabs where both exist. "Practice this paper" and "Take as exam" (timed, uses the paper's question count and standard duration from the ExamSource or admin default) buttons.
- **Business rules:** Board Questions is a view over `ExamSource` + `QuestionAppearance`. It never stores question copies. A paper view shows only appearances whose Question is published. If an ExamSource has fewer published questions than its expected count (`ExamSource.expectedQuestionCount`), the page says "23 of 25 questions available" honestly.
- **Version shown:** The current published version is shown. If the current version's stem or options differ from the version recorded as printed (`QuestionAppearance.printedVersionId`), a small "Edited after the exam (typo fix) — view as printed" toggle shows the printed version.
- **Edge cases:** Same question in two boards in the same year → appears in both paper views. Question with no chapter mapping → appears in Board Questions; does not appear in chapter lists; listed in Admin "Needs chapter".
- **Acceptance:** One question appearing in Dhaka 2024 and Rajshahi 2025 shows in both paper views and in its chapter list, from one Question row.

### C.4 Question view and practice

- **Purpose:** Understand a question fully.
- **Behaviour (MCQ):** Stem, options (labelled ক খ গ ঘ for Bengali content, A B C D for English content), Check button. After check: correct and selected options marked; explanation; why-wrong notes per option where available; "Appeared in" list (body, year, paper, question number); Variations tab (other family members with the difference type label); Bookmark; Report a mistake.
- **Behaviour (CQ):** Stimulus, sub-questions with marks. Answers per sub-question hidden behind "Show answer" for each sub-question. [LD-PENDING: CQ answer visibility by plan. Default: logged-in students see CQ answers; guests see the questions only.]
- **Business rules:** Practice answers are recorded server-side (`UserQuestionState`) before the answer key is returned. `POST /api/practice/check` returns the key and explanation for that one question only. In browse view (no answer chosen), "উত্তর দেখো" calls `GET /api/questions/[publicCode]/reveal`. Neither data is ever present in the page HTML (K.7). Re-checking the same question returns the same data and updates state (latest answer, attempt count, correct count).
- **Practice sessions:** "Practice this chapter / topic / paper / family / my mistakes" builds a session of up to 20 questions (setting). Order: unseen first, then previously wrong, then others; random within each group; seedable for tests.
- **Edge cases:** Question archived while a student has it open → check still works for 24 hours using the version they loaded; later shows "This question was removed". Explanation missing → shows answer and "Explanation coming soon"; still counts for practice.
- **Acceptance:** Network log shows the answer key only in the check response after selection; family tab hidden when the family has one member.

### C.5 Search and filters

- **Purpose:** Find a question by its words or by attributes.
- **Behaviour:** One search box (Bengali or English). Filters: subject, paper, chapter, topic, type (MCQ/CQ), board, year range, has appearance, my status (unseen/wrong/bookmarked). Filter chips with one-tap reset; mobile bottom sheet. Results show a stem snippet with highlights, subject/chapter, appearance badges.
- **Business rules:** Search uses the normalized search text (section E.9) and the query is normalized the same way. Minimum query length 2 characters after normalization. Matching uses **word similarity** so a short query matches inside a long stem (L.8); 2–3 character queries (`বল`, `তাপ`, `pH`) use a substring fallback. Results ordered by word similarity, then by most recent appearance year. Page size 20, cursor pagination, no total count beyond "20+" for guests (anti-scraping).
- **Limits:** Guests 30 searches per hour; students 300 per hour (settings).
- **Edge cases:** Query that is only digits or punctuation → helpful message. No results → suggest removing filters.
- **Acceptance:** As Phase 2 acceptance criterion 9; p95 search latency ≤ 300 ms on 50,000 questions.

### C.6 Bookmarks

- **Behaviour:** Bookmark any question from practice, browse, search, exam review. Bookmarks page with subject filter and "Practice bookmarks".
- **Rules:** Unique (user, question). Bookmark references the Question (not a version); it shows the current version. Free plan limit [LD-PENDING; default 200]; Premium unlimited. At the limit, the bookmark button explains the limit and offers Premium; existing bookmarks are never deleted on downgrade.
- **Acceptance:** Bookmarking twice keeps one row; downgrade keeps all bookmarks visible but blocks new ones above the limit.

### C.7 My Mistakes (Mistake Notebook)

- **Purpose:** Turn wrong answers into learning.
- **Behaviour:** Any question answered wrong in practice or in a submitted exam enters My Mistakes automatically. The list shows subject, chapter, times wrong, last wrong date. "Practice my mistakes" session. A question leaves the notebook when answered correctly **twice in a row** in later practice (setting `mistakeMasteryStreak`, default 2) or when the student removes it manually.
- **Rules:** One row per (user, question) in `MistakeEntry`; repeated mistakes increment `wrongCount`. Unanswered exam questions do not create entries. Free plan: list fully visible, "Practice my mistakes" sessions limited [LD-PENDING; default 3 per day]; Premium unlimited.
- **Edge cases:** The question's answer key changes in a later version → entry stays; a banner explains the correction; mastery counts restart.
- **Acceptance:** Wrong in exam → appears after submission, not before; two later correct answers → removed.

### C.8 Mistake reports and copyright concerns

- **Purpose:** Let students flag errors; protect trust.
- **Behaviour:** "Report a mistake" on every question (practice, review, board view). Categories: wrong answer, wrong explanation, typo, broken formula or image, wrong chapter, duplicate, copyright concern, other. Optional comment (max 500 characters). Student sees their reports and statuses (Open, In review, Fixed, Not a mistake) on a "My reports" page.
- **Rules:** Guests can report with a captcha-free throttle (3 per hour per IP + device cookie) [LD-PENDING]; reports from logged-in users weigh higher in queue ordering. Duplicate reports by the same user on the same question while open are merged. A **copyright concern** from any source lets an Admin hide the question immediately (status `HIDDEN_PENDING_REVIEW`); outcome recorded.
- **Resolution:** Fixing via the editor creates a new version and offers "Close linked reports as Fixed". Reporters see the status change in "My reports".
- **Acceptance:** As Phase 2 criterion 15.

### C.9 Exams (student view)

Full engine rules are in section G. User-facing rules:

- **Exam types (Phase 2):** (a) **Custom exam:** student picks subject/paper/chapters, number of questions (10–100) and duration; (b) **Board paper exam:** a board paper as a timed exam; (c) **Model test:** admin-built exam with a fixed question list, optional schedule window, ranked or unranked.
- **During exam:** No feedback, no explanations, no answer keys. Mark for review, question grid, previous/next. Sync indicator always visible.
- **After submission:** Score with negative marking breakdown, correct/wrong/unanswered, time used, chapter breakdown, full review with explanations, "Practice mistakes from this exam".
- **Limits:** Free plan exams per day [LD-PENDING; default 3]; Premium unlimited. Model tests may be marked Premium-only by admin.
- **Acceptance:** See G.12.

### C.10 Student dashboard and engagement

- **Behaviour:** Continue where you left off; today's goal ring (questions answered today vs goal, default 30, student-adjustable 10–200); streak (days with goal met, Asia/Dhaka calendar days); subject progress bars (share of published questions answered at least once); weak chapters (accuracy < 60% with ≥ 10 answers); last three exams; one-line notice.
- **Rules:** All figures deterministic and server-computed; daily aggregates via a nightly job plus live increments for "today". A streak survives one missed day per 14 days ("streak freeze", automatic) [LD-PENDING; default on].
- **Acceptance:** Answering 30 questions at 23:50 and 10 at 00:10 Dhaka time counts toward two different days.

### C.11 Notices

- **Behaviour:** Admin creates notices with audience (all, students, teachers, Premium, by HSC year), start/end time, pinned flag. Students see the newest active pinned notice on the dashboard and all notices in a Notice list with read state.
- **Rules:** Expired notices disappear from the dashboard; read state per user.

### C.12 Plans and payments (student view)

Full rules in section I. Student sees a Premium page with plans, prices, what each includes, the bKash receiving number, exact amount, step-by-step Send Money instructions with their personal reference code, and a form for sender number and transaction ID. A payment history page shows each submission's status and any rejection reason.

### C.13 Teacher features (Phase 3)

Full rules in section H. Teachers apply from their account (name, institution, subjects, phone, optional proof). Admin approves or rejects. Approved teachers get the Teacher area with Paper Builder, My Papers, Online Exams and their quota display.

### C.14 Settings and personalisation

Language of interface (Bengali/English), data saver (images on tap), daily goal, HSC year, theme follows system (light default; dark mode Phase 4).


---

## D. Database & Data Model

PostgreSQL 17 with extensions `pg_trgm` and `pgcrypto`. Prisma is the ORM; raw SQL migrations add triggers, partial indexes and check constraints that Prisma cannot express. DATABASE_SCHEMA.md holds the field-level listing; this section is the authoritative rule set.

### D.1 Global conventions

- **Primary keys:** `id UUID` (UUIDv7, time-ordered) on every table unless stated. Never expose sequential integers publicly. PostgreSQL 17 has no native `uuidv7()` function, so `@default(uuid(7))` is generated **client-side by Prisma** (Prisma 6 or later). P1-S1 pins a Prisma version verified to support `uuid(7)`. Any raw SQL insert, seed or migration data script must pass explicit UUIDs (generated in application code), because the database column has no server-side UUIDv7 default.
- **Public identifiers:** Questions also have `publicCode` (for example `Q7K2M9P`, 7 characters, Crockford Base32, unique) for URLs, reports and support. Content staff see public codes, never UUIDs.
- **Timestamps:** `createdAt`, `updatedAt` as `timestamptz` (UTC). Display Asia/Dhaka.
- **Soft state:** Status columns, not deletes, for any row that history may reference. Hard delete allowed only for rows nothing references (enforced by `ON DELETE RESTRICT` foreign keys).
- **Foreign keys:** `ON DELETE RESTRICT` by default. `ON DELETE CASCADE` only for pure child rows of a parent that is itself deletable (for example `ImportRow` → `ImportBatch` when a dry-run batch is discarded).
- **Text:** All stored text is Unicode NFC. Rich content is stored as source (constrained Markdown + KaTeX/mhchem) **and** as rendered sanitized HTML.
- **Money:** Integer BDT (`amountBdt INT`), no decimals (bKash amounts are whole taka in our plans; if paisa are ever needed, migrate to `amountPaisa`).
- **Enums:** PostgreSQL enums via Prisma for closed sets defined in this PRD. Open sets (boards, subjects) are tables.

### D.2 Academic hierarchy

```
Level (HSC, SSC, …)
 └─ CurriculumVersion (e.g. "NCTB HSC 2013 syllabus")
     ├─ Group (Science, Business Studies, Humanities)      ← many-to-many with Subject
     └─ Subject (Physics) ── Paper (1st, 2nd; or single)
                               └─ Chapter ── Topic
ExamBody (Dhaka Board, DU, a college, Platform)  ← independent of the tree
```

| Entity | Key fields | Constraints and rules |
| --- | --- | --- |
| `Level` | code (`HSC`), nameBn, nameEn, sortOrder, status | `code` unique |
| `CurriculumVersion` | levelId FK, code, nameBn, nameEn, effectiveFromYear, effectiveToYear (nullable = current), status | unique (levelId, code) |
| `Group` | levelId FK, code, names, sortOrder, status | unique (levelId, code) |
| `Subject` | curriculumVersionId FK, code (`PHY`), names, subjectLineageCode (nullable), sortOrder, status | unique (curriculumVersionId, code). `subjectLineageCode` links the same subject across curriculum versions for navigation |
| `SubjectGroup` | subjectId FK, groupId FK, isCompulsory | PK (subjectId, groupId) |
| `Paper` | subjectId FK, paperNo (1, 2; 0 = single paper), names, sortOrder, status | unique (subjectId, paperNo) |
| `Chapter` | paperId FK, chapterNo, names, sortOrder, status | unique (paperId, chapterNo) |
| `Topic` | chapterId FK, names, slug, sortOrder, status | unique (chapterId, slug) |
| `ExamBody` | type enum (`EDUCATION_BOARD`, `UNIVERSITY`, `INSTITUTION`, `PLATFORM`), code (`DHA`), names, sortOrder, status | unique (type, code). Seeded boards: the nine general boards plus **`ALL_BOARDS`** ("সকল বোর্ড", type `EDUCATION_BOARD`) for combined papers set for all boards (e.g. HSC 2018) |
| `SyllabusVariant` | id, curriculumVersionId FK, code (`SHORT_2022`), nameBn, nameEn, appliesToExamYears int[], status | unique (curriculumVersionId, code). Represents a reduced ("short") syllabus without copying the tree |
| `SyllabusVariantItem` | variantId FK, chapterId FK, topicId FK nullable | unique (variantId, chapterId, coalesce(topicId)). Inclusion list: which chapters/topics were in that short syllabus |

**Status values:** `ACTIVE`, `HIDDEN`, `ARCHIVED`. Only `ACTIVE` nodes show to students. Nodes referenced by questions cannot be deleted, only archived.

**Why typed tables, not a generic tree:** HSC, SSC and admission questions all map to the same kind of syllabus tree (level → subject → paper → chapter → topic). Universities, units and boards are exam bodies and exam-source attributes, not syllabus levels. Typed tables keep queries, constraints and code simple, and new levels, subjects and boards remain pure data.

**Slugs for URLs:** each node has `slug` unique among siblings, used in public URLs (`/hsc/physics/1st-paper/chapter-3`).

**Short syllabus:** a short syllabus is a `SyllabusVariant` pointing at existing chapters/topics; nothing is duplicated. `ExamSource.syllabusVariantId` (nullable) records that a paper was set on a short syllabus. Students get a filter chip "সংক্ষিপ্ত সিলেবাস (২০২২)" on chapter and Board Questions views; the filter keeps chapters in the variant's inclusion list and board papers whose `syllabusVariantId` matches.

### D.3 Question, version and content

#### D.3.1 `Question` (stable identity)

| Field | Type | Null | Meaning |
| --- | --- | --- | --- |
| id | uuid | no | PK |
| publicCode | text | no | unique, URL-safe |
| type | enum `MCQ`, `CQ` | no | Fixed for life. Changing type = new Question |
| importKey | text | yes | unique when not null. Stable key from import files. Null for questions created in the editor (editor assigns `ed-<publicCode>`; so in practice always set) |
| currentVersionId | uuid FK → QuestionVersion | yes | Null only before the first version is created inside the same transaction |
| status | enum `DRAFT`, `PUBLISHED`, `HIDDEN_PENDING_REVIEW`, `ARCHIVED` | no | Visibility |
| isSample | bool | no | default false. Sample questions never appear in production public lists |
| rightsStatus | enum `UNKNOWN`, `ORIGINAL`, `OFFICIAL_EXAM_PAPER`, `LICENSED`, `TEACHER_OWNED`, `THIRD_PARTY_UNLICENSED` | no | default `UNKNOWN`. Recorded, not enforced at launch |
| sourceType | enum `BOARD_PAPER`, `UNIVERSITY_PAPER`, `TEXTBOOK`, `GUIDE_BOOK`, `TEST_PAPER`, `TEAM_ORIGINAL`, `OTHER` | yes | Where the content came from |
| sourceNote | text | yes | Free text citation (book, page) |
| verificationStatus | enum `UNVERIFIED`, `AI_TRIAGED`, `HUMAN_CHECKED`, `VERIFIED` | no | default `UNVERIFIED`. Set from import triage; `VERIFIED` reserved for the Phase 4 workflow |
| ownerTeacherId | uuid FK → User | yes | Set only for teacher private questions (Phase 3). Never public |
| examOnly | bool | no | default false. Platform question reserved for exams (D.3.1 rules). Never shown in public browsing, search, Board Questions, practice or sitemaps |
| stimulusGroupId | uuid FK → StimulusGroup | yes | Passage/stimulus block this question belongs to (D.3.8) |
| stimulusOrder | int | yes | Order inside the stimulus block; required when stimulusGroupId is set |
| createdById | uuid FK → User | no | |
| publishedAt | timestamptz | yes | First publish time |
| createdAt, updatedAt | timestamptz | no | |

Indexes: unique(publicCode), unique(importKey), (status, type), (ownerTeacherId) partial where not null, (stimulusGroupId, stimulusOrder), unique (stimulusGroupId, stimulusOrder) where stimulusGroupId is not null.

**Rules**

- `type` never changes.
- A Question is **publicly visible** (browsing, search, Board Questions, practice, family tab, sitemap, guest access) only when `status = PUBLISHED`, `isSample = false` (in production), `ownerTeacherId IS NULL`, `examOnly = false`, and its current version passes the publishability check (D.3.6).
- **`examOnly` rules:** an `examOnly` question must still be `PUBLISHED` (and pass D.3.6) to be **exam-eligible**; `DRAFT`, `HIDDEN_PENDING_REVIEW` and `ARCHIVED` questions are never exam-eligible. Exam-eligible `examOnly` questions may be placed only in platform **Model Tests** (`Exam.kind = MODEL_TEST`) by Content Admins. They never enter custom exams, board-paper exams, practice sessions, search results, the Variations tab or the Paper Builder. After a student submits an attempt, that student's own review shows the question, its answer and explanation (review needs them); nobody else sees it outside an exam. Teacher Online Exams use the teacher's own private questions (`ownerTeacherId` set), which are non-public by ownership; they cannot use platform `examOnly` questions. An `examOnly` question may also have appearances; its appearance is then hidden from Board Questions and counts (the paper view says "23 of 25 questions available").
- Archiving hides the question from lists and new exams/papers; existing attempts, appearances and papers keep working.

#### D.3.2 `QuestionVersion` (immutable)

| Field | Type | Null | Meaning |
| --- | --- | --- | --- |
| id | uuid | no | PK |
| questionId | uuid FK | no | |
| versionNo | int | no | 1, 2, 3… unique (questionId, versionNo) |
| language | enum `BN`, `EN` | no | Content language |
| stemSource | text | no | Constrained Markdown + `$…$`/`$$…$$` KaTeX + `\ce{}` mhchem + `![alt](asset:<id>)` |
| stemHtml | text | no | Rendered, sanitized HTML (KaTeX pre-rendered) |
| searchText | text | no | Normalized text for search (E.9) |
| duplicateHash | char(64) | no | SHA-256 of the normalized question text only (E.7). Used only for duplicate detection (`HELD_DUPLICATE`) |
| versionHash | char(64) | no | SHA-256 of every versioned content field (E.7). Used by UPSERT import to decide `SKIP_IDENTICAL` vs `NEW_VERSION` |
| mcqFormat | enum `STANDARD`, `MULTIPLE_COMPLETION` | yes | MCQ only. `MULTIPLE_COMPLETION` = বহুপদী সমাপ্তিসূচক (statements i, ii, iii in the stem; QUESTION_DATA_FORMAT.md §2.1). Rendering hint; scoring unchanged |
| stimulusGroupId | uuid FK → StimulusGroup | yes | The exact immutable stimulus this version renders with (snapshot of `Question.stimulusGroupId` at version creation) |
| difficulty | enum `EASY`, `MEDIUM`, `HARD` | yes | |
| defaultMarks | numeric(5,2) | no | default 1 for MCQ; sum of sub-question marks for CQ (checked) |
| aiTriage | enum `GREEN`, `YELLOW`, `RED`, `NOT_RUN` | no | From CLI |
| aiTriageCodes | text[] | no | e.g. `{NO_REFERENCE_KEY}` |
| humanCheckedBy | text | yes | Name/initials of the content member who checked it offline |
| humanCheckedAt | timestamptz | yes | |
| changeNote | text | yes | Required for versionNo > 1 |
| changeKind | enum `INITIAL`, `TYPO`, `ANSWER_KEY_CORRECTION`, `EXPLANATION`, `FORMATTING`, `OTHER` | no | Drives correction notices |
| createdById | uuid FK | no | |
| importBatchId | uuid FK | yes | |
| createdAt | timestamptz | no | |

Indexes: unique(questionId, versionNo); (duplicateHash); (questionId, versionHash); GIN trigram on searchText for **current versions only** via the search table (D.3.7).

**Immutability enforcement:** A database trigger rejects `UPDATE` and `DELETE` on `QuestionVersion`, `McqOption`, `McqAnswerKey`, `CqSubQuestion`, `CqSubQuestionAnswer`, `QuestionExplanation`, `OptionExplanation` once the row's version has been committed. (Implementation: `BEFORE UPDATE OR DELETE` trigger raising an exception; deletion allowed only by the import rollback function for versions that nothing references, running as a privileged role.)

#### D.3.3 MCQ structure

| Entity | Fields | Constraints |
| --- | --- | --- |
| `McqOption` | id, questionVersionId FK, position (1..n), bodySource, bodyHtml, searchText | unique (questionVersionId, position); 2 ≤ count ≤ 6 per version (checked at version creation), default 4 |
| `McqAnswerKey` | questionVersionId PK/FK, correctOptionId FK → McqOption | `correctOptionId` must belong to the same version (trigger check) |
| `QuestionExplanation` | questionVersionId PK/FK, tier (`1`, `2`), conceptSource/Html, reasoningSource/Html, misconceptionSource/Html (nullable), sourceRef (nullable), origin enum (`HUMAN`, `AI_DRAFTED`, `AI_DRAFTED_HUMAN_EDITED`), generatorLabel (nullable), styleGuideVersion (nullable) | one per version; optional |
| `OptionExplanation` | id, questionVersionId FK, optionId FK, noteSource, noteHtml | unique (optionId); "why this option is right/wrong" |

**Why the answer key and explanations are separate tables:** every exam and listing query reads `QuestionVersion` and `McqOption` only. A query must explicitly join `McqAnswerKey` or `QuestionExplanation` to see answers. This makes leaks structurally harder and easy to detect in code review (section L.2).

**Exactly one correct option:** guaranteed by `McqAnswerKey` having one row per version with one option. Multi-correct MCQs are out of scope; if ever needed, they become a new question type.

#### D.3.4 CQ structure

| Entity | Fields | Constraints |
| --- | --- | --- |
| `QuestionVersion` (CQ) | stemSource/Html holds the stimulus (উদ্দীপক) | type CQ |
| `CqSubQuestion` | id, questionVersionId FK, label enum (`KA`, `KHA`, `GA`, `GHA`), position (1–4), promptSource/Html, marks (numeric) , cognitiveLevel enum (`KNOWLEDGE`, `COMPREHENSION`, `APPLICATION`, `HIGHER_ABILITY`) nullable | unique (questionVersionId, label); unique (questionVersionId, position) |
| `CqSubQuestionAnswer` | subQuestionId PK/FK, answerSource, answerHtml, origin enum, sourceRef nullable | separate table; never joined by exam, list or PDF payload queries |

Default marks ক=1, খ=2, গ=3, ঘ=4 (total 10); stored per sub-question so other patterns are possible. Version check: CQ must have 1–4 sub-questions; `defaultMarks` equals their sum.

#### D.3.5 Media

| Entity | Fields | Rules |
| --- | --- | --- |
| `MediaAsset` | id, r2Key, sha256 (unique), mimeType, widthPx, heightPx, bytes, altTextBn, altTextEn, rightsNote, createdById | The file (r2Key, sha256) never changes; alt text and rights note are editable (audit-logged). Content references assets by id. Same file uploaded twice → same asset (dedupe by sha256) |
| `QuestionVersionAsset` | questionVersionId, assetId | PK both; lets us find which versions use an asset |

Images are stored in R2 under `media/<sha256-prefix>/<sha256>.<ext>`, served through a Cloudflare-cached public custom domain (question images are not secret). Max upload 2 MB; converted to WebP (raster) or kept as SVG (sanitized) at upload time.

#### D.3.6 Publishability check (code + database view)

A version is publishable when: MCQ has 2–6 options and an answer key; CQ has 1–4 sub-questions; all KaTeX/mhchem in the version rendered without error; all referenced assets exist. Explanations, mappings, appearances and verification are **not** required to publish at launch. Settings `requireExplanationToPublish`, `requireChapterMappingToPublish`, `requireHumanCheckToPublish`, `requireReviewBeforePublish` exist and default to `false` (C3).

#### D.3.7 Search table

`QuestionSearch`: questionId PK, currentVersionId, type, subjectIds uuid[], chapterIds uuid[], topicIds uuid[], examBodyIds uuid[], years int[], latestYear int, syllabusVariantIds uuid[], searchText (stem + options normalized; for passage questions also the stimulus text), isPublic bool (false for `examOnly`, teacher-private, sample and non-published questions).

**Maintenance:** one function `refreshQuestionSearch(questionId, tx)` rebuilds the whole row from source tables. It is called **synchronously inside the same transaction** as every write that affects it: version publish, status change, `examOnly` change, mapping change, appearance change, family/stimulus change, archive. Bulk imports call it per record inside the record's transaction. An **idempotent nightly reconciliation job** (worker, 03:00 Asia/Dhaka) recomputes rows in pages of 1,000, compares with stored values, fixes any drift and logs the count of corrected rows (alert if > 0 two nights in a row). Because the function rebuilds the full row, running it twice changes nothing.

Indexes: GIN trigram on searchText (partial where isPublic); GIN on each array; partial index on isPublic.

#### D.3.8 Passage / stimulus MCQs (`StimulusGroup`)

HSC MCQ papers include questions that share a passage, table, figure or situation ("নিচের উদ্দীপকটি পড়ে ১৩ ও ১৪ নং প্রশ্নের উত্তর দাও").

| Entity | Fields | Constraints and rules |
| --- | --- | --- |
| `StimulusGroup` | id, titleBn (nullable), bodySource, bodyHtml, contentHash, createdById, createdAt | Immutable (trigger), like versions. `contentHash` = SHA-256 of normalized body + asset refs |
| `Question` | stimulusGroupId (nullable FK), stimulusOrder (nullable int) | unique (stimulusGroupId, stimulusOrder); index (stimulusGroupId, stimulusOrder) |

Rules:

- Each member is a normal MCQ with its own versions, answer key, explanation, mapping and scoring. Only the shared stimulus is grouped.
- Editing a stimulus creates a **new** `StimulusGroup` row; the editor's "Edit passage" action creates new versions of all member questions pointing to the new group in one transaction (`changeKind` chosen once). Old versions keep the old group, so attempts and papers keep the exact passage they showed.
- Display: the stimulus renders once above its members in lists, board papers, exams and PDFs.
- **Atomic block rule:** wherever questions are ordered or selected (custom exam generation, exam shuffle G.2, Paper Builder, Set A/B/C shuffle H.4), all members of a stimulus group that are in the item list form **one block**: the block moves as a unit, members keep `stimulusOrder` inside it, and question selection takes the whole block or none of it. Question counts include every member.
- Family membership is per question; a passage question may belong to a family like any other.

### D.4 Families, appearances and mappings

#### D.4.1 `QuestionFamily` and `FamilyMember`

| Entity | Fields | Constraints |
| --- | --- | --- |
| `QuestionFamily` | id, familyKey (unique, from import or generated), titleBn, titleEn, primaryChapterId (nullable), representativeQuestionId (nullable FK), status (`ACTIVE`, `ARCHIVED`), createdById | representative must be a member (trigger) |
| `FamilyMember` | id, familyId FK, questionId FK **unique**, variantType enum (`EXACT_REPEAT`, `REWORDED`, `OPTIONS_CHANGED`, `NUMBERS_CHANGED`, `CONCEPT_SAME`), addedById, createdAt | `questionId` unique → one family per question |

Rules: Families are shown to students only with ≥ 2 published members. Removing a member never deletes the question. **Representative integrity:** removing or moving a member that is the family's `representativeQuestionId` happens in one transaction that first reassigns the representative to the remaining member with the most verified appearances (ties: oldest member), or sets it to `NULL` if no members remain, and only then deletes the `FamilyMember` row (the representative trigger would otherwise reject the delete). Members with different correct answers are allowed (numbers changed) and labelled. Mixed MCQ/CQ families are allowed (same concept), shown in separate groups in the Variations tab. `EXACT_REPEAT` means the same wording was printed again; in that case prefer **one Question with two appearances** — the editor warns when a family member is marked `EXACT_REPEAT` and suggests merging appearances instead (merge tool in J.5).

#### D.4.2 `ExamSource`

| Field | Meaning |
| --- | --- |
| id | PK |
| examBodyId FK | Board/university/institution |
| levelId FK, curriculumVersionId FK (nullable) | |
| examKind enum | `HSC_BOARD`, `SSC_BOARD`, `ADMISSION`, `TEST_EXAM`, `MODEL_TEST`, `OTHER` |
| examYear int | e.g. 2025 (the exam's calendar year as printed) |
| subjectId FK, paperId FK (nullable for admission) | |
| section enum | `MCQ`, `CQ`, `COMBINED` |
| setCode text nullable | **Must be null for `HSC_BOARD` and `SSC_BOARD`** (one canonical board paper; check constraint). Used only for other exam kinds where sets have different questions |
| unitCode text nullable | Admission unit (Phase 4) |
| sessionLabel text nullable | e.g. `2024–25` |
| examDate date nullable | |
| syllabusVariantId FK nullable | Short syllabus the paper was set on (D.2) |
| expectedQuestionCount int nullable | For "23 of 25 available" |
| citation text nullable | Paper scan reference |
| status | `ACTIVE`, `ARCHIVED` |

Unique: (examBodyId, examKind, examYear, paperId, section, coalesce(setCode,''), coalesce(unitCode,'')) via a unique index on expressions.

#### D.4.3 `QuestionAppearance`

| Field | Meaning |
| --- | --- |
| id | PK |
| questionId FK | Canonical question |
| printedVersionId FK → QuestionVersion | Version that matches the printed wording at import time |
| examSourceId FK | |
| questionNumberLabel text | As printed (`12`, `১২`, `3(ক)`) |
| sortKey int | Numeric order for display |
| marks numeric nullable | |
| citation text nullable | |
| verificationStatus enum | `UNVERIFIED`, `HUMAN_CHECKED`, `VERIFIED` (default `UNVERIFIED`; displayed regardless at launch) |
| createdById, importBatchId | |

Unique: (examSourceId, questionId); (examSourceId, sortKey). Index: (questionId), (examSourceId, sortKey).

Rules: **Board papers have exactly one canonical ExamSource** (`setCode = null`). Printed sets (ক/খ/গ/ঘ) of a board paper contain the same questions in a different order; the canonical source stores one reference order (`sortKey` follows the set named in `citation`, e.g. "HSC 2025 Dhaka Physics 1st Paper, set খ, Q7"). Students therefore never see duplicate board papers. For non-board exam kinds where sets carry different questions, each set is its own ExamSource, and frequency figures count distinct (examBody, examYear, paper, section) groups so sets are not double-counted. Combined all-board papers use `ExamBody = ALL_BOARDS`. If printed wording differs meaningfully from an existing question, it is a **separate Question** linked in the same family, and its appearance points to that question.

#### D.4.4 `QuestionAcademicMapping`

| Field | Meaning |
| --- | --- |
| id | PK |
| questionId FK | |
| chapterId FK | required |
| topicId FK nullable | must belong to the chapter (trigger) |
| isPrimary bool | one primary per question (partial unique index where isPrimary) |
| source enum | `IMPORT`, `EDITOR`, `AI_SUGGESTED_ACCEPTED` |

Unique: (questionId, chapterId, coalesce(topicId, nil-uuid)). Mapping is on the **Question**, not the version: classification is not content. Mapping changes are audit-logged. Zero mappings is allowed ("Needs chapter").

### D.5 Users, roles and student data

| Entity | Fields | Constraints |
| --- | --- | --- |
| `User`, `Session`, `Account`, `Verification` | Better Auth standard tables (via Prisma adapter) plus `status` (`ACTIVE`, `SUSPENDED`, `DELETED`), `displayName`, `hscYear`, `groupId`, `uiLanguage`, `referenceCode` (6 chars, unique, used in bKash reference) | email unique (citext) |
| `UserRole` | userId, role enum (`STUDENT`, `TEACHER`, `CONTENT_EDITOR`, `CONTENT_ADMIN`, `ADMIN`, `SUPER_ADMIN`), grantedById, createdAt | PK (userId, role) |
| `EditorSubjectAssignment` | userId, subjectId | PK both |
| `TeacherProfile` (P3) | userId PK, institutionName, subjects, phone, status (`PENDING`, `APPROVED`, `REJECTED`, `SUSPENDED`), reviewedById, reviewedAt, note | |
| `Bookmark` | userId, questionId, createdAt | PK (userId, questionId) |
| `UserQuestionState` | userId, questionId, firstSeenAt, lastAnsweredAt, lastSelectedOptionId (nullable FK → McqOption, `ON DELETE RESTRICT`), lastWasCorrect, attempts, correctCount, consecutiveCorrect, lastVersionId | PK (userId, questionId). Updated by practice checks and exam submissions. Storing the option id (not its position) keeps history correct when a newer version reorders options |
| `MistakeEntry` | userId, questionId, wrongCount, firstWrongAt, lastWrongAt, status (`ACTIVE`, `MASTERED`, `REMOVED`), lastSource (`PRACTICE`, `EXAM`) | PK (userId, questionId) |
| `MistakeReport` | id, questionId, questionVersionId, userId (nullable for guest), guestFingerprint (nullable hash), category enum, comment, status (`OPEN`, `IN_REVIEW`, `FIXED`, `REJECTED`, `DUPLICATE`), resolvedById, resolvedAt, resolutionNote, fixedInVersionId nullable | index (status, createdAt), (questionId) |
| `DailyActivity` | userId, day (date, Asia/Dhaka), answered, correct, examMinutes, goalMet | PK (userId, day) |
| `GuestRevealCounter` | scopeType (`DEVICE`, `IP_RANGE`), scopeKey (deviceId or hashed IP range), day (Asia/Dhaka), count | PK (scopeType, scopeKey, day). Rows older than 3 days deleted nightly (K.3) |
| `Notice`, `NoticeRead` | standard | |

**Storage growth control:** practice does **not** write a row per answer event. It upserts `UserQuestionState` (one row per user × question) and increments `DailyActivity`. Exams store per-item answers (D.6). This bounds growth: ~10,000 students × ~2,000 distinct questions each ≈ 20M rows worst case (~2–3 GB with indexes) over years, well inside the disk budget, versus an unbounded event log.

### D.6 Exams and attempts

| Entity | Fields | Constraints and rules |
| --- | --- | --- |
| `Exam` | id, kind (`CUSTOM`, `BOARD_PAPER`, `MODEL_TEST`, `TEACHER`), title, createdById, ownerType (`STUDENT`, `PLATFORM`, `TEACHER`), durationSeconds, marksPerCorrect (default 1), negativeMarksPerWrong (default 0 [LD-PENDING: HSC board MCQ has no negative marking; admission tests often 0.25]), shuffleQuestions, shuffleOptions, windowStartAt / windowEndAt (nullable), ranked bool, maxAttemptsPerUser (default 1 for model tests; unlimited custom), requiredPlanFeature (nullable), status (`DRAFT`, `PUBLISHED`, `CLOSED`, `ARCHIVED`), examSourceId (for BOARD_PAPER) | A `CUSTOM` exam is created per student request and is private to that student |
| `ExamQuestion` | id, examId, position, questionId, questionVersionId (pinned), marks, negativeMarks | unique (examId, position); unique (examId, questionId). Version pinned when the exam is published (platform/teacher) or created (custom) |
| `ExamAttempt` | id, examId, userId, attemptNo, status (`IN_PROGRESS`, `SUBMITTED`, `AUTO_SUBMITTED`, `EXPIRED_EMPTY`, `VOIDED`), startedAt (server), deadlineAt (server), submittedAt, submitSource (`USER`, `AUTO_TIMER`, `AUTO_SERVER_SWEEP`), activeDeviceId (text), leaseEpoch (int, starts 1), activeDeviceSince, lateSyncApplied (bool), finalizedAt (nullable; set when no further late sync can change the result), lastAckSeq, scoreTotal, correctCount, wrongCount, unansweredCount, clientInfo (UA family, coarse) | unique (examId, userId, attemptNo); partial unique (examId, userId) where status = IN_PROGRESS → only one open attempt per exam per user |
| `AttemptItem` | id, attemptId, position, questionId, questionVersionId, optionOrder uuid[] (option ids in displayed order), marks, negativeMarks | unique (attemptId, position); unique (attemptId, questionId). **The attempt's snapshot** |
| `AttemptAnswer` | attemptItemId PK, selectedOptionId (nullable = cleared), deviceId, leaseEpoch, clientSeq int, adjustedAnsweredAt (client time corrected by server offset; informational except for unranked late sync, G.8), serverReceivedAt, isCorrect (nullable until scoring), awardedMarks (nullable) | `selectedOptionId` must be in the item's version options (checked in app; trigger optional) |
| `AttemptEvent` | id, attemptId, type (`START`, `RESUME`, `SAVE_BATCH`, `SUBMIT`, `LATE_REJECTED`, `LATE_APPLIED`, `DEVICE_CLAIMED`, `DEVICE_SUPERSEDED_WRITE`, `VISIBILITY_HIDDEN`), payload (small jsonb), createdAt | Retained 180 days, then deleted by a job |
| `AttemptCorrectionNotice` | attemptItemId, newVersionId, kind | Created when a later version with `changeKind = ANSWER_KEY_CORRECTION` is published; displayed on review |

**Snapshot rule:** `AttemptItem` rows are created in the same transaction as `ExamAttempt`. They copy `questionVersionId` from `ExamQuestion` and compute `optionOrder` (seeded shuffle if enabled). After creation, `AttemptItem` rows never change.

**Scoring rule:** `isCorrect = (selectedOptionId = McqAnswerKey.correctOptionId of the item's version)`. Awarded marks: `marks` if correct, `-negativeMarks` if wrong, `0` if unanswered. Scoring runs only on submission, inside the submission transaction.

**CQ in exams:** Phase 2 exams are MCQ only. CQ items cannot be added to exams (constraint in app: `Exam` question type check). CQ online answering is out of scope (no automated CQ grading).

### D.7 Plans, entitlements, payments

| Entity | Fields | Constraints |
| --- | --- | --- |
| `Plan` | id, code (unique), audience (`STUDENT`, `TEACHER`), nameBn, nameEn, priceBdt, durationDays (nullable when `fixedEndAt` used), fixedEndAt (nullable, e.g. "until 30 Jun 2027"), rank (higher = better), isFree, isPurchasable, status (`ACTIVE`, `HIDDEN`, `RETIRED`), sortOrder | exactly one active free plan per audience (partial unique index on (audience) where isFree and status=ACTIVE) |
| `PlanFeatureLimit` | planId, featureKey enum, limitValue int nullable (null = unlimited), period enum (`DAY`, `MONTH`, `ENTITLEMENT`, `NONE`), enabled bool | PK (planId, featureKey). Feature keys defined in code (I.2) |
| `Entitlement` | id, userId, planId, source (`PAYMENT`, `ADMIN_GRANT`, `PROMOTION`, `REFERRAL`), paymentId (nullable, unique), startsAt, endsAt, status (`ACTIVE`, `REVOKED`), revokedReason, createdById | index (userId, endsAt). `paymentId` unique → one entitlement per payment |
| `Payment` | id, userId, planId, method (`BKASH_SEND_MONEY`, later `BKASH_PGW`…), receivingAccountId FK, priceBdtSnapshot, amountBdtClaimed, senderMsisdn (normalized `01XXXXXXXXX`), trxId (uppercase), userReferenceCode, status (`PENDING`, `APPROVED`, `REJECTED`, `REVERSED`), rejectionReason enum + note, reviewedById, reviewedAt, submittedAt, ipHash | **Partial unique index** `payment_active_trx_unique` on (method, trxId) `WHERE status IN ('PENDING','APPROVED')`; index (method, trxId) for history lookups; index (status, submittedAt) |
| `PaymentReceivingAccount` | id, method, msisdn, label, isActive | Admin-configured bKash number(s) |
| `PaymentAuditLog` | id, paymentId, action (`SUBMITTED`, `EDITED`, `APPROVED`, `REJECTED`, `REOPENED`, `REVERSED`), actorId, before jsonb, after jsonb, note, createdAt | Append-only (trigger blocks update/delete) |

### D.8 Teacher papers and PDF generation (Phase 3)

| Entity | Fields | Constraints |
| --- | --- | --- |
| `TeacherPaper` | id, ownerId, title, type (`MCQ`, `CQ`), header jsonb (institution, exam name, class, subject, date, duration, total marks, instructions), layout jsonb (columns 1/2, font size, show marks), setCount (1–3), status (`DRAFT`, `ARCHIVED`) | Editable draft |
| `TeacherPaperItem` | id, paperId, position, questionId | unique (paperId, position), unique (paperId, questionId). Draft references Questions (not versions) |
| `PaperSnapshot` | id, paperId, snapshotHash (unique per paper), createdAt, header/layout copies | Immutable. Created on "Generate" |
| `PaperSnapshotSet` | id, snapshotId, setCode (`A`, `B`, `C`), items jsonb: [{questionId, questionVersionId, optionOrder[]}] | unique (snapshotId, setCode) |
| `PaperGeneration` | id, snapshotId, userId, kind (`MCQ_QUESTION`, `MCQ_ANSWER_KEY`, `CQ_QUESTION`), setCode, status (`QUEUED`, `RUNNING`, `SUCCEEDED`, `FAILED`, `CANCELLED`, `EXPIRED`), renderPayloadKey (R2 or jsonb), templateVersion, r2Key, sha256, pageCount, bytes, attempts, errorCode, startedAt, finishedAt, expiresAt, regenerationCount | unique (snapshotId, kind, setCode, templateVersion) → cache key. Re-rendering an expired file **updates this row** (status back to `QUEUED`), never inserts a duplicate |
| `PaperSnapshot` (download gate) | filesReadyAt (nullable) | Set only when every required `PaperGeneration` of the snapshot is `SUCCEEDED` and the quota reservation is `CONSUMED` (or the snapshot was already paid for). Downloads require `filesReadyAt IS NOT NULL` |
| `QuotaCounter` | userId, featureKey, periodKey (`2027-03`), consumed int, reserved int | PK (userId, featureKey, periodKey); check consumed ≥ 0, reserved ≥ 0 |
| `QuotaReservation` | id, userId, featureKey, periodKey, snapshotId, status (`RESERVED`, `CONSUMED`, `RELEASED`), expiresAt, createdAt | partial unique (snapshotId) where status = RESERVED → one open reservation per snapshot |

### D.9 Import, audit and configuration

| Entity | Fields |
| --- | --- |
| `ImportBatch` | id, fileName, fileSha256, schemaVersion, mode (`CREATE_ONLY`, `UPSERT`), status (`VALIDATING`, `VALIDATED`, `COMMITTING`, `COMMITTED`, `PARTIAL`, `FAILED`, `ROLLED_BACK`, `DISCARDED`), counts jsonb, createdById, committedAt |
| `ImportRow` | id, batchId, rowIndex, importKey, action (`CREATE`, `NEW_VERSION`, `SKIP_IDENTICAL`, `METADATA_ONLY`, `ERROR`, `HELD_DUPLICATE`), questionId nullable, versionId nullable, messages jsonb [{level, code, field, text}] |
| `AuditLog` | id, actorId, actorRole, action, entityType, entityId, before jsonb, after jsonb, ip hash, createdAt — append-only, retained 2 years |
| `BulkAction` | id, actorId, kind, targetIds uuid[], inverse jsonb, createdAt, undoneAt — enables 24-hour undo |
| `AppSetting` | key PK, value jsonb, updatedById, updatedAt — typed in code with defaults; changes audit-logged |

### D.10 Important transaction boundaries

| Operation | Transaction contains |
| --- | --- |
| Create question version | new version + options + key + sub-questions + answers + explanations + asset links + update `Question.currentVersionId` (if publishing) + search row update + audit |
| Import one record | everything for that record (question, version, mappings, appearances, family link) + ImportRow result. One record per transaction; batch is a sequence |
| Start attempt | ExamAttempt + all AttemptItems + START event |
| Save answers batch | upsert AttemptAnswers with seq guard + update lastAckSeq |
| Submit attempt | lock attempt row (`SELECT … FOR UPDATE`), check status, score all items, write totals, update UserQuestionState/MistakeEntry/DailyActivity, status → SUBMITTED |
| Approve payment | lock payment row, check PENDING, create Entitlement, update payment, write PaymentAuditLog |
| Reserve quota | lock QuotaCounter row, check limit, insert reservation, increment reserved |
| Complete PDF generation | mark generation SUCCEEDED, reservation CONSUMED, counter reserved−1 consumed+1 (once per snapshot when all files succeed) |

### D.11 Historical preservation summary

| Record | Points to | Effect of later edits |
| --- | --- | --- |
| AttemptItem | exact QuestionVersion + option order | None. Correction notice only |
| ExamQuestion | exact QuestionVersion | None after publish; drafts may re-pin |
| QuestionAppearance | Question + printed version | Board view shows current version with "view as printed" |
| PaperSnapshotSet | exact versions + option order | None; regenerating same snapshot gives same PDF |
| MistakeReport | version reported | Report keeps the version reported |
| QuestionVersion → StimulusGroup | exact immutable stimulus | Editing a passage creates a new group and new versions; old versions keep the old passage |
| UserQuestionState | Question + lastVersionId | Continues across versions |


---

## E. Question Content & Import Pipeline

### E.1 Canonical question lifecycle

```
DRAFT ──publish──▶ PUBLISHED ──archive──▶ ARCHIVED
  ▲                   │  ▲                    │
  └──── unpublish ────┘  └──── restore ───────┘
PUBLISHED ──copyright concern──▶ HIDDEN_PENDING_REVIEW ──▶ PUBLISHED | ARCHIVED
```

- New questions from the editor or import start as `DRAFT` unless the import record sets `"publish": true` and the importer is a Content Admin.
- Publishing requires the publishability check (D.3.6).
- Unpublishing returns a question to `DRAFT`; it disappears from lists; history keeps working.
- Archive is reversible. Nothing referenced is ever hard-deleted.

### E.2 Immutable version creation

- Any change to stem, options, answer key, explanation, sub-questions, CQ answers, difficulty or marks creates a **new QuestionVersion** with `versionNo = max + 1` and a required `changeNote` and `changeKind`.
- Changes to mappings, family membership, appearances, status, rights and source fields are **not** content: they update the Question or link tables, with audit logs.
- The editor saves drafts as an unsaved form state (browser) plus an optional `QuestionDraft` row (jsonb) per user/question; drafts are not versions. Pressing "Save new version" creates the version.
- Publishing a new version moves `currentVersionId`. Exams in `DRAFT` that reference the question re-pin to the new version; published exams, attempts and paper snapshots never change.
- `changeKind = ANSWER_KEY_CORRECTION` creates `AttemptCorrectionNotice` rows for submitted attempts that used older versions of that question (job), and reopens nothing else.

**Example.** Question Q7K2M9P v1 has key গ. A student reports it; the editor finds the key should be খ and saves v2 with `changeKind = ANSWER_KEY_CORRECTION`. Students' past attempts still score v1 as answered; their review page shows "এই প্রশ্নের উত্তর পরে সংশোধন করা হয়েছে: সঠিক উত্তর খ". New practice and new exams use v2.

### E.3 Family and variant rules

- A family is created by import (`familyKey`) or by an editor. Members are added only by import (`familyKey` + `variantType`) or editor action. **Nothing joins a family automatically from similarity**; similarity only suggests.
- One family per question (unique constraint). Moving a question to another family is an explicit "move" action (audit-logged).
- The Variations tab lists other published members with `variantType` labels and appearance counts.
- Family frequency = number of distinct (examBody, examYear, paper, section) groups across members' appearances.

### E.4 Board and university appearance handling

- An appearance requires an existing or creatable ExamSource. Import may reference an ExamSource by its natural key (body code, exam kind, year, subject code, paper number, section, set). If it doesn't exist and the importer is a Content Admin, it is created; otherwise the row errors.
- Duplicate appearance (same question, same ExamSource) → skipped as identical, not an error.
- **Board papers:** for `examKind` `HSC_BOARD`/`SSC_BOARD` the record's `set` must be null (error `BOARD_SET_NOT_ALLOWED` otherwise); put the printed set used for numbering in `citation`. Combined all-board papers use body `ALL_BOARDS`. A short-syllabus paper references the variant code (`syllabusVariant`, e.g. `SHORT_2022`).
- Two different questions claiming the same ExamSource and question number → row error `APPEARANCE_SLOT_TAKEN` showing the other question's public code.

### E.5 Chapter and topic mapping

- Import provides zero or more mappings by codes (subject code, paper number, chapter number, optional topic slug). Unknown codes → row error.
- Mappings in a re-import are **additive** by default. With `"replaceMappings": true` on a record, the record's mappings replace existing ones (Content Admin only).
- Exactly one mapping is primary when any exist; if none flagged, the first becomes primary.

### E.6 Stable import keys

- Format (recommended, enforced by regex): `<level>-<subject><paper>-<source>-<detail>-<seq>`, lowercase ASCII, digits, hyphens, 6–80 chars. Examples: `hsc-phy1-dha2025-mcq-07`, `hsc-chem2-book-ch04-0132`.
- Board questions use the source paper and printed number so the key is naturally stable.
- A key, once used, belongs to that Question forever, even if archived.

### E.7 Duplicate detection

- **Normalization for hashing:** `NFC → normalize digits to ASCII → lowercase Latin → strip ZWJ/ZWNJ → collapse whitespace → strip punctuation except math operators`.
- **`duplicateHash`** (question identity) = SHA-256 of: normalized stem + (MCQ) the sorted normalized option texts, or (CQ) the normalized sub-question prompts in order. It ignores answer keys, explanations and marks, so the same printed question is recognised even when its key or explanation differs. Used **only** for `HELD_DUPLICATE`.
- **`versionHash`** (version identity) = SHA-256 of a canonical JSON of every versioned field: stem, options in position order, correct option position, explanation fields, option notes, CQ sub-question prompts, marks and answers, difficulty, `mcqFormat`, the stimulus `contentHash` (if any), and the sorted asset sha256 list. Used **only** by import (E.8) to decide whether an existing question needs a new version. An answer-key-only or explanation-only change therefore creates `NEW_VERSION`, never `SKIP_IDENTICAL`.
- **Exact duplicate:** another Question's current version has the same `duplicateHash` but a different import key → row `HELD_DUPLICATE` with the existing public code. The importer chooses per row in the wizard: "Same question — add this appearance to the existing one" (default), "Variant — create and add to family", or "Different — create anyway" (reason required).
- **Near duplicate:** trigram similarity ≥ 0.85 within the same subject (setting) → warning only; the question imports; it appears in the Admin duplicate review queue.

### E.8 Idempotent bulk import and conflict behaviour

| Situation | Mode `CREATE_ONLY` | Mode `UPSERT` |
| --- | --- | --- |
| New import key | Create Question + v1 | Same |
| Existing key, identical `versionHash` | `SKIP_IDENTICAL` (metadata additions applied: mappings, appearances, family link) | Same |
| Existing key, different `versionHash` (any versioned field changed, including only the key or only the explanation) | Row error `KEY_EXISTS_CONTENT_DIFFERS` | `NEW_VERSION` with `changeNote` and `changeKind` from the record (required in UPSERT when content differs; else error) |
| New key, content equals another question | `HELD_DUPLICATE` | `HELD_DUPLICATE` |
| Existing key, different `type` | Error `TYPE_CHANGE_NOT_ALLOWED` | Same |
| Same file uploaded again | All rows `SKIP_IDENTICAL` | Same |

**Process:**

1. **Upload** (JSON, max 20 MB, max 5,000 records per file). File SHA-256 recorded; uploading a file identical to a committed batch shows "This exact file was already imported on <date>" with option to continue (it will skip everything).
2. **Validate (dry run, background job):** JSON Schema, codes resolution, Unicode checks, KaTeX/mhchem render of every rich field, asset references, duplicate checks, per-row action prediction. No question rows written. Results stored in `ImportRow`.
3. **Preview:** counts by action, errors and warnings grouped by code, first 50 rows renderable as student preview, filter by error.
4. **Commit (background job):** processes rows in order, one transaction per record. Rows with errors are skipped. Progress visible. Batch ends `COMMITTED` (all rows OK), `PARTIAL` (some errors) or `FAILED`.
5. **Report:** downloadable CSV/JSON of failed rows with messages, ready to fix and re-upload. **No row disappears silently.**
6. **Rollback (by batch):** runs as a background job, one transaction per question, inside the privileged rollback function (`SET LOCAL app.allow_version_delete = 'on'`).
   - **Reference check** for a Question created by the batch: it is *referenced* if any row exists in `Bookmark`, `UserQuestionState`, `MistakeEntry`, `MistakeReport`, `ExamQuestion`, `AttemptItem` (and therefore `ExamAttempt`), `TeacherPaperItem`, `PaperSnapshotSet.items` (jsonb containment on `questionId`), `QuestionAppearance` created by a **different** batch, `FamilyMember` added by a different batch, or `AttemptCorrectionNotice`. Referenced → **archive** (status `ARCHIVED`), never delete.
   - **Delete order** for an unreferenced Question (one transaction): (1) `UPDATE Question SET currentVersionId = NULL`; (2) delete this batch's `QuestionAppearance`, `QuestionAcademicMapping`, `FamilyMember` rows for it (reassigning a family representative first, D.4.1); (3) for each of its versions delete `McqAnswerKey` → `OptionExplanation` → `McqOption` → `QuestionExplanation` → `CqSubQuestionAnswer` → `CqSubQuestion` → `QuestionVersionAsset`; (4) delete `QuestionSearch`; (5) delete `QuestionVersion` rows; (6) delete `Question`. A `StimulusGroup` created by the batch is deleted last if no remaining question or version references it.
   - **Versions the batch added to an existing question:** a version is referenced if any `ExamQuestion`, `AttemptItem`, `QuestionAppearance.printedVersionId`, `PaperSnapshotSet.items`, `MistakeReport`, `UserQuestionState.lastVersionId` or `AttemptCorrectionNotice.newVersionId` points to it. Unreferenced → move `currentVersionId` back to the previous version, then delete the version's child rows in the order of step (3), then the version, then `refreshQuestionSearch`. Referenced → keep it and report.
   - Rollback is audit-logged and reported row by row ("deleted", "archived: used in 3 exam attempts", "version kept: in a teacher paper").

**Concurrency:** one committing batch at a time (pg-boss `singleton` policy on the import queue). Validation jobs may queue (max 3 queued; further uploads rejected with "Please wait for current imports").

### E.9 Text normalization

Applied by the CLI before import **and** re-applied by the server on import and on every editor save (server is the authority):

| Step | Rule |
| --- | --- |
| Unicode | Convert to NFC. This also normalizes composed letters such as য় (U+09DF) and ড়/ঢ় to their canonical sequences, so visually identical text compares equal |
| Invisible characters | Keep ZWJ/ZWNJ in stored text (they affect rendering); remove other zero-width and control characters except newline |
| Bijoy / ANSI | Reject (row error `BIJOY_DETECTED`) a Bengali-language field only when, **after removing math (`$…$`, `$$…$$`, `\ce{}`), numbers and ASCII scientific units/symbols**, the remaining text has no characters in U+0980–U+09FF **and** contains genuine Bijoy signatures: the characters `‡ ˆ ¨ Š ¯ ©` used inside words, or common Bijoy tokens such as `Av`, `Ges`, `K‡i`, `nq`, `Avwg`, `we`. Fields that contain only KaTeX math, numbers, units or English words are never flagged. The multiplication sign `×` and other math symbols are **not** Bijoy signatures. Borderline cases produce warning `BIJOY_SUSPECTED` instead of an error |
| Digits | Stored as written. `searchText` maps Bengali digits ০–৯ to 0–9 |
| Whitespace | Trim; collapse runs of spaces; max two consecutive newlines |
| Option labels | Strip leading labels like `ক)`, `(a)`, `A.` from option text; positions carry the label |
| `searchText` | NFC → digits to ASCII → lowercase Latin → remove ZWJ/ZWNJ → replace KaTeX source by its plain tokens (e.g. `\frac{a}{b}` → `a b`) → strip punctuation → collapse spaces |

### E.10 JSON import format

Full JSON Schema is in QUESTION_DATA_FORMAT.md (schemaVersion `1.0`). The file is an object with a header and a `records` array.

**MCQ example**

```json
{
  "schemaVersion": "1.0",
  "batchLabel": "Physics 1st Paper — Dhaka 2025 MCQ",
  "mode": "UPSERT",
  "records": [
    {
      "importKey": "hsc-phy1-dha2025-mcq-07",
      "type": "MCQ",
      "language": "BN",
      "isSample": false,
      "publish": false,
      "stem": "একটি বস্তুর ভর $2\\,\\text{kg}$ এবং বেগ $3\\,\\text{m s}^{-1}$ হলে এর গতিশক্তি কত?",
      "options": [
        { "text": "$3\\,\\text{J}$" },
        { "text": "$6\\,\\text{J}$" },
        { "text": "$9\\,\\text{J}$" },
        { "text": "$18\\,\\text{J}$" }
      ],
      "answer": { "correctOption": 3, "keySource": "BOOK_KEY" },
      "difficulty": "EASY",
      "marks": 1,
      "explanation": {
        "tier": 2,
        "concept": "গতিশক্তি $E_k = \\tfrac{1}{2}mv^2$",
        "reasoning": "$E_k = \\tfrac{1}{2} \\times 2 \\times 3^2 = 9\\,\\text{J}$",
        "misconception": "অনেকে $\\tfrac{1}{2}$ গুণ করতে ভুলে যায় এবং $18\\,\\text{J}$ লেখে।",
        "optionNotes": [
          "ভর ও বেগ শুধু গুণ করে অর্ধেক নেওয়া হয়েছে — সূত্র ভুল।",
          "$mv$ গুণফল — এটি ভরবেগ, গতিশক্তি নয়।",
          "সঠিক: $\\tfrac{1}{2}mv^2$ প্রয়োগ।",
          "$\\tfrac{1}{2}$ বাদ পড়েছে।"
        ],
        "sourceRef": "NCTB পদার্থবিজ্ঞান ১ম পত্র, অধ্যায় ৫",
        "origin": "AI_DRAFTED_HUMAN_EDITED",
        "generator": "content-cli 1.0 / model label",
        "styleGuideVersion": "1"
      },
      "mappings": [
        { "subject": "PHY", "paper": 1, "chapter": 5, "topic": "kinetic-energy", "primary": true }
      ],
      "appearances": [
        {
          "body": "DHA", "examKind": "HSC_BOARD", "year": 2025,
          "subject": "PHY", "paper": 1, "section": "MCQ", "set": null,
          "questionNumber": "7", "sortKey": 7, "marks": 1,
          "citation": "HSC 2025 Dhaka Board Physics 1st Paper MCQ, Q7"
        }
      ],
      "family": { "familyKey": "phy1-kinetic-energy-basic", "variantType": "NUMBERS_CHANGED" },
      "rights": { "rightsStatus": "OFFICIAL_EXAM_PAPER", "sourceType": "BOARD_PAPER", "sourceNote": null },
      "triage": {
        "status": "GREEN", "codes": [],
        "aiAnswer": 3, "aiConfidence": "HIGH",
        "humanCheckedBy": "RK", "humanCheckedAt": "2027-01-10T09:30:00+06:00"
      },
      "assets": [],
      "changeNote": null
    }
  ]
}
```

(The numbers in this example are illustrative test data, not verified board content.)

**CQ example**

```json
{
  "importKey": "hsc-chem1-raj2024-cq-03",
  "type": "CQ",
  "language": "BN",
  "stem": "নিচের বিক্রিয়াটি লক্ষ করো: \\ce{N2 + 3H2 <=> 2NH3} ; $\\Delta H = -92\\,\\text{kJ mol}^{-1}$\n\n![চিত্র: চাপ বনাম উৎপাদন](asset:sha256:3f9a…)",
  "subQuestions": [
    { "label": "KA",  "prompt": "লা-শাতেলিয়ার নীতি কী?", "marks": 1, "cognitiveLevel": "KNOWLEDGE",
      "answer": { "text": "<answer text>", "origin": "AI_DRAFTED_HUMAN_EDITED" } },
    { "label": "KHA", "prompt": "<prompt>", "marks": 2, "cognitiveLevel": "COMPREHENSION",
      "answer": { "text": "<answer text>", "origin": "HUMAN" } },
    { "label": "GA",  "prompt": "<prompt>", "marks": 3, "cognitiveLevel": "APPLICATION",
      "answer": { "text": "<answer text>", "origin": "AI_DRAFTED_HUMAN_EDITED" } },
    { "label": "GHA", "prompt": "<prompt>", "marks": 4, "cognitiveLevel": "HIGHER_ABILITY",
      "answer": { "text": "<answer text>", "origin": "AI_DRAFTED_HUMAN_EDITED" } }
  ],
  "mappings": [ { "subject": "CHEM", "paper": 1, "chapter": 4, "primary": true } ],
  "appearances": [
    { "body": "RAJ", "examKind": "HSC_BOARD", "year": 2024, "subject": "CHEM", "paper": 1,
      "section": "CQ", "questionNumber": "3", "sortKey": 3, "marks": 10,
      "citation": "HSC 2024 Rajshahi Board Chemistry 1st Paper CQ 3" }
  ],
  "rights": { "rightsStatus": "OFFICIAL_EXAM_PAPER", "sourceType": "BOARD_PAPER" },
  "triage": { "status": "YELLOW", "codes": ["CQ_ANSWER_UNREFERENCED"], "humanCheckedBy": "SA" },
  "assets": [ { "ref": "sha256:3f9a…", "file": "assets/chem1-raj2024-cq3.png", "altBn": "চাপ বনাম উৎপাদনের লেখচিত্র" } ]
}
```

Assets are uploaded with the JSON as a ZIP (`records.json` + `assets/`), or uploaded beforehand in the Admin media library and referenced by `sha256`.

**Passage MCQs** declare shared stimuli once in a top-level `stimuli` array (`stimulusKey`, `body`, optional `titleBn`, `assets`) and reference them from each member record with `"stimulus": {"stimulusKey": "...", "order": 1}`. **Multiple-completion MCQs** (বহুপদী সমাপ্তিসূচক) set `"mcqFormat": "MULTIPLE_COMPLETION"` and write statements `i.`, `ii.`, `iii.` on separate lines of the stem followed by the question line; options are the combinations ("i ও ii", "ii ও iii", …). Full rules and examples: QUESTION_DATA_FORMAT.md §2.1–2.2.

### E.11 Validation and error reporting

Every message has `level` (`ERROR` blocks the row, `WARNING` does not), a stable `code`, the `field` path (shown to users as a readable label, e.g. "Option গ"), and a plain Bengali/English text. Examples:

| Code | Level | Text shown (English) |
| --- | --- | --- |
| `REQUIRED_FIELD` | ERROR | Row 14: Option 3 is empty. |
| `KATEX_PARSE` | ERROR | Row 22: The formula in Explanation → Reasoning can't be read: "Undefined control sequence \fracc". |
| `MHCHEM_PARSE` | ERROR | Row 8: Chemical equation in Stem can't be read. |
| `UNKNOWN_CHAPTER` | ERROR | Row 3: Physics 1st Paper has no chapter 15. |
| `BIJOY_DETECTED` | ERROR | Row 40: Stem looks like Bijoy (ANSI) text. Convert it to Unicode first. |
| `ASSET_MISSING` | ERROR | Row 9: Image "chem1-q9.png" is not in the upload. |
| `HELD_DUPLICATE` | ERROR (resolvable) | Row 17 is the same as question Q4F8T2A. Choose what to do. |
| `NEAR_DUPLICATE` | WARNING | Row 18 looks similar (89%) to Q9P1M3D. |
| `NO_EXPLANATION` | WARNING | Row 30 has no explanation. |
| `TRIAGE_RED` | ERROR | Row 12 is marked Red by the content CLI (KEY_MISMATCH). Resolve it before import. |

### E.12 Sample question rules

- `isSample = true` questions are for development and testing.
- In production, sample questions are excluded from every public list, search, Board Questions, sitemap and count; only staff see them (with a "SAMPLE" badge).
- Production launch checklist includes: "zero sample questions published" (automated query).
- The Golden Dataset is not sample data: it contains real, hand-checked questions and is published.

### E.13 Verification and rights status

- Fields: `Question.verificationStatus`, `rightsStatus`, `sourceType`, `sourceNote`; `QuestionVersion.aiTriage`, `aiTriageCodes`, `humanCheckedBy/At`; explanation `origin`, `generatorLabel`, `styleGuideVersion`; appearance `verificationStatus`.
- Import maps triage to `verificationStatus`: GREEN with human check → `HUMAN_CHECKED`; GREEN/YELLOW without → `AI_TRIAGED`; no triage → `UNVERIFIED`.
- At launch no gate uses these fields. Admin lists can filter by them; the content progress dashboard reports them.
- Display to students [LD-PENDING]: default shows nothing about AI. PRD v2.0 suggested an "AI-assisted, human-reviewed" label; recommended default is a short line in the explanation footer "ব্যাখ্যা যাচাই করা হয়েছে · ভুল পেলে জানাও" only when `humanCheckedBy` is set, and an About page that honestly describes the AI-assisted drafting process. This avoids misleading concealment without cluttering every question.

---

## F. Offline AI Content Preparation CLI

### F.1 Purpose and boundary

A standalone command-line tool (`content-cli`) that runs on the operator's computer, outside the production system. It turns spreadsheets into import-ready JSON and uses AI to **triage**, not to approve.

- The CLI is a separate package in the repository (`tools/content-cli`) with its own dependencies. The production web app, Admin Panel and workers **must not import it**, must not depend on any AI SDK, and must not hold AI API keys. CI enforces this (dependency check: no AI SDK in `apps/web` or `apps/worker` lockfile scopes; secret scan for AI key patterns in deployment env files).
- AI API keys live only in the operator's local environment.
- Output is plain JSON plus a triage report. The import wizard treats CLI output like any other file.

### F.2 Commands

| Command | What it does |
| --- | --- |
| `content-cli sheet2json <sheet.xlsx|csv> -o batch.json` | Converts the team's spreadsheet template to the import schema |
| `content-cli normalize batch.json` | Applies E.9 normalization, writes `searchText` preview, flags Bijoy |
| `content-cli validate batch.json` | Schema check, code resolution against an exported academic structure file, KaTeX/mhchem render check, asset check |
| `content-cli solve batch.json` | AI solves each MCQ **without seeing the key**; for CQ, AI answers each sub-question independently |
| `content-cli compare batch.json` | Compares AI answers with book keys; computes triage |
| `content-cli explain batch.json` | AI drafts explanations and why-wrong notes from supplied source text and the style guide (only for records lacking human explanations) |
| `content-cli lint batch.json` | Explanation quality lint: filler phrases, length, missing option notes on Tier 2, unbalanced chemical equations, unit consistency, numeric recheck |
| `content-cli report batch.json -o triage.xlsx` | Coloured report (Green/Yellow/Red) with reasons, for the team |
| `content-cli apply-review triage.xlsx batch.json` | Reads the team's decisions (fixed key, confirmed, rejected) back into JSON with `humanCheckedBy` |
| `content-cli export batch.json -o import.zip` | Final import package; refuses if any Red remains. Runs the image step (F.7): `sharp` creates WebP derivatives of raster diagrams (max 800 px wide, aspect ratio kept, alpha preserved), keeps the original files in the package, and sanitizes SVGs separately |

Every command is deterministic except `solve` and `explain`, which record the model label and prompt version in each record.

### F.3 Independent solution versus book key

1. The book key (if any) is stored in `answer.correctOption` with `keySource` (`BOOK_KEY`, `BOARD_OFFICIAL`, `TEAM`, `NONE`).
2. `solve` sends the stem and options **without** the key and asks for the answer plus a short worked solution and a confidence level. For calculation questions, the CLI also asks for the numeric result and re-computes it where the formula is extractable.
3. Optionally (`--double`), a second independent solve with a different prompt or model runs for calculation and chemistry questions.
4. `compare` sets triage codes.

### F.4 Triage rules (Green / Yellow / Red)

| Status | Conditions (any one for Red; all for Green) |
| --- | --- |
| **GREEN** | Book key present; AI answer equals key with HIGH confidence; (if double solve) both agree; all validation passes; no lint errors |
| **YELLOW** | `NO_REFERENCE_KEY` with AI HIGH confidence and (if double) agreement; or AI agrees with key at MEDIUM confidence; or lint warnings only (style, length); or `CQ_ANSWER_UNREFERENCED`; or digits/labels normalized |
| **RED** | `KEY_MISMATCH` (AI ≠ key); `NO_REFERENCE_KEY` with AI LOW confidence or double-solve disagreement; `CALC_MISMATCH` (recomputed number ≠ chosen option); `KATEX_PARSE`/`MHCHEM_PARSE`; `BIJOY_DETECTED`; `ASSET_MISSING`; `CQ_SUBQ_MISSING_ANSWER`; `UNBALANCED_EQUATION`; `OPTION_DUPLICATE` |

### F.5 NO_REFERENCE_KEY handling

- Questions without any book or official key are never imported with an AI-only key silently.
- They are Yellow at best. A subject owner must confirm the answer in the review sheet (`keySource` becomes `TEAM`, `humanCheckedBy` set). If the owner is unsure, the record stays out of the batch.

### F.6 CQ sub-question checks

- Each sub-question must have a prompt, marks and (for import) an answer.
- AI answers each sub-question independently; `compare` checks key facts (numbers, named laws, final results) against the supplied answer and flags `CQ_SUBQ_DISAGREE` (Yellow) or, for calculations where the final value differs, `CQ_CALC_MISMATCH` (Red).
- Marks pattern check: total 10 and ক1/খ2/গ3/ঘ4 unless the record says otherwise (warning).

### F.7 Formula and diagram checks

- Every rich field is rendered with the same KaTeX version and options as the server (`throwOnError: true`, `strict: "warn"`, mhchem extension, a whitelist of macros). The CLI pins the same KaTeX package version as the app (shared `packages/content-format` workspace package exports the renderer configuration and normalization functions so both use identical code).
- Chemistry: `\ce{}` parse; balance check for simple equations (element counts both sides) → `UNBALANCED_EQUATION`.
- Diagrams: each `asset:` reference must exist; image dimensions ≥ 300 px wide; original file ≤ 2 MB; alt text required (Bengali).
- **Image optimization (export):** for PNG/JPEG/WebP sources, `sharp` produces a WebP derivative no wider than 800 px (never upscaled), aspect ratio preserved, **transparency preserved** (images with an alpha channel stay transparent; only images without alpha are encoded opaque — never blindly flattened onto white), quality 82, metadata stripped. Originals are kept unchanged in the package (`assets/original/…`) and stored in R2 as the source of record; the student site serves the derivative. SVGs are not rasterized: they are sanitized (scripts, event handlers, external references and `foreignObject` removed) and minified. The manifest records both files' sha256.

### F.8 Human review requirements

| Item | Requirement |
| --- | --- |
| Red | 100% human resolution before export (export refuses otherwise) |
| Yellow `NO_REFERENCE_KEY` | 100% human confirmation |
| Yellow other | Human confirms in the sheet (bulk confirm allowed per subject owner) |
| Green, calculation and chemistry | 10% random sample per batch checked by subject owner (sample chosen by CLI, seeded) |
| Green, factual | 5% sample (setting in CLI config) |
| First two batches per subject | 100% human check |
| AI explanations | Read by a human before export for all Tier 2 questions; Tier 1 sampled as above |

**AI triage is not verification.** Triage only sorts records by risk. A record counts as human-checked only when a named content member has confirmed it in the review sheet. The production `verificationStatus = VERIFIED` is reserved for the Phase 4 in-app workflow.

### F.9 Output and import readiness

A record is import-ready when: schema valid, no ERROR codes, triage not RED, every NO_REFERENCE_KEY confirmed, assets packaged. `export` writes `import.zip` and a `manifest.json` with counts, the CLI version, KaTeX version, model labels used and the sampling seed.

### F.10 Practical AI workflow recommendations

- Use a batch-processing API mode where the provider offers one (lower cost, no latency needs).
- Keep prompts versioned in the repository (`tools/content-cli/prompts/*.md`) and record `promptVersion` per record.
- Provide the AI with the relevant textbook excerpt when drafting explanations; forbid invented page numbers (`sourceRef` must be copied from the input or left empty — the CLI rejects AI-filled `sourceRef` not present in the source material).
- Chapter/topic classification suggestions: the CLI suggests mappings with confidence; humans accept in the sheet (`source = AI_SUGGESTED_ACCEPTED`).
- Duplicate suggestions offline: compute similarity against an exported list of existing questions' `searchText` (exported by the Admin "Export for CLI" action, which contains no answers), and pre-fill `family` suggestions for human confirmation.


---

## G. Exam Engine & Offline Behaviour

### G.1 Exam snapshots

- An **Exam** pins `questionVersionId` per `ExamQuestion` when it is published (platform/teacher) or created (custom/board paper).
- An **Attempt** copies those pins into `AttemptItem` rows at start, with the item order and option order for that attempt. The attempt is fully defined by its items. Nothing later (edits, archives, family changes) alters it.
- If a pinned version's Question is archived after the exam is published, existing and new attempts of that exam still use the pinned version (the exam is self-contained). Admin is warned in the exam editor.

### G.2 Question and option order

- `shuffleQuestions` and `shuffleOptions` per exam (custom exams: both on by default; board paper exams: questions in printed order, options in printed order by default; model tests: admin choice).
- Shuffles use a seeded PRNG (seed = attempt id). `optionOrder` stores option **ids** in display order.
- **Stimulus blocks:** before shuffling, items sharing a `stimulusGroupId` are grouped into one block (D.3.8). The question shuffle permutes blocks and single questions; inside a block, members keep `stimulusOrder`. Option shuffling still applies per question. Scoring stays per question.
- **Client option identifiers:** the client never receives database option ids. It receives per-attempt opaque keys `k1..k6` mapped server-side through `optionOrder`. Answers are sent as `{itemId, optionKey}`. This prevents linking options across attempts or to cached practice responses.
- Displayed labels follow content language (ক খ গ ঘ or A B C D) and display position.

### G.3 Marks and negative marks

- Per exam defaults (`marksPerCorrect`, `negativeMarksPerWrong`) copied into each `ExamQuestion` and `AttemptItem` so per-question overrides are possible.
- Scores are `numeric(7,2)`; final score may be negative only if the exam setting `allowNegativeTotal` is true (default false → floor at 0) [LD-PENDING].

### G.4 Server-authoritative time

- `startedAt = now()` on the server at attempt creation. `deadlineAt = min(startedAt + durationSeconds, exam.windowEndAt)`.
- Every attempt response includes `serverNow` and `deadlineAt`. The client computes `offset = serverNow − clientNow` at each response, **persists the latest offset in IndexedDB** (`savedServerOffset`), and displays `deadlineAt − (Date.now() + savedServerOffset)`.
- Client clock changes do not extend time; only the server decides. **Client timestamps are never used to decide anything for ranked exams.**

### G.5 Client timer and answer queue (IndexedDB)

- On start, the client stores the attempt (items, option keys, deadline) in IndexedDB keyed by attempt id. It contains no answers keys or explanations (none were sent).
- Each answer change creates a queue entry `{attemptId, itemId, optionKey|null, seq, leaseEpoch, adjustedAnsweredAt}` where `adjustedAnsweredAt = Date.now() + savedServerOffset` (an estimate of server time when the answer was chosen, immune to a wrong phone clock); `seq` is a per-attempt, per-device monotonically increasing integer persisted in IndexedDB.
- A random `deviceId` (UUID) is created once per browser profile and kept in IndexedDB/localStorage; it identifies the device for the lease (G.7).
- The sync loop sends pending entries in batches (max 50) on every change (debounced 800 ms), every 15 seconds, on `online` events, on visibility change, and before submit.
- If IndexedDB is unavailable (private mode on some browsers), the client falls back to in-memory queue and shows a warning: "এই ব্রাউজারে অফলাইন সেভ চলবে না — নেট চালু রাখো".

### G.6 Sequence numbers and idempotency

- Server endpoint `POST /api/attempts/{id}/answers` accepts `{deviceId, leaseEpoch, entries:[{itemId, optionKey|null, seq, adjustedAnsweredAt}]}`.
- **Lease check first:** if `deviceId ≠ ExamAttempt.activeDeviceId` or `leaseEpoch ≠ ExamAttempt.leaseEpoch`, the whole request is rejected with `409 DEVICE_SUPERSEDED` and nothing is written (event `DEVICE_SUPERSEDED_WRITE`).
- For each entry from the active device: resolve `optionKey` → option id via the item's `optionOrder`; upsert `AttemptAnswer` when `incoming.leaseEpoch > existing.leaseEpoch`, or when epochs are equal and `seq > existing.clientSeq`. Within one lease this is the single monotonic rule; stale or repeated entries are ignored but acknowledged. Already-accepted answers are never deleted by a device switch.
- Response: `{ackSeq: max seq applied or already seen, serverNow, deadlineAt, status}`. The client deletes queue entries with `seq ≤ ackSeq`.
- Repeating the same request any number of times produces the same state.
- Entries for items not in the attempt or with invalid keys → 422 for that entry; others still apply.

### G.7 Offline submission and reconnection

| Scenario | Behaviour |
| --- | --- |
| Offline mid-exam, back before deadline | Queue syncs; no data lost; indicator returns to "Saved" |
| Page refresh / browser crash | Client reloads attempt from server (`GET /api/attempts/{id}` returns items, saved answers as option keys, deadline, `activeDeviceId` match flag, `leaseEpoch`). Pending IndexedDB entries with seq > server ack are re-sent. Merge rule: highest seq per item wins (same device, same lease) |
| Second tab or device | Single Active Device Lease (G.7.1). The new tab/device sees a prompt and continues only after confirming; the previous device then gets `409 DEVICE_SUPERSEDED` and stops writing |
| User taps Submit while offline | Client marks attempt "submit pending" locally, keeps trying; shows "সাবমিট হবে নেট এলে — উত্তর ফোনে সেভ আছে". Submission request includes final queue |
| Deadline reached on client | Client stops accepting changes, flushes queue, sends submit |
| Deadline reached, client offline | Server auto-submits at `deadlineAt + graceSeconds` via sweeper job with whatever was saved. Late entries handled by G.8 |

#### G.7.1 Single Active Device Lease

No WebSockets or heartbeats are needed; the lease is checked on every write.

1. **First open:** `POST /api/attempts` (start) sets `activeDeviceId` to the starting device and `leaseEpoch = 1`.
2. **Another tab or device opens the attempt:** `GET /api/attempts/{id}` with a different `deviceId` returns the attempt data marked `deviceStatus: "OTHER_DEVICE_ACTIVE"` (no writes allowed yet). The client shows a bottom sheet: "পরীক্ষাটা অন্য একটা ডিভাইসে/ট্যাবে খোলা আছে। এখানে চালালে আগেরটা বন্ধ হয়ে যাবে, আর ওই ডিভাইসে নেট ছাড়া দেওয়া কিছু উত্তর থাকলে সেগুলো এখানে আসবে না।" Buttons: **"এই ডিভাইসে পরীক্ষা চালিয়ে যাও"** (primary) and "বাতিল".
3. **Confirm:** `POST /api/attempts/{id}/claim-device {deviceId}` runs `UPDATE "ExamAttempt" SET "activeDeviceId" = $device, "leaseEpoch" = "leaseEpoch" + 1, "activeDeviceSince" = now() WHERE id = $id AND status = 'IN_PROGRESS' AND now() < "deadlineAt" + grace RETURNING …` (atomic; event `DEVICE_CLAIMED`). The response returns all saved answers and the new `leaseEpoch`; the new device starts from server state with its own fresh `seq` counter.
4. **Superseded device:** its next sync (at most 15 s later, or on reconnect) receives `409 DEVICE_SUPERSEDED`. The client stops the sync loop, freezes the exam UI, keeps its local queue read-only, and shows "পরীক্ষাটা এখন অন্য ডিভাইসে চলছে।" with the count of answers that were not transferred and a button "এখানে আবার চালাও" (which repeats step 2–3).
5. **Abandoned or lost device:** recovery is the same claim flow from any device; no timeout is needed. Cancelling the prompt leaves the existing lease untouched.
6. **Submit:** only the active device may submit; a submit from a superseded device returns `409 DEVICE_SUPERSEDED`. A sweeper auto-submit ignores devices.

### G.8 Deadline and grace policy

- `graceSeconds` (setting, default **30 s**) covers network latency for saves sent just before the deadline. Entries received after `deadlineAt + graceSeconds` are not applied to ranked exams; they are logged as `LATE_REJECTED` events.
- **Unranked exams** (custom and board-paper exams the student made for themselves): late entries from the active device are accepted up to `unrankedLateSyncSeconds` (`AppSetting`, default **15 minutes**) after the deadline **if** `adjustedAnsweredAt ≤ deadlineAt`. Because `adjustedAnsweredAt` already corrects for the phone's clock offset (G.5), a wrong phone clock does not reject valid answers. Rationale: a student practising alone gains nothing by cheating; losing their work on a bad connection is the bigger harm.
- **Late-sync transitions (unranked only):** accepted late entries move an attempt from `AUTO_SUBMITTED` (stays) **or from `EXPIRED_EMPTY` to `AUTO_SUBMITTED`**, set `lateSyncApplied = true`, write `LATE_APPLIED`, and re-run scoring. Scoring is idempotent: it runs under `SELECT … FOR UPDATE` on the attempt and recomputes all totals from the stored answers, so duplicate syncs produce the same result and never double-count `UserQuestionState`, `MistakeEntry` or `DailyActivity` (those updates are computed as differences from the previous scoring of the same attempt, keyed by attempt id). After `deadlineAt + unrankedLateSyncSeconds` the sweeper sets `finalizedAt`; later entries are rejected (`LATE_REJECTED`) and an attempt never reopens.
- **Ranked model tests:** strict and server-authoritative: only entries received by `deadlineAt + graceSeconds` count; client timestamps are ignored. Ranked attempts get `finalizedAt` at auto-submit. Client is told before starting: "সময় শেষ হলে নেট না থাকলে শেষ সেভ হওয়া উত্তর গণনা হবে".
- Sweeper job (every 60 s) finds `IN_PROGRESS` attempts past `deadlineAt + graceSeconds`, auto-submits them (`submitSource = AUTO_SERVER_SWEEP`). Attempts with zero answers become `EXPIRED_EMPTY` (unranked ones can still become `AUTO_SUBMITTED` through late sync inside the window).

### G.9 Answer and explanation leakage prevention

**During an attempt (`IN_PROGRESS`), the client must never receive:** `McqAnswerKey`, `QuestionExplanation`, `OptionExplanation`, `CqSubQuestionAnswer`, `isCorrect`, `awardedMarks`, per-item correctness counts, or any data from which they can be derived (for example the practice check endpoint for the same question).

Controls:

1. **Separate tables** (D.3.3) and **separate DTO types**: `ExamItemDTO` is built by a function whose Prisma `select` lists allowed fields explicitly. No `include` of relations, no spreading of model objects.
2. **Response schema validation:** every exam endpoint validates its response with a strict Zod schema (`.strict()`), failing closed (500 + alert) if an unexpected field appears.
3. **Reveal/check lock:** while a user has an `IN_PROGRESS` attempt containing question X, `/api/practice/check` and `/api/questions/[publicCode]/reveal` for X return `409 IN_EXAM` ("আগে পরীক্ষাটা শেষ করো"). Public HTML never carries answers (K.7), so there is no other path to the key. The check is a single indexed query (`AttemptItem` join `ExamAttempt` where `status = IN_PROGRESS` and `userId`).
4. **No caching:** exam API responses send `Cache-Control: private, no-store`. The service worker never caches `/api/attempts/*` or `/api/practice/check`.
5. **HTML:** exam pages are client-rendered shells; server components for exam routes never render answer data. Lint rule forbids importing answer-key modules in `app/(exam)/**`.
6. **Bundle:** no answer data in static props or JS chunks (test greps built output for Golden Dataset keys and explanation strings).
7. **Logs:** exam request/response bodies are not logged.
8. **Timing:** save responses take the same code path regardless of correctness (correctness is not computed until submit).
9. **Review after submission:** answers and explanations become available only when attempt status is `SUBMITTED`/`AUTO_SUBMITTED`, and for model tests with `resultReleaseAt` only after that time.

### G.10 Duplicate question handling

- An exam cannot contain the same Question twice (unique constraint).
- Custom exam generation excludes other members of the same family marked `EXACT_REPEAT` and avoids more than one member of the same family unless the pool is too small (then allowed, labelled in admin preview only).
- Custom exam generation selects stimulus blocks whole (all published, non-`examOnly` members) or not at all; if a block would exceed the requested count, the generator picks another block or single questions, and may exceed the requested count by at most 2 to keep a block intact (shown as "২৬টি প্রশ্ন").
- If a pinned version and a newer version of the same question would both enter a snapshot (impossible by unique `questionId`), the constraint prevents it.

### G.11 Navigation, submission and scoring

- Free navigation (previous/next/grid) by default; `linearNavigation` option for model tests (no going back) [Phase 2: off by default].
- Mark for review is client-only state (stored in IndexedDB; not sent).
- Submit confirmation shows answered, unanswered and marked counts.
- `POST /api/attempts/{id}/submit` with final entries + `idempotencyKey` (uuid generated once per attempt on the client). The server locks the attempt row; if already submitted returns the existing result (200) — **one result regardless of how many submits**.
- Scoring in the same transaction; then updates `UserQuestionState`, `MistakeEntry`, `DailyActivity`.
- Result page shows score; review shows each item with the student's answer, correct answer, explanation, why-wrong notes and correction notices.

### G.12 Exam acceptance criteria

1. Leak test (N.7) passes for MCQ exams.
2. Offline 5 minutes mid-exam, return before deadline → all answers saved.
3. Offline at deadline (ranked) → answers saved up to last sync are scored; later entries rejected and logged.
4. Offline at deadline (unranked), reconnect within 15 minutes → answers made before the deadline are applied and rescored, even when the phone clock is 1 hour wrong; an `EXPIRED_EMPTY` attempt becomes `AUTO_SUBMITTED` with `lateSyncApplied`; the same late batch sent three times scores once; entries after the window are rejected and the attempt does not reopen.
5. Double submit, retry after timeout → one result.
5a. Opening the attempt on a second device shows the switch prompt; after confirming, the first device's saves and submit return `409 DEVICE_SUPERSEDED`; all answers accepted before the switch are preserved.
6. Client clock moved forward/back 1 hour → displayed remaining time unaffected.
7. Edit to a question after the attempt → attempt review unchanged except correction notice.
8. Practice check of a question in an open attempt → 409.

---

## H. Teacher Portal & PDF Engine (Phase 3)

### H.1 Teacher onboarding and permissions

- Any verified-email user can apply. Fields: full name, institution, subjects taught, mobile, optional proof (ID card photo or institution letter, stored privately in R2, deleted 90 days after decision).
- Admin approves/rejects with note. Approved → `TEACHER` role and free teacher plan entitlement. Suspension revokes paper generation and online exams; existing PDFs remain downloadable for 30 days.
- Teachers see only their own papers, exams, results and private questions.

### H.2 Paper Builder

- Create paper: type (MCQ or CQ), title, header fields, layout (1 or 2 columns, font size normal/large), number of sets (1–3).
- Add questions: browse by subject → paper → chapter/topic, by Board Questions (board/year), by family, or search; filters as C.5. "Add all from this board paper" button.
- Reorder (drag on desktop, up/down on mobile), remove, "Swap with a variation" (opens family members).
- Live total marks and question count; warnings: duplicates in family, archived questions.
- Draft auto-saves. Draft references Questions, not versions.
- Limits per plan: max questions per paper (MCQ 100, CQ 12 default) and max saved papers [LD-PENDING].

### H.3 MCQ and CQ paper behaviour

| Aspect | MCQ paper | CQ paper |
| --- | --- | --- |
| Outputs | Question PDF per set; Answer Key PDF per set | Question PDF per set only |
| Answer content | Answer key (option label per question number); optional explanation appendix [Phase 4] | **Never** any answer text |
| Sets | Shuffle question order and option order per set | Shuffle question order per set; sub-question order fixed |
| Numbering | 1..n per set | 1..n; sub-questions ক খ গ ঘ |

### H.4 Set A/B/C generation

- On Generate, the server creates a `PaperSnapshot`: pins the current version of every item, then creates `PaperSnapshotSet` rows. Set A keeps the teacher's order unless "shuffle all sets" is on; Sets B and C use seeded shuffles (seed = snapshot id + set code). **Stimulus blocks move as one unit** in every set, members in `stimulusOrder`, with the stimulus printed once above the block; the Paper Builder adds and removes a stimulus block as a unit.
- Each set stores `optionOrder` per MCQ item; the answer key for a set is computed from that order and the pinned version's `McqAnswerKey`.
- `snapshotHash` = SHA-256 of (paper header, layout, set count, ordered item version ids, shuffle settings, template version). Generating an unchanged paper yields the same hash and reuses the snapshot.

### H.5 PDF rendering

- **Input:** a render payload (H.6) → HTML from a fixed template (server-side React to static markup) with pre-rendered KaTeX HTML, mhchem output, and image URLs pointing to R2.
- **Fonts:** bundled in the PDF worker image: Noto Sans Bengali, Noto Serif Bengali, Hind Siliguri (all SIL Open Font License), KaTeX fonts, Inter. No web font downloads at render time.
- **Network isolation:** the page blocks all requests except the R2 media domain (Playwright `route` allow-list). Images are fetched with a 10 s timeout; failure → job fails with `ASSET_FETCH_FAILED`.
- **Layout:** A4, 12 mm margins, page numbers "পৃষ্ঠা x / y", header on first page, set label on every page; CSS `break-inside: avoid` on each question block so a stem and its options stay together; two-column mode uses CSS columns with the same rule.
- **Readiness:** wait for `document.fonts.ready` and all images `complete` before `page.pdf()`.

### H.6 Render payload and CQ answer exclusion

- The general **worker** (not the PDF worker) builds the render payload with a dedicated function per kind:
  - `buildMcqQuestionPayload(snapshotSet)` → stems, options (in set order), marks, header. No key.
  - `buildMcqAnswerKeyPayload(snapshotSet)` → question numbers and correct labels only.
  - `buildCqQuestionPayload(snapshotSet)` → stimulus HTML, sub-question prompts and marks. **Its Prisma query selects from `QuestionVersion` and `CqSubQuestion` only and never references `CqSubQuestionAnswer`.**
- Payload types are separate TypeScript types; `CqQuestionPayload` has no field that could carry answers. A Zod `.strict()` schema validates the payload before it is stored.
- The payload is stored in R2 (`render-payloads/<generationId>.json`, deleted after success + 24 h) and the PDF job carries only `generationId`.
- **The PDF worker connects to PostgreSQL with a restricted role** `pdf_worker` that has `SELECT/UPDATE` only on `PaperGeneration` (status columns) and the pg-boss schema, and **no privileges** on question, answer, explanation or user tables. Even a bug in the worker cannot read CQ answers.
- Tests: (a) payload for a CQ paper built from the Golden Dataset contains none of the CQ answer strings; (b) the `pdf_worker` role gets "permission denied" selecting `CqSubQuestionAnswer`; (c) the generated CQ PDF text (extracted with a PDF text tool in CI) contains none of the answer strings.

### H.7 PDF job queue and Playwright configuration

| Setting | Value |
| --- | --- |
| Queue | pg-boss queue `pdf-render`, policy `standard`, `retryLimit: 2`, `retryBackoff: true`, `retryDelay: 20`, `expireInSeconds: 120`, `retentionSeconds: 3600`, `deleteAfterSeconds: 7 days`, `warningQueueSize: 50`, `deadLetter: pdf-render-dead` |
| Worker concurrency | **1** (one `work()` handler, `batchSize: 1`, local concurrency 1) |
| Browser lifecycle | One Chromium instance per worker process, a new `BrowserContext` per job, closed after the job. Browser restarted every 50 jobs or when worker RSS > 700 MB |
| Launch args | `--disable-dev-shm-usage`, `--disable-gpu`, `--no-zygote`, `--font-render-hinting=none`; run as non-root in the official Playwright image; container `shm_size: 256m` |
| Job timeout | 90 s hard (page render + PDF). Over → kill context, fail job |
| Size limits | Max 60 pages per PDF; max payload 2 MB; else fail `TOO_LARGE` |
| Admission control | The API refuses to enqueue when the user has ≥ 3 queued/running generations or the system `pdf-render` queue has ≥ 100 waiting jobs (pg-boss only warns; the app enforces) |

### H.8 Quota reservation and consumption

- **Unit:** **one quota unit = one successful generation of a new PaperSnapshot** (all its sets: question PDFs and, for MCQ, answer keys). [LD-PENDING: founder decision §27.3 allowed "per PDF or per paper"; per paper snapshot is recommended because teachers think in papers and Set A/B/C should not cost triple.]
- **Limits:** `PlanFeatureLimit(featureKey = PDF_PAPER_GENERATION, period = MONTH)` per teacher plan, Asia/Dhaka calendar month.
- **Reserve** (on Generate, one transaction): find or create snapshot; if all files for this snapshot already exist and are not expired → no quota, return cached files. Else lock `QuotaCounter(user, feature, periodKey)` `FOR UPDATE`; if `consumed + reserved ≥ limit` → reject "এই মাসের পেপার সীমা শেষ"; else insert `QuotaReservation(RESERVED, expiresAt = now + 30 min)` (partial unique per snapshot stops double-click duplicates), `reserved += 1`, create `PaperGeneration` rows, enqueue jobs.
- **Consume (all-or-nothing):** when the last required generation row for the snapshot succeeds, one transaction sets the reservation `CONSUMED`, `reserved −= 1`, `consumed += 1`, and `PaperSnapshot.filesReadyAt = now()`. Only then does the builder show download buttons.
- **Release:** if any generation of the snapshot fails permanently or is cancelled → the other queued/running generations of that snapshot are cancelled, the reservation is `RELEASED`, `reserved −= 1`, and **no file of that snapshot is downloadable** (files already rendered stay in R2 and are reused if the teacher retries, so a retry re-renders only the failed parts; the retry makes a new reservation). A sweeper releases reservations past `expiresAt` the same way.
- **Partial files are never exposed:** the download endpoint checks `filesReadyAt` (H.10).
- **Downloads never consume quota.**
- **Period boundary:** a reservation made in March and consumed in April counts in March (periodKey stored on reservation).
- **Remaining display:** `limit − consumed − reserved`, shown in the builder.

### H.9 Cache behaviour and R2 storage

- Cache key: `(snapshotId, kind, setCode, templateVersion)` unique on `PaperGeneration`.
- PDFs stored at `pdf/<userId>/<snapshotId>/<kind>-<set>.pdf` in a **private** R2 bucket; lifecycle rule deletes after **90 days** (`AppSetting pdfRetentionDays`). A daily worker job marks generations whose `expiresAt` has passed as `EXPIRED` and clears the snapshot's `filesReadyAt`.
- **Free regeneration after expiry:** asking to download an expired snapshot **re-queues the existing `PaperGeneration` rows** (status `EXPIRED → QUEUED`, `regenerationCount += 1`), with no quota use (it is the same paper). `filesReadyAt` is set again when all rows succeed. To stop abuse of free re-renders, each teacher may trigger at most `AppSetting pdfFreeRegenerationsPerDay` (default **8**, configurable) free regenerations per Asia/Dhaka day; beyond that the builder says "আজকের ফ্রি রি-জেনারেশন সীমা শেষ, কাল আবার চেষ্টা করো".
- Changing the template version (layout fix) invalidates cache for new generations only.

### H.10 Authorized download

- `GET /api/papers/{snapshotId}/files/{kind}/{set}` checks the session user owns the snapshot (or is Super Admin) **and `PaperSnapshot.filesReadyAt IS NOT NULL`** (else `409 FILES_NOT_READY`), then returns a 302 to a **presigned R2 URL valid 5 minutes** with `Content-Disposition: attachment; filename="<title>-Set-A.pdf"`.
- Download events are counted (for analytics), never charged.

### H.11 Teacher online exams and private questions

- **Online exams:** teacher creates an Exam (`kind = TEACHER`) from a paper (MCQ only), sets window, duration, marks, negative marks, result release time, attempts; gets a link and 6-character join code. Students need an account. Results table (name, score, time), question-wise correct rate, CSV export. Same engine and leak controls as G.
- **Private questions:** teachers can add up to a plan-limited number of their own MCQs/CQs through a simplified editor (`ownerTeacherId` set, never public, never in search for others, never imported into the public bank automatically). [LD-PENDING: include in Phase 3 or defer to Phase 4; default include with limit 200 per teacher.]

### H.12 Concurrency and memory limits

- PDF worker container: `mem_limit: 900m`, `cpus: 1.0`, `pids_limit: 256`. Started only when Phase 3 is deployed (Compose profile `pdf`).
- One job at a time per container. Scaling = a second container (H.7 admission control unchanged) only when the measured trigger in M.12 fires.

---

## I. Payments, Plans & Entitlements

### I.1 Configurable plans

- Plans are rows (`Plan`) editable by Admin: names, price (BDT), duration in days **or** fixed end date (for "until HSC 2027 exam" plans), rank, purchasable flag, status.
- Retiring a plan hides it from purchase; existing entitlements continue.
- Price changes apply to new submissions only; `Payment.priceBdtSnapshot` records the price shown at submission.
- Proposed launch plans [LD-PENDING, research-based hypothesis]: Free Student (0); Premium Monthly BDT 149 / 30 days; Premium 6 Months BDT 499 / 180 days; Premium HSC 2027 BDT 799 / fixed end date. Teacher plans set before Phase 3.

### I.2 Feature limits

Feature keys are defined in code (enforcement points); values are data.

| featureKey | Meaning | Proposed Free | Proposed Premium |
| --- | --- | --- | --- |
| `GUEST_EXPLANATION_VIEWS` | Guest explanation reveals per day (applies to guests only; configured on Free plan row) | 10 | — |
| `EXAMS_PER_DAY` | Custom/board-paper exams started per day | 3 | unlimited |
| `MODEL_TEST_ACCESS` | Access to Premium-flagged model tests | off | on |
| `MISTAKE_PRACTICE_SESSIONS_PER_DAY` | "Practice my mistakes" sessions | 3 | unlimited |
| `BOOKMARK_MAX` | Saved bookmarks | 200 | unlimited |
| `CQ_ANSWER_VIEW` | CQ sub-question answers | on | on |
| `ANALYTICS_ADVANCED` | Chapter accuracy trends, frequency tables | off | on |
| `PDF_PAPER_GENERATION` (teacher) | Paper snapshots per month | 3 | 60 |
| `TEACHER_PRIVATE_QUESTIONS_MAX` | Private questions | 0 | 200 |
| `TEACHER_ONLINE_EXAMS_PER_MONTH` | Online exams | 2 | 30 |

Correct answers and basic explanations are never paywalled for logged-in students.

### I.3 Manual bKash Send Money flow

1. Student opens Premium, picks a plan.
2. Page shows: receiving bKash number (from `PaymentReceivingAccount`, copy button), **exact amount** ("ঠিক ৳৪৯৯ পাঠাও"), their **reference code** (6 characters, e.g. `HK7Q2M`) to type in bKash's reference field, and illustrated steps.
3. Student sends money in the bKash app, then enters **sender bKash number** (validated `^01[3-9]\d{8}$` after normalizing Bengali digits and stripping +88), **transaction ID** (validated `^[A-Z0-9]{8,12}$` after uppercase and trimming) and amount sent (pre-filled with the exact price, editable).
4. Server checks: email verified; plan purchasable; no `PENDING` or `APPROVED` payment with the same `trxId` (enforced by the partial unique index `payment_active_trx_unique`); user has < 3 `PENDING` payments; rate limit 5 submissions per hour. Creates `Payment(PENDING)` and `PaymentAuditLog(SUBMITTED)`. A `trxId` that appears only on `REJECTED` (or `REVERSED`) payments may be submitted again; the form shows the admin a "previously rejected" badge with the old rejection reason.
5. Student sees "যাচাই চলছে" with expected time (setting text, e.g. "সাধারণত ৬ ঘণ্টার মধ্যে").

### I.4 Admin approval and rejection

- Admin queue sorted oldest first; shows plan, expected amount, claimed amount (highlighted if different), sender number, trxId, reference code, submitted time, user's past payments.
- Admin checks the bKash statement on the receiving account (outside the system), then:
  - **Approve:** allowed when claimed amount ≥ expected price; if lower, approval requires an override reason. Transaction: lock payment `FOR UPDATE` → status must be `PENDING` → create `Entitlement` (I.6) → set `APPROVED`, reviewer, time → audit log. Second concurrent approval finds status `APPROVED` and returns "already approved" without a second entitlement (also guarded by `Entitlement.paymentId` unique).
  - **Reject** with reason enum: `TRX_NOT_FOUND`, `AMOUNT_MISMATCH`, `SENDER_MISMATCH`, `DUPLICATE`, `OTHER` + note shown to the student.
  - **Edit** a pending payment's plan or claimed amount (typo fixes) with audit before/after, instead of rejecting.
  - **Reopen** a rejected payment (e.g. trx found later) → back to `PENDING` with audit. The status update runs in a transaction; if another `PENDING`/`APPROVED` payment already holds the same `trxId`, the partial unique index rejects the update and the admin sees "এই ট্রানজেকশন আইডি দিয়ে আরেকটি পেমেন্ট চালু আছে" with a link to it.
  - **Reverse** an approved payment (refund or fraud): revokes the linked entitlement (`status = REVOKED`), audit logged, student notified.
- Approval/rejection notifies the student in-app (notice to that user) and by email if verified (transactional email provider, queued job with 3 retries; a failed email never blocks the approval).

### I.5 Duplicate submission protection

- Partial unique index on (method, trxId) for `PENDING` and `APPROVED` payments only. A second submission of a trxId that is pending or approved → "এই ট্রানজেকশন আইডি আগে ব্যবহার হয়েছে". If the same user resubmits their own pending trxId, the API returns the existing payment (idempotent) instead of an error. A mistyped or rejected trxId never blocks a later legitimate submission.
- Concurrency: two simultaneous submissions of the same trxId → the index lets exactly one insert succeed; the other gets the duplicate message. Approval locks the payment row (I.4), so a resubmitted trxId cannot be approved twice: approving requires `PENDING`, and only one `PENDING`/`APPROVED` row per trxId can exist.
- Client sends an `Idempotency-Key` per form submission; server stores it on the payment to return the same response on retries.

### I.6 Entitlement activation, expiry and stacking

- **New entitlement start:** `startsAt = max(now, latest endsAt of the user's active entitlements with the same or higher rank)`; `endsAt = startsAt + durationDays` or `fixedEndAt` for fixed-date plans (if `fixedEndAt < startsAt`, approval is blocked with a message to choose another plan).
- **Effective plan** at time t = the highest-rank entitlement with `startsAt ≤ t < endsAt` and `status = ACTIVE`; else the free plan.
- Entitlement checks happen on the server per request, using a small in-process cache per user (60 s, LRU max 5,000 users) of effective plan, roles and status. **One helper, `invalidateUserCache(userId)`, is called unconditionally after the committing transaction of all six actions: `approvePayment`, `reversePayment`, `grantEntitlement`, `revokeEntitlement`, `suspendUser`, `changeUserRole`.** The database is always the final authority: payment, quota, exam-start and admin actions re-read entitlements and roles inside their own transactions rather than trusting the cache. With a single app instance the in-process cache is exact; if a second instance is ever added, the cache TTL bounds staleness and the helper is extended to notify via PostgreSQL `NOTIFY`.
- Expiry needs no job: effective plan is computed by time. A daily job sends "expires in 3 days" notices.
- Downgrade behaviour: data is never deleted; limits apply to new actions.
- **Admin grant:** Admin may grant an entitlement (`source = ADMIN_GRANT`) with reason (audit logged).

### I.7 Transactional consistency

- Payment approval and entitlement creation are one transaction (D.10).
- Payment rows and entitlement rows are separate tables; reports join them by `Entitlement.paymentId`.
- `PaymentAuditLog` and `AuditLog` are append-only (database trigger).

### I.8 Billing period

- No auto-renewal (manual payments). Renewal = new payment; stacking rule I.6 extends access without overlap loss.
- Refund policy page states the rules [LD-PENDING]; reversals follow I.4.

### I.9 Future official payment gateway

- `Payment.method` enum and a `PaymentProvider` interface (`createCheckout`, `verifyCallback`, `queryStatus`) are defined now with one implementation (`BkashSendMoneyManual`, whose `createCheckout` returns instructions).
- A gateway adds: `providerPaymentId` (unique), webhook endpoint with signature verification, idempotent callback handling keyed by provider id, automatic approval through the same `approvePayment()` domain function used by admins. Entitlement logic does not change.

### I.10 Operational and compliance notes

- bKash publishes Send Money limits for personal accounts (for example a 50,000 BDT daily and 300,000 BDT monthly amount, 250 transactions monthly at the time of research). Collecting business payments to a personal account may conflict with bKash terms and may hit the monthly transaction count quickly. bKash offers a **Personal Retail Account (PRA)** for small businesses, which customers pay through QR or "Payment" rather than Send Money. **Decision for the founder:** use a PRA or merchant account as the receiving account if possible; the system supports any receiving number and the method label. Confirm with bKash before launch.
- **Admin workload estimate:** about 1–2 minutes per payment. Move to a gateway when approvals exceed **40 per day for 2 consecutive weeks** or the median approval time exceeds 6 hours.
- Sender numbers are personal data: masked in lists (`017••••3421`), full value visible on the payment detail page to Admins only.


---

## J. Admin Panel & Content Operations

Design goal: a non-technical content member can work all day without seeing an id, a JSON field or a stack trace. Admin is a separate route group (`/admin`) in the same Next.js app, desktop-first but usable at 360 px.

### J.1 Admin home (content progress dashboard)

- Counts: published / draft questions by subject and paper; questions without explanation; without chapter mapping ("Needs chapter"); open reports; pending payments (Admins); imports in progress.
- **Coverage grid:** rows = board, columns = year, cells = papers covered (e.g. "7/9"), colour by completeness against `ExamSource.expectedQuestionCount`. Clicking a cell opens the missing papers.
- Per-member activity (last 7 days: versions created, questions published, reports closed) — visible to Content Admin and Super Admin.

### J.2 Academic structure management

- Tree view: Level → Curriculum → Subject → Paper → Chapter → Topic, with drag-to-reorder within siblings, inline rename (Bengali and English), status toggle, slug auto-generation.
- Exam bodies list (boards, universities) with add/edit/archive.
- Exam sources: list filterable by body/year/subject; bulk create "all nine boards × year × papers" wizard for a new exam year.
- Guard rails: cannot delete a node with references; archive shows impact ("312 questions mapped").

### J.3 Question management

- **List:** search (same normalization as students), filters (subject, paper, chapter, status, type, has explanation, has mapping, triage colour, board/year, member who created, is sample), saved filters, columns chosen by user. Keyboard: `J`/`K` move, `Enter` open, `X` select, `/` search.
- **Editor:** left: form (stem, options with correct-answer radio, explanation fields, CQ sub-questions and answers, difficulty, marks, rights/source); right: **live student preview** (exactly the student renderer, mobile width toggle). Formula errors highlight inline as the user types (KaTeX client render in admin only). Image drop zone uploads to the media library.
- Saving: "Save as new version" requires a change type (dropdown in plain words: "Typo", "Answer key correction", "Explanation improved", "Formatting", "Other") and a short note.
- **Tabs on a question:** Content, Mappings (chapter/topic chips with picker), Appearances (list + add from exam source picker), Family (current family, members, add/move), Versions (history with visual diff and "Restore as new version"), Reports, Audit.

### J.4 Version management

- Visual diff between any two versions (rendered and source views).
- Restoring an old version creates a new version copying the old content (history stays linear and immutable).
- Answer key corrections show a confirmation: "This will show a correction notice on N past exam attempts."

### J.5 Bulk operations

- Select many questions → set chapter/topic (add or replace), publish, unpublish, archive, add to family, set difficulty, set rights/source.
- Each bulk action is stored in `BulkAction` with its inverse; **Undo** available for 24 hours from the action toast and from "Recent bulk actions". Undo of publish/mapping/status is supported; undo never deletes versions.
- Merge tool: "These two questions are the same printed question" → moves appearances from B to A, links B's mappings to A, archives B, records the merge in both audits. Allowed only when B has no exam/attempt references; otherwise suggests family link.

### J.6 Bulk import

- Wizard: Upload → Validate (progress) → Preview (counts, errors grouped by type, renderable rows, duplicate decisions) → Commit (progress) → Report (download failed rows).
- Plain-language messages (E.11). Fix-and-reupload flow is the norm; re-uploading is always safe (idempotent).
- Batch history with rollback button (Content Admin) and a rollback preview listing what will be deleted vs archived.
- "Export for CLI" produces the academic structure codes file and a no-answer `searchText` list for offline duplicate checks.

### J.7 Duplicate review queue

- Near-duplicate pairs (from import warnings and a weekly job over new questions) shown side by side with differences highlighted. Actions: Same printed question (merge, J.5), Variant (family + type), Different (dismiss; never suggested again for this pair).

### J.8 Reports queue

- Grouped by question, ordered by number of reporters and age. Shows report category, comment, version reported, student's answer if from an attempt.
- Actions: Fix (opens editor; saving offers to close linked reports as Fixed), Not a mistake (reason shown to reporter), Duplicate, Hide (copyright: immediate `HIDDEN_PENDING_REVIEW`).
- Target response time displayed (48 h); overdue highlighted.

### J.9 Payments, plans and quotas

- Payments queue as I.4, with search by trxId, sender number, reference code, user email.
- Plans editor with feature-limit table (featureKey rows, limit value, period), preview of the student Premium page.
- Receiving accounts editor.
- Entitlement viewer per user with grant/revoke (reason required).
- Teacher quota viewer (Phase 3): per teacher current period used/reserved/limit; manual adjustment creates an audit entry.

### J.10 Teacher management (Phase 3)

- Applications queue with documents viewer (presigned URLs), approve/reject with note, suspend/restore.

### J.11 Verification and rights configuration

- Settings page with switches (default off): `requireExplanationToPublish`, `requireChapterMappingToPublish`, `requireHumanCheckToPublish`, `requireReviewBeforePublish` (Phase 4). Turning a switch on shows the count of currently published questions that would fail it; it never unpublishes anything automatically.
- Rights/source fields editable in bulk; filter "rights unknown".

### J.12 Feature configuration

- Typed settings (`AppSetting`) grouped: Guest limits, Exam defaults (grace, late sync, questions per practice session), Search limits, Engagement (daily goal default, streak freeze), Payments (pending limit, expected approval text), PDF (retention days, queue caps), Notices.
- Each setting shows its default, description and last change (who/when). Changes are audit-logged.

### J.13 Content-team permissions

- Content Editor: create/edit questions (new versions), mappings, families, appearances on existing exam sources, publish in assigned subjects [LD-PENDING], handle reports.
- Content Admin: everything an editor can, plus import/rollback, academic structure, exam sources, merge, bulk publish across subjects.
- Five-member setup example: 1 Content Admin (team lead) + 4 Content Editors each assigned 2–3 papers.

### J.14 Audit logging

- Logged: every version creation, status change, mapping/family/appearance change, import commit/rollback, bulk action and undo, merge, settings change, role change, payment action, entitlement grant/revoke, teacher approval, quota adjustment, login of staff accounts.
- Audit viewer: filter by actor, entity (by public code), action, date. Export CSV (Super Admin).
- Retention 2 years in PostgreSQL, then archived to R2 (monthly job) as compressed JSONL.

---

## K. UX, Guest Access & SEO

### K.1 Mobile-first experience

- Designed at 360 px first; tested at 360, 375, 390, 430 px, tablet and desktop.
- Bottom navigation (students): হোম (Home), বোর্ড প্রশ্ন (Board Questions), অনুশীলন (Practice), পরীক্ষা (Exams), আমি (Me).
- One primary action per screen in the bottom third. Tap targets ≥ 48 px. Base content size 17 px, Bengali line height 1.7.
- Visual direction, colours, typography and microcopy: Research & Strategy Report Part 3 is the design brief; a DESIGN_SYSTEM.md with tokens is produced in Phase 2 slice P2-S1 from it.

### K.2 Performance budgets (budget Android, slow networks)

| Budget | Target |
| --- | --- |
| JS on question/list pages | ≤ 150 KB gzipped (initial) |
| JS on exam page | ≤ 200 KB gzipped (includes IndexedDB queue) |
| Fonts | Subset Bengali + Latin, ≤ 120 KB total first load, `font-display: swap` |
| LCP p75 (4G mobile) | ≤ 2.5 s; on Fast 3G ≤ 4 s |
| Interaction to Next Paint p75 | ≤ 200 ms |
| API p95 (list, question, check, save) | ≤ 300 ms server time |
| Images | WebP, lazy below fold, explicit width/height; data saver hides until tapped |

Math is pre-rendered HTML; KaTeX JS is not loaded on student pages.

### K.3 Guest preview limits [LD-PENDING]

Default rules:

| Action | Guest |
| --- | --- |
| Browse subjects, chapters, Board Questions, question lists (stems + options) | Unlimited (rate limits apply) |
| Reveal answer + explanation | 10 per day **per device** (`AppSetting guestRevealsPerDay`, default 10). Device = signed, HttpOnly `deviceId` cookie (1-year expiry); the counter lives server-side, keyed by `deviceId` and Asia/Dhaka date. If cookies are disabled, the reveal still works and a per-request anonymous counter is not possible, so the IP-range ceiling below is the only limit and a gentle "ফ্রি অ্যাকাউন্ট খুললে সীমা ছাড়াই দেখো" hint shows after 10 reveals in the session. **IP `/24` (IPv4) or `/56` (IPv6) is used only as a high anti-abuse ceiling** (`AppSetting guestRevealsPerIpRangePerDay`, default 250), never as the per-person limit, because many students share one carrier IP (CGNAT) |
| Practice sessions | 1 session of up to 10 questions per day |
| Exams, bookmarks, My Mistakes, reports history | Login required |
| CQ answers | Login required |

When a limit is reached: a bottom sheet "আরও দেখতে ফ্রি অ্যাকাউন্ট খোলো" with Google sign-in as the primary button; after sign-in the student returns to the same question with the action completed.

### K.4 Login prompts

- Never block reading a question. Prompt only at: limit reached, bookmark, exam start, report history, payment.
- Prompt is a dismissible bottom sheet, not a full-page wall.

### K.5 Board Questions navigation and chapter browsing

- As C.3 and C.2. Breadcrumbs on every page. Recent boards/years remembered per device.

### K.6 Search and filtering UI

- Search icon in the top bar on all student pages; full-screen search on mobile with recent searches (device-local).
- Filters in a bottom sheet with chips; applied filters shown as removable chips.

### K.7 SEO and public/private page behaviour

| Page | Public/indexed | Content in HTML |
| --- | --- | --- |
| Home, About, Pricing, legal pages | Yes | Full |
| Subject, paper, chapter, topic pages | Yes | Title, description, question count, first 10 question stems |
| Board paper page (`/board/[body]/[year]/[subject]/[paper]/[section]`, e.g. `/board/dhaka/2025/physics/1st-paper/mcq`) | Yes | All stems and options in printed order and each question's "Appeared in" list. **No correct answer, answer key, explanation, option note or CQ answer in the HTML or in any serialized page data.** A "উত্তর দেখো" tap calls the reveal API (subject to guest limits) |
| Question page (`/q/[publicCode]`, e.g. `/q/Q7K2M9P`) | Yes | Stem, options, "Appeared in". Answer and explanation load only on tap through the reveal API |
| Search results, dashboard, exams, bookmarks, mistakes, admin, teacher | No (`noindex`, disallowed in robots.txt) | — |

- **Answer delivery:** answers and explanations are served only by `GET /api/questions/[publicCode]/reveal` (browse view, no answer selected) and `POST /api/practice/check` (after the student's answer is recorded). Both are `Cache-Control: private, no-store`, rate-limited (L.4), counted against guest limits (K.3), and return `409 IN_EXAM` when the signed-in user has an `IN_PROGRESS` attempt containing that question. For students the tap feels instant: the reveal request is prefetched only after the tap starts, and the result animates in place; no modal, no login wall unless a guest limit is reached.
- Server-rendered with ISR (`revalidate` 1 hour; on-demand revalidation after publish). Cloudflare caches public pages (respecting `Cache-Control: public, s-maxage=3600, stale-while-revalidate=86400`); personal state loads client-side after hydration.
- **Canonical URL patterns** (lowercase ASCII slugs from the academic tables): board paper `/board/[body]/[year]/[subject]/[paper]/[section]` (e.g. `/board/dhaka/2025/physics/1st-paper/mcq`; all-board papers use `all-boards`; single-paper subjects use `paper` = `single`); question `/q/[publicCode]`; chapter `/hsc/[subject]/[paper]/[chapter]`. Query strings (filters) are never canonical; `<link rel="canonical">` always points to the clean path.
- **OpenGraph and link previews (WhatsApp, Facebook, Messenger):** every public page sets `og:title`, `og:description` (Bengali, ≤ 160 characters, e.g. "ঢাকা বোর্ড ২০২৫ · পদার্থবিজ্ঞান ১ম পত্র · ২৫টি MCQ — ব্যাখ্যাসহ অনুশীলন করো"), `og:url` (canonical), `og:type=website`, `og:locale=bn_BD`, `og:site_name`, and `og:image` 1200×630 JPEG. Board paper and chapter pages use a pre-generated image per page built from a template (title, board, year; no answers), generated by the worker at publish time and cached in R2/Cloudflare; question pages use the paper's image or a site default. `twitter:card=summary_large_image`. Previews never include answers.
- **Language metadata:** `<html lang="bn">` on Bengali pages (`lang="en"` for English-language question pages), `og:locale`, and `Content-Language` header to match.
- Structured data: `Quiz`/`Question` schema.org markup on board paper pages (questions and options only; no accepted answer, matching the no-answers-in-HTML rule); breadcrumbs markup.
- Sitemap index split by subject (max 10,000 URLs per file), regenerated nightly.
- Canonical URLs: one per question; board paper pages canonical to themselves; no duplicate question pages per board (the question page lists all appearances).
- Bengali `lang="bn"` on Bengali pages; `hreflang` not used until English UI pages have distinct content.

### K.8 Loading, empty and error states

Every screen defines all four states. Rules:

- Loading: skeleton only if the load exceeds 300 ms; never a spinner over existing content for background refreshes.
- Empty: friendly line + one action (e.g. "এই অধ্যায়ে এখনো প্রশ্ন নেই — অন্য অধ্যায় দেখো").
- Error: plain language + retry; no codes shown to students; a short reference id for support.
- Offline (non-exam): banner "অফলাইন — আগের দেখা পাতাগুলো দেখা যাবে"; cached pages via service worker for recently viewed public pages (max 50 pages, 20 MB).

### K.9 Accessibility

WCAG 2.1 AA contrast; focus states visible; options are real radio inputs with labels; correctness never shown by colour alone (icon + text); `prefers-reduced-motion` respected; KaTeX output includes MathML for screen readers.

---

## L. Security, Anti-Scraping & Performance

### L.1 Strict DTOs and API response schemas

- Every API route and server action has a Zod input schema and a Zod `.strict()` output schema. Output is built from explicit Prisma `select` objects in DTO builder functions (`toQuestionListItemDTO`, `toExamItemDTO`, …). Returning a Prisma model directly is forbidden (lint rule + review checklist).
- DTO modules are grouped by exposure: `dto/public`, `dto/student`, `dto/exam`, `dto/admin`, `dto/worker`. Only `dto/admin` and specific `dto/student` builders (practice check, review) may import answer-bearing selects.

### L.2 No answer-key leakage (all surfaces)

| Surface | Rule |
| --- | --- |
| Exam APIs | G.9 |
| Public SSR/ISR HTML, lists, search, board and question pages | No answer-bearing field at all (correct option, key, `isCorrect`, explanation, option notes, CQ answers), in HTML or serialized page props. Stems, options and appearances only |
| Reveal API (`/api/questions/[publicCode]/reveal`) | Returns key + explanation (MCQ) or sub-question answers (CQ, signed-in only) for one question; counted against guest limits; `409 IN_EXAM` during an open attempt containing that question; never returns `examOnly` questions outside the owner's submitted-attempt review |
| Practice check (`/api/practice/check`) | Records the answer first, then returns key + explanation for that one question; same `409 IN_EXAM` rule |
| Teacher CQ PDF | H.6 (payload type, restricted DB role, tests) |
| Teacher exam | Same as G |
| Export for CLI | No answers |
| Logs and errors | No request/response bodies for exam, practice-check or payment endpoints; error reports scrub fields named `answer`, `correct*`, `explanation*` |

### L.3 Server-side pagination and page sizes

- Cursor pagination (keyset on `(sortKey, id)`) for all lists. No `OFFSET` beyond page 1 in public APIs.
- Max page size: public 20, student 50, admin 100. Requests above max are clamped.
- No endpoint returns "all questions of a subject".

### L.4 Rate limiting (account-first)

- Identity order: user id (if logged in) → device cookie id → IP /24 (IPv4) or /56 (IPv6) as a weak signal, because mobile carriers share IPs (CGNAT).
- In-process token buckets (single app instance) with these defaults (settings):

| Endpoint group | Logged-in | Guest |
| --- | --- | --- |
| Question/list/board pages (API) | 600/h | 300/h per device, 3,000/h per IP range |
| Practice check / reveal | 400/h | guest limit K.3 per device; IP-range ceiling 250/day (configurable) |
| Search | 300/h | 30/h |
| Exam saves | 1,200/h per attempt | — |
| Auth (sign-in, reset) | 10/15 min per account and per IP range | same |
| Payment submit | 5/h | — |
| Report | 20/h | 3/h |

- Excess → 429 with friendly message and `Retry-After`.
- **Scraping signals:** sequential walking of question codes, very high distinct-question views per account per day (> 1,500, setting) → account flagged for review and throttled to 10% rate; no automatic ban.

### L.5 Cloudflare-friendly policies

- Proxy all traffic through Cloudflare (orange cloud). Origin accepts HTTPS only from Cloudflare IP ranges (Nginx allow-list updated by a weekly script) and uses a Cloudflare Origin Certificate.
- Use the free WAF managed rules and one rate-limiting rule on `/api/auth/*`. Bot Fight Mode off for `/api/*` if it breaks the app; on for HTML pages if acceptable after testing.
- Cache rules: cache public HTML per K.7; bypass cache for `/api/*`, `/admin/*`, `/teacher/*`, any request with the session cookie.
- Real client IP from `CF-Connecting-IP` only when the request comes from a Cloudflare range.
- **Trusted proxy headers:** the app trusts `X-Forwarded-Proto`, `X-Forwarded-Host` and `X-Forwarded-For` only from the reverse proxy in front of it (host Nginx on loopback or the Compose `nginx`), which sets them from Cloudflare's connection; any such header arriving from elsewhere is overwritten by the proxy. Better Auth is configured with `baseURL = https://<production domain>` and `trustedOrigins = [https://<production domain>]` (plus `www` if used) so Google OAuth callbacks and origin checks work behind Cloudflare and the proxy. Exact values live in `web.env` (DEPLOYMENT.md §2.2).

### L.6 Prisma query safety

- Only parameterized Prisma queries or `$queryRaw` tagged templates; `$queryRawUnsafe` forbidden (lint).
- Prisma connection limits: web `connection_limit=10`, worker `connection_limit=5`, pdf-worker role `connection_limit=2`; `pool_timeout=10`. Statement timeout 10 s for web role, 120 s for worker role (`ALTER ROLE … SET statement_timeout`).
- Every list query has an index (L.7); CI runs `EXPLAIN` checks on the main queries against a seeded database (no sequential scans on tables > 10,000 rows).

### L.7 PostgreSQL indexes (minimum)

- `Question(status, type)`, `Question(publicCode)` unique, `Question(importKey)` unique.
- `QuestionVersion(questionId, versionNo)` unique, `(duplicateHash)`, `(questionId, versionHash)`.
- `Question(stimulusGroupId, stimulusOrder)`.
- `QuestionAcademicMapping(chapterId, questionId)`, `(topicId)`.
- `QuestionAppearance(examSourceId, sortKey)`, `(questionId)`.
- `ExamSource(examBodyId, examYear, paperId)`.
- `QuestionSearch` GIN trigram on `searchText`, GIN on arrays.
- `UserQuestionState(userId, lastAnsweredAt desc)`, `MistakeEntry(userId, status, lastWrongAt desc)`.
- `ExamAttempt(userId, startedAt desc)`, partial unique open attempt, `(status, deadlineAt)` for the sweeper.
- `Payment(status, submittedAt)`, unique `(method, trxId)`.
- `AuditLog(entityType, entityId, createdAt)`, `(actorId, createdAt)`.

### L.8 Search optimization

- `QuestionSearch` holds only public, current-version text, keeping the trigram index small.
- **Main query (query length ≥ 4 normalized characters):** `WHERE isPublic AND $q <% searchText` (word-similarity operator, using the GIN trigram index; `pg_trgm.word_similarity_threshold` set per transaction from `AppSetting searchWordSimilarityThreshold`, default **0.35**) plus array filters, `ORDER BY word_similarity($q, searchText) DESC, latestYear DESC NULLS LAST, questionId LIMIT 21`.
- **Short-query fallback (2–3 normalized characters):** trigram matching is unreliable for very short strings, so the query uses `searchText ILIKE '%' || $q || '%'` (with `%`, `_` and `\` escaped). The GIN trigram index supports `ILIKE` for patterns with at least 3 characters; 2-character patterns cannot use it, so they are always combined with at least one indexed filter (subject or chapter, which the UI pre-fills from the current page) and capped at 21 rows. Same ordering.
- **Verification (P2-S3):** run `EXPLAIN (ANALYZE, BUFFERS)` for both paths on a realistic Bengali dataset (≥ 30,000 questions including the Golden Dataset) and record that the trigram index is used and p95 ≤ 300 ms; tune the threshold on real queries (target: "নিউটনের সূত্র" finds stems containing it among top 5).
- Precomputed counts for chapters and boards (cached aggregates) to avoid `COUNT(*)` on hot paths.

### L.9 Sensitive data masking

- Mask emails (`ra•••@gmail.com`) and phone numbers in admin lists; full values on detail pages for authorized roles only.
- Never log passwords, session tokens, OAuth tokens, trxIds with sender numbers together in plain logs (payment logs reference payment id only).
- Teacher proof documents in a private bucket, presigned access only, deleted after 90 days.

### L.10 Authorization checks

- One `authorize(user, action, resource)` helper per module; every server action and API route calls it before any data access. Default deny.
- Ownership checks on attempts, bookmarks, mistakes, reports, papers, payments (user id must match unless staff role allows).
- Tests: for each protected route, an automated test asserts 401 for guests and 403 for wrong roles/owners (generated from a route manifest).

### L.11 Other security controls

- Rich content sanitized at render time on the server (allow-list HTML from the Markdown renderer; KaTeX output trusted only from our renderer).
- CSP: `default-src 'self'`; images from self and the R2 media domain; no inline scripts except Next.js nonce-based; `frame-ancestors 'none'`.
- Cookies: `Secure`, `HttpOnly`, `SameSite=Lax`; CSRF protection on state-changing routes (Better Auth + origin checks for server actions).
- Uploads: type sniffing, size limits, SVG sanitization, images re-encoded.
- Dependencies: weekly automated update PRs; `npm audit` high/critical fails CI.
- Secrets in environment files on the VPS (`chmod 600`), never in the repository; separate DB roles per service.

### L.12 Audit logging

As J.14. Security-relevant events (staff logins, role changes, failed staff logins > 5 in 15 minutes) also raise an alert.


---

## M. VPS Deployment, Backup & Reliability

### M.1 Allocation (locked)

The VPS has 8 GB RAM and 160 GB SSD and hosts other websites. **This project is allocated 4 GB RAM and 60 GB disk.** The design must not assume it owns the server. Upgrades are recommended only when monitoring shows the need (M.12).

### M.2 Docker Compose service structure

| Service | Image | Responsibility | Phase |
| --- | --- | --- | --- |
| `web` | app image (Next.js standalone) | Student, admin and teacher UI; API routes; server actions | 1 |
| `worker` | same app image, `node dist/worker.js` | pg-boss jobs: import validate/commit, search/aggregate refresh, sweeper (attempts, reservations), correction notices, render-payload building, notices, R2 cleanup, monitoring snapshot | 1 |
| `pdf-worker` | Playwright-based image with fonts | Render PDFs, upload to R2 | 3 (profile `pdf`) |
| `db` | `postgres:17` | PostgreSQL | 1 |
| `backup` | small image with `wal-g`, `pg_dump`, `age`, `rclone` | WAL archiving helper and scheduled dumps/uploads (cron in container or host systemd timer running `docker compose run --rm backup`) | 1 |
| `migrate` | app image, `prisma migrate deploy` + SQL | One-off at deploy, then exits | 1 |
| `nginx` | `nginx:alpine` | TLS termination (Cloudflare Origin Cert), Cloudflare IP allow-list, gzip/brotli for non-cached assets, request size limits, maintenance page | 1 (see M.3) |

No Redis, no separate search engine, no separate monitoring stack inside the 4 GB.

**External services (outside the 4 GB allocation):** Cloudflare (DNS, WAF, cache), Cloudflare R2 (media, PDFs, backups), Google OAuth, a transactional email provider (verification, password reset, payment notifications; provider choice open), an external uptime monitor, optional Sentry. Each is configured only through environment variables (DEPLOYMENT.md).

### M.3 Shared reverse proxy (decision for the founder)

Other websites on the VPS likely already sit behind a host-level reverse proxy. Two supported options:

- **Option A (recommended if a shared proxy exists):** add a server block to the existing host Nginx that proxies to this project's `web` on a loopback port (`127.0.0.1:3100`). The project runs no Nginx container; the shared proxy's memory is outside this project's budget.
- **Option B:** the project's own `nginx` container (64 MB limit) on ports 80/443 — only if no other site uses those ports.

[Founder to confirm which applies; Compose supports both via a profile.]

### M.4 4 GB memory budget

All values are container hard limits (`mem_limit`) with `memswap_limit` equal to `mem_limit` (no swap use by containers).

| Service | Memory limit | CPU limit (assumes 4 vCPU host; adjust) | Key settings |
| --- | --- | --- | --- |
| db | 1,280 MB | 1.5 | M.6 |
| web | 768 MB | 1.5 | `NODE_OPTIONS=--max-old-space-size=512`; 1 instance |
| worker | 384 MB | 0.5 | `--max-old-space-size=256`; import commit processes records streaming, not whole-file in memory beyond 20 MB |
| pdf-worker (Phase 3) | 900 MB | 1.0 | Concurrency 1; restart browser on RSS > 700 MB |
| nginx (Option B only) | 64 MB | 0.25 | |
| backup (runs nightly, short) | 256 MB | 0.5 | Runs when traffic is lowest (03:30 Asia/Dhaka) |
| migrate (deploy only) | 256 MB | 0.5 | Exits |
| **Steady state Phase 1–2** | **2,432–2,496 MB** | | Leaves ~1.5 GB headroom inside 4 GB for backup, migrate, page cache spikes |
| **Steady state Phase 3** | **3,332–3,396 MB** | | Leaves ~600 MB headroom; backup/migrate fit; deploy at off-peak |

**Aggregate enforcement:** all project containers run under a dedicated systemd slice `hsc.slice` (`cgroup_parent: hsc.slice` in Compose, Docker using the systemd cgroup driver) with `MemoryMax=4G`, `MemoryHigh=3.8G`, `CPUQuota=200%` (2 of 4 vCPU; set from the real core count) and `IOWeight=50`. Even if a container limit is misconfigured, the project cannot exceed 4 GB or starve other sites. If the host can't use slices, the fallback is the per-container limits above (sum ≤ 4 GB) and a monitoring alert.

**Other limits:** `pids_limit` per container (web 256, worker 128, pdf 256, db 256); `ulimits nofile 65536`; `restart: unless-stopped`; `stop_grace_period` 30 s for web/worker (finish in-flight requests/jobs).

### M.5 Playwright worker isolation

- Separate container and image; not in the web process. Concurrency 1; job timeout 90 s; browser recycled (H.7).
- Restricted DB role `pdf_worker` (H.6); no access to answer tables or users.
- Temp files in a `tmpfs` mount (`/tmp`, size 256 MB); files deleted after upload; container restarts clear everything.
- Not started until Phase 3 (`docker compose --profile pdf up -d`).

### M.6 PostgreSQL configuration (1,280 MB container)

| Setting | Value | Reason |
| --- | --- | --- |
| `shared_buffers` | 320MB | ~25% of container memory |
| `effective_cache_size` | 768MB | Planner hint matching what the cgroup can cache |
| `work_mem` | 8MB | Low; many small queries |
| `maintenance_work_mem` | 64MB | Index builds and vacuum within limits |
| `max_connections` | 40 | web 10 + worker 5 + pdf 2 + migrate/backup/admin headroom |
| `max_wal_size` / `min_wal_size` | 1GB / 256MB | Disk budget |
| `wal_compression` | on | Smaller WAL |
| `archive_mode` / `archive_command` | on / WAL-G push to R2 | PITR (M.9) |
| `archive_timeout` | 300 | RPO ≤ 5 minutes under low traffic |
| `checkpoint_completion_target` | 0.9 | |
| `random_page_cost` | 1.1 | SSD |
| `autovacuum_max_workers` | 2 | |
| `log_min_duration_statement` | 500ms | Slow query visibility |
| `shared_preload_libraries` | pg_stat_statements | Query monitoring |
| `idle_in_transaction_session_timeout` | 60s | Prevent stuck transactions |
| `huge_pages` | off | Avoid host coupling |

No PgBouncer at launch (connection counts are small and fixed). Add PgBouncer only if a second app instance is added.

### M.7 Bounded queues, logs, temp files and images

| Resource | Bound |
| --- | --- |
| pg-boss jobs | Per-queue `retentionSeconds` (≤ 1 day for most queues), `deleteAfterSeconds` (≤ 7 days), `expireInSeconds` per job type, `warningQueueSize` alert; **application-level admission caps** (imports: max 3 queued; PDF: per user 3, system 100) because pg-boss does not reject on size |
| Docker logs | `json-file` driver with `max-size: 10m`, `max-file: 3` per container (≤ 30 MB each) |
| App logs | Structured JSON to stdout only (no log files inside containers) |
| PostgreSQL logs | stderr to Docker log driver (bounded above) |
| Temp files | `tmpfs` for `/tmp` in web (64 MB), worker (256 MB), pdf-worker (256 MB); import uploads streamed to R2 staging (`imports/<batchId>/`), deleted 30 days after commit |
| Next.js ISR/data cache | `web` runs with a read-only root filesystem, so the Next.js cache directory (standalone build: `/app/apps/web/.next/cache`, **path to be verified against the P1-S1 Dockerfile**) is a writable `tmpfs` of 128 MB. It is rebuilt after restarts (ISR pages regenerate on first request; Cloudflare keeps serving cached copies meanwhile). Counted inside the web container's 768 MB limit |
| Docker images | Pull only tagged releases; keep current + previous tag; weekly `docker image prune -af --filter "until=168h"` scoped to this project's image names; never build on the VPS |
| AttemptEvent / AuditLog | Retention jobs (180 days / 2 years then archive to R2) |
| R2 render payloads | Deleted 24 h after success |
| R2 PDFs | Lifecycle 90 days |

### M.8 60 GB disk budget

| Use | Budget | Alert at |
| --- | --- | --- |
| PostgreSQL data | 20 GB | 14 GB |
| PostgreSQL WAL (local, before archive) | 2 GB | 1.5 GB |
| Docker images (project) | 6 GB | 5 GB |
| Container logs | 1 GB | — (bounded) |
| Backup staging (dump before upload; streamed where possible) | 8 GB | 6 GB |
| Temp/tmpfs overflow, misc | 3 GB | — |
| **Reserve** | 20 GB | Total usage alert 70% (42 GB) warning, 85% (51 GB) critical |

**Enforcing the 60 GB:** place the project's bind-mounted data (`/srv/hsc/pgdata`, `/srv/hsc/staging`) on a dedicated 60 GB volume (LVM logical volume, or an XFS project quota, or a loop-mounted ext4 image if neither is available). Docker images live in the shared `/var/lib/docker`; the image budget is enforced by pruning and monitored by size per project image. [Founder/host admin to choose the method available on the SSD Nodes VPS.]

### M.9 Backup workflow (R2)

- **Continuous WAL archiving** with WAL-G to a dedicated private R2 bucket (`hsc-backups`), encrypted client-side (WAL-G libsodium encryption key) before upload. Gives point-in-time recovery. The `db` container gets its WAL-G settings from a dedicated `env_file` `/srv/hsc/env/walg.env` (R2 endpoint, bucket prefix, backup-bucket access key, libsodium key; `chmod 600`; nothing else), so `archive_command = 'wal-g wal-push %p'` can authenticate. The `backup` container reuses the same file for base backups and restores; no secret is duplicated in another file.
- **Weekly base backup** (Sunday 03:30 Asia/Dhaka) via WAL-G.
- **Nightly logical dump** (`pg_dump -Fc`) → encrypted with `age` (public key on server; private key kept offline by the founder and in the CI secret for restore tests) → uploaded with `rclone` → local copy deleted after upload succeeds. Portable and independent of WAL-G.
- **R2 objects (media)**: R2 is the primary store; enable R2 bucket versioning or nightly `rclone sync` to a second bucket for media (small at launch) to protect against accidental deletion.
- **Encryption:** all backups encrypted before leaving the server; R2 credentials scoped to the backup bucket only (write + read for restore; no delete — deletion by lifecycle rules).

### M.10 Retention, checksums and health checks

| Backup | Retention |
| --- | --- |
| WAL + base backups | 14 days PITR window (2 weekly bases kept) |
| Nightly dumps | 7 daily, 4 weekly (Sunday), 6 monthly (1st) — via R2 lifecycle + naming |
| Audit archives | 5 years |

- Each dump upload writes a `.sha256` file; the backup job verifies the uploaded object's checksum by re-download of the hash and size comparison.
- Backup health check: a job records last successful WAL push time, last base backup and last dump in `SystemHealth`; alert if WAL push older than 30 minutes, base backup older than 8 days, dump older than 26 hours.
- **WAL archiver monitoring:** every minute the worker reads `pg_stat_archiver` (`archived_count`, `failed_count`, `last_failed_time`, `last_archived_time`). Any increase in `failed_count` raises an **immediate** alert (failed archiving makes PostgreSQL keep WAL files locally, which can fill the 60 GB volume). A second alert fires if local `pg_wal` size exceeds 1.5 GB.

### M.11 Restore testing, RPO and RTO

- **Monthly automated restore test** runs **off the VPS** in a scheduled GitHub Actions workflow: fetch latest dump from R2, decrypt, restore into a PostgreSQL service container, run integrity queries (row counts within expected ranges, `versionHash` recomputation on 100 random versions, foreign key check, latest payment and attempt timestamps), report pass/fail to the founder. This uses no VPS memory.
- **Quarterly PITR drill:** restore to a timestamp into a temporary database on a developer machine.
- **Targets:** **RPO ≤ 15 minutes** (WAL archiving with 5-minute timeout); **RTO ≤ 4 hours** (new VPS or same VPS: install Docker, pull images, restore base + WAL, switch DNS in Cloudflare). A written runbook (DEPLOYMENT.md) lists the exact steps.

### M.12 Monitoring and alerts

- **Resource monitor (in-allocation, tiny):** a worker job every minute reads container stats via the Docker API socket proxy (read-only) **or** a host cron script running `docker stats --no-stream` for project containers; stores per-container memory/CPU in `ResourceSample` (kept 30 days, 1-minute resolution for 7 days, 15-minute rollups after). Admin "System" page shows charts.
- **Database:** `pg_stat_statements` top queries, cache hit ratio, connections, table sizes, on the Admin System page.
- **External uptime check** (free tier of an external monitor or Cloudflare health check) on `/api/health` every minute.
- **Errors:** optional Sentry free tier with PII scrubbing; otherwise error logs + daily error digest email.
- **Alerts** (email/Telegram bot): container memory > 90% of its limit for 5 min; any OOM kill (Docker events); disk 70%/85%; backup staleness; **any increase in `pg_stat_archiver.failed_count` (immediate)**; `pg_wal` > 1.5 GB; search reconciliation corrected rows two nights in a row; transactional email failures > 5% in an hour; PDF queue wait > 5 min; 5xx rate > 2% for 5 min; failed staff logins.

**Upgrade triggers (recommend more resources only when these persist for 2 weeks):**

| Signal | Action |
| --- | --- |
| web memory p95 > 85% of limit or p95 latency > target with CPU > 80% | Rebalance limits inside 4 GB; then request a larger allocation |
| db cache hit ratio < 99% or memory > 90% | Increase db memory/shared_buffers |
| PDF wait p95 > 2 min at peak | Add second pdf-worker (needs ~900 MB) |
| Total project memory > 3.6 GB p95 | Request 6 GB allocation or dedicated VPS |
| Disk > 70% with growth projection < 90 days to 85% | Move PDFs/attempt archives, or request more disk |

### M.13 Health checks

- `web`: `GET /api/health` (process up) and `/api/health/ready` (DB reachable, migrations at expected version). Compose `healthcheck` uses `ready` every 30 s.
- `worker`: heartbeat row updated every 30 s; healthcheck reads it.
- `pdf-worker`: heartbeat + last successful render time.
- `db`: `pg_isready`.

### M.14 Deployment and rollback

- **Build:** GitHub Actions on merge to `main`: type check, lint, unit + integration tests, build Docker images (web/worker share one image; pdf-worker separate), push to GHCR tagged with git SHA and semantic version.
- **Deploy:** manual approval job (or founder runs a script) → SSH to VPS → `docker compose pull` → `docker compose run --rm migrate` → `docker compose up -d web worker` (and `pdf-worker` in Phase 3). Expected downtime 10–20 s for web restart; Nginx/host proxy serves a maintenance page on 502. Deploy at off-peak hours.
- **Migrations:** expand/contract only. A release never drops or renames a column that the previous release reads; destructive steps ship one release later. This keeps rollback safe.
- **Rollback:** `IMAGE_TAG=<previous> docker compose up -d web worker` (no down-migration). Previous image tag is always kept locally.
- **Environments:** `dev` (local Compose), `staging` (optional, on the developer's machine or a cheap temporary VPS; not on the shared VPS to protect the allocation), `prod`.

---

## N. Testing Strategy

### N.1 Tools

Vitest (unit, integration), Testcontainers or Compose test PostgreSQL (integration), Playwright Test (E2E, 360 px and desktop projects), k6 (load), `pdftotext` + pixel diff (PDF), GitHub Actions CI.

### N.2 Test pyramid and gates

| Level | Scope | Gate |
| --- | --- | --- |
| Unit | Normalization, hashing, render config, scoring, shuffles, quota math, entitlement math, validators | Every PR |
| Integration | Real PostgreSQL: constraints, triggers, transactions, import, payment approval, quota, exam saves/submit | Every PR |
| E2E | Critical journeys on 360 px Chromium | Every PR (smoke), nightly (full) |
| Load/memory | Exam endpoints, import, PDF queue | Before each phase exit and before launch |
| Restore | Backup restore | Monthly (automated) |

### N.3 Golden Dataset (50 questions)

Hand-checked by the content lead in Phase 1. Must include: Bengali conjuncts and ZWJ/ZWNJ cases; য়/ড়/ঢ় composed and decomposed inputs; Bengali and English digits; inline and display KaTeX (fractions, vectors, integrals, matrices); mhchem equations with states, arrows and charges; a diagram image and an SVG; a table; 6-option MCQ; MCQ with options containing only formulas; CQ with all four sub-questions and a figure; a CQ with non-standard marks; **a passage (stimulus) group of 3 MCQs sharing one stimulus with a figure; two multiple-completion (বহুপদী) MCQs with i/ii/iii statements**; an `examOnly` question; a combined all-board (`ALL_BOARDS`) paper appearance and a short-syllabus paper; a raster diagram with transparency; two family members with different correct answers; one question with three appearances across boards and years; an unmapped board question; a question with two mappings; a Bijoy-encoded input (rejected); an English-language question. Used in unit, integration, E2E, leak and PDF tests.

### N.4 Required test suites

| Suite | Key cases |
| --- | --- |
| Database constraints | Unique keys (importKey, publicCode, trxId, family membership, appearance slot, open attempt, attempt item per question); FK restrict on delete; immutability triggers block UPDATE/DELETE on versions and answer tables; append-only audit tables; answer key option belongs to same version |
| Import idempotency | Same file twice → zero changes; content changed in UPSERT → one new version; CREATE_ONLY conflict; held duplicates; partial failure leaves other rows committed; rollback deletes unreferenced, archives referenced; concurrent commit blocked (singleton) |
| Versioning | Edit creates version N+1; attempts/appearances/papers keep old version; restore-as-new-version; correction notice creation for answer-key changes only |
| Exam answer-leak | N.7 |
| Offline sync | Out-of-order seq; duplicate batches; refresh mid-exam; offline 5 min; offline at deadline ranked vs unranked; two tabs; clock skew ±1 h; IndexedDB unavailable fallback |
| Exam scoring | Negative marking; unanswered; floor at zero; per-item marks; double submit; sweeper auto-submit; expired empty |
| Payment | Duplicate trxId; idempotent resubmit; concurrent approvals (two transactions) → one entitlement; approve after reject (reopen); reversal revokes; stacking start dates; fixed-end plan; amount below price needs override |
| Quota concurrency | 5 parallel generate requests with 1 unit left → 1 reservation; double-click same snapshot → one reservation; failure releases; sweeper releases expired; cached regeneration consumes nothing; month boundary |
| CQ answer exclusion | Payload builder output contains none of Golden Dataset CQ answer strings; `pdf_worker` role denied on answer tables; extracted PDF text contains no answer strings; CQ answers absent from guest pages and exam DTOs |
| PDF visual regression | Golden Dataset papers (MCQ 1-col, MCQ 2-col, CQ) rendered and compared to approved baselines (pixel diff threshold 0.1%); page breaks never split a question block |
| Bengali/formula/diagram rendering | Server renderer output snapshot tests; E2E screenshots at 360 px for Golden Dataset questions; font loading check (no fallback font for Bengali glyphs — assert computed font family) |
| Authorization | Route manifest: every route has guest/role/owner tests |
| Search | Bengali/English, digit equivalence, NFC variants, filters, cursor stability |
| Backup restore | N.2 restore workflow |
| Performance & memory | N.8 |

### N.4.1 Required tests for the v1.0.1 fixes

Each row is mandatory and is implemented in the slice shown. "Fix #" refers to the changelog in 0.6.

| Fix # | Test (automated unless stated) | Type | Slice |
| --- | --- | --- | --- |
| 1 | Public-page leak test (N.7) on SSR and ISR output, OG tags and JSON-LD; reveal and check return `409 IN_EXAM` for in-attempt questions; `examOnly` questions absent from browse, search, Board Questions, practice, sitemap and Paper Builder, present in a Model Test and in the owner's post-submission review only | E2E + integration | P2-S1, P2-S2, P2-S6 |
| 2 | Device lease: second device gets `OTHER_DEVICE_ACTIVE`; claim increments `leaseEpoch` atomically (two concurrent claims → one winner); superseded saves and submit → `409 DEVICE_SUPERSEDED` with nothing written; accepted answers preserved; new device's lower `seq` values apply under the new epoch | Integration + E2E | P2-S6 |
| 3 | Unranked late sync with phone clock ±1 h applies pre-deadline answers via `adjustedAnsweredAt`; `EXPIRED_EMPTY → AUTO_SUBMITTED` with `lateSyncApplied`; same late batch ×3 scores once and `UserQuestionState`/`MistakeEntry`/`DailyActivity` change once; entries after the window rejected and `finalizedAt` set; ranked exam ignores client timestamps | Integration | P2-S6 |
| 4 | Stimulus group import; block stays together and ordered in exam shuffle (1,000 seeds) and in Set A/B/C; custom exam selects whole blocks; editing a passage creates a new group and new member versions, old attempts render the old passage; multiple-completion MCQ renders i/ii/iii as a list | Unit + integration + PDF visual | P1-S4, P1-S6, P2-S6, P3 |
| 5 | Answer-key-only change in UPSERT → `NEW_VERSION`; explanation-only change → `NEW_VERSION`; identical file → `SKIP_IDENTICAL`; same stem/options with a different key under a new import key → `HELD_DUPLICATE` | Integration | P1-S6 |
| 6 | Rollback with each referencing table populated in turn (Bookmark, UserQuestionState, MistakeEntry, MistakeReport, ExamQuestion, AttemptItem, TeacherPaperItem, PaperSnapshotSet, other-batch appearance) → archive, no FK error; unreferenced question → deleted in the specified order with no FK error; added-version rollback restores the previous current version | Integration | P1-S6 |
| 7 | Search: 2–3 character queries (`বল`, `তাপ`, `pH`) find substring matches with a subject filter; a 3-word query finds a long stem via word similarity; `EXPLAIN` shows the trigram index on the realistic dataset; p95 ≤ 300 ms | Integration + manual EXPLAIN record | P2-S3 |
| 8 | Bijoy detector: true positives on Bijoy samples; no error for `×`, pure KaTeX, numbers, units, English text; `lastSelectedOptionId` stays correct after a new version reorders options | Unit + integration | P1-S6, P1-S7, P2-S2 |
| 9 | `ALL_BOARDS` seeded and browsable; board-paper import with a non-null `set` → `BOARD_SET_NOT_ALLOWED`; check constraint blocks a second board ExamSource for the same paper; short-syllabus filter shows only included chapters and matching papers | Integration + E2E | P1-S3, P1-S5, P2-S1 |
| 10 | Removing the representative member reassigns or clears `representativeQuestionId` in one transaction; `refreshQuestionSearch` called on every listed write; nightly reconciliation fixes a deliberately corrupted row and is idempotent on a second run | Integration | P1-S5, P2-S3 |
| 11 | Seeded and raw-SQL inserts provide explicit UUIDs; generated ids are version 7 (version nibble check); Prisma version pinned in `package.json` | Unit + CI check | P1-S1 |
| 12 | Rejected trxId can be resubmitted; pending/approved trxId cannot; two concurrent submissions of one trxId → one row; reopening a rejected payment while another active payment holds the trxId fails cleanly | Integration | P2-S8 |
| 13 | Each of the six actions calls `invalidateUserCache`; after approval the next request shows Premium; after suspension the next request is 401; after role removal admin routes return 403 immediately | Integration | P2-S8, P1-S2 |
| 14 | Guest reveal limit counted per `deviceId`; two devices behind one IP each get 10; cookies disabled → reveals continue until the IP-range ceiling; ceiling value read from `AppSetting` | Integration + E2E | P2-S1 |
| 15 | One failed set → no file of the snapshot downloadable (`409 FILES_NOT_READY`), reservation released; retry re-renders only the failed part; expired files → existing rows re-queued (`EXPIRED → QUEUED`) with no unique-constraint error and no quota use; per-day free-regeneration cap enforced | Integration | P3 |
| 16 | Container smoke test with `read_only: true`: an ISR page revalidates and writes its cache; Google OAuth callback succeeds behind the proxy with forwarded headers (staging or local proxy) | E2E (deploy smoke) | P1-S1, P1-S9 |
| 17 | Deploy check: `archive_command` succeeds with `walg.env`; forcing a failed archive raises the `pg_stat_archiver` alert within 2 minutes | Ops test | P1-S9 |
| 18 | Verification, password-reset and payment-status emails enqueue and send through the provider sandbox; provider failure retries 3 times and never blocks the action; SPF/DKIM/DMARC checklist recorded | Integration + manual checklist | P1-S2, P2-S8 |
| 19 | CLI export: WebP derivative ≤ 800 px, transparency preserved for an alpha PNG, original kept, SVG sanitized (script removed); public pages emit canonical URL, OG tags, `lang="bn"`; WhatsApp/Facebook preview checked manually once per template | Unit + E2E + manual | P1-S7, P2-S1 |

### N.5 Unit test focus

`normalizeText`, `buildSearchText`, `duplicateHash`, `versionHash`, Bijoy detector (true/false positives, including `×`, pure-math and unit-only fields), stimulus block shuffle, KaTeX/mhchem render wrapper error messages, seeded shuffle determinism, scoring, `effectivePlan(t)`, stacking dates, quota arithmetic, import action resolver, Zod DTO strictness.

### N.6 E2E journeys (360 px)

Guest → board paper → reveal answer → limit → sign in → returns to question; practice chapter → wrong answer → My Mistakes → master; custom exam with network toggled offline/online → submit → review; payment submission → admin approves → Premium visible; admin import wizard happy path and error path; report → fix → reporter sees Fixed; (Phase 3) teacher builds MCQ paper → generates A/B/C → downloads.

### N.7 Answer-leak test (automated, required)

For an exam built from Golden Dataset MCQs: start attempt, record every network response body, HTML document, JS chunk loaded, `localStorage`, IndexedDB contents and service worker cache entries until submission. Assert none contains: any correct option id, any correct option text in a position-identifying structure, any explanation or option-note string, fields named `correct*`, `isCorrect`, `answer*`, `explanation*`. Also assert practice-check and reveal for an in-attempt question return `409 IN_EXAM`. **Public-page leak test:** render every public board paper and question page of the Golden Dataset (SSR and the ISR output written to the cache) and assert no answer-bearing field or Golden Dataset explanation/answer string appears in the HTML, the serialized page props, the OpenGraph tags or the JSON-LD. Run on every PR touching exam, DTO, practice or public page code, and nightly.

### N.8 Performance and memory tests

- k6: 100 virtual users start an exam, save 25 answers each with random 5–20 s gaps, submit; thresholds p95 save < 500 ms, error rate 0%.
- During the test, sample container memory every 5 s; assert no container exceeds 90% of its limit and no OOM kills.
- Import 5,000-record file: worker stays < 384 MB; completes < 15 minutes.
- Phase 3: queue 30 PDF jobs; pdf-worker < 900 MB; one job at a time; average job < 20 s for a 25-question paper.

---

## O. Scope Control & Future Roadmap

### O.1 Included in v1 (Phases 1–3)

Everything in sections C–N marked Phase 1, 2 or 3.

### O.2 Feature-by-phase table

| Feature | P1 | P2 | P3 | P4 | Not planned |
| --- | --- | --- | --- | --- | --- |
| Academic structure (data-driven) | ✓ | | | | |
| Question/version/MCQ/CQ model | ✓ | | | | |
| Families, appearances, mappings | ✓ | UI | | | |
| Import pipeline + offline AI CLI | ✓ | | | | |
| Auth (email, Google) | ✓ | | | | |
| Guest browsing, Board Questions, practice, search | | ✓ | | | |
| Bookmarks, My Mistakes, reports | | ✓ | | | |
| Exams (custom, board paper, model tests) | | ✓ | | | |
| Dashboard, goal, streak, notices | | ✓ | | | |
| Manual bKash payments, plans, entitlements | | ✓ | | | |
| Admin Panel (full) | basic | ✓ | | | |
| Teacher portal, Paper Builder, PDFs, quotas | | | ✓ | | |
| Teacher online exams, private questions | | | ✓ | | |
| Verification workflow UI | | | | ✓ | |
| Payment gateway | | | | ✓ | |
| University Admission | | | | ✓ | |
| Referral | | | | ✓ | |
| Organizations | | | | ✓ | |
| Rescoring tool | | | | ✓ | |
| Phone OTP, notifications, email | | | | ✓ | |
| Dark mode, offline packs | | | | ✓ | |
| CQ answer PDFs | | | | decision | |
| Runtime AI, CQ auto-grading, video, OMR, native apps, ads, public leaderboards | | | | | ✗ (needs founder approval) |

### O.3 Deferred from PRD v2.0 on purpose

Referral (v2.0 P1) → Phase 4; ads (v2.0 P1) → not planned; admission model tests (v2.0 P1) and admission browsing (v2.0 P0) → Phase 4; Reviewer/Support roles → Phase 4 / merged into Admin; rescoring → Phase 4; batch audit approval UI → Phase 4 (CLI sampling replaces it); institutions/OMR (v2.0 P2) → Phase 4 / not planned; in-app notifications (v2.0 P1) → Phase 4 (notices cover launch).

### O.4 Must not be built prematurely

- Microservices, Kubernetes, Redis, Elasticsearch/Meilisearch, GraphQL, event sourcing.
- A generic rules engine for plans; feature keys + limits table is enough.
- Multi-tenant organization model before Phase 4.
- Multi-language content translation workflows.
- Real-time features (websockets) — polling is enough for queues and payments.
- Any abstraction "for future payment providers" beyond the single `PaymentProvider` interface.

### O.5 Business and legal risks carried by locked decisions

- **No verification gate at launch:** wrong answers can reach students. Mitigations: offline human checks (F.8), Report a mistake, fast fix flow, correction notices.
- **No source restrictions:** copying explanations or compilations from commercial guide books may create copyright claims. Mitigations: rights fields recorded, takedown action, original AI-drafted explanations preferred. Have content sources reviewed by a qualified person before public launch (not legal advice).
- **Manual bKash to a personal number:** terms and limit risk (I.10).
- **Minors' data:** collect minimal data; no ad targeting; consult a qualified adviser on guardian consent before launch.

---

## P. Claude Code Implementation Rules (CLAUDE.md)

The repository's CLAUDE.md file reproduces these rules verbatim and links to this PRD. Summary of binding rules:

1. **The PRD is the specification.** Read the relevant PRD sections before each slice. If the PRD is silent or ambiguous, stop and ask; never invent business rules.
2. **Never silently change schema or behaviour.** Any deviation from the PRD needs an explicit note in the PR and founder approval for business-rule changes.
3. **Never expose correct answers or explanations in exam mode.** Use DTO builders with explicit `select`; strict output schemas; run the leak test.
4. **No runtime AI.** No AI SDKs, API calls or keys in `apps/web`, `apps/worker`, `apps/pdf-worker`. AI exists only in `tools/content-cli`.
5. **QuestionVersion history is immutable.** Never update or delete versions or answer rows; create new versions.
6. **Transactions** for payments, entitlements, quotas, attempt start, submission, import records (D.10). Use row locks where specified.
7. **Validate every input** (Zod) and every import (schema + render + normalization).
8. **Strict TypeScript** (`strict`, `noUncheckedIndexedAccess`, no `any` in domain code), typed DTOs. UUIDv7 ids come from Prisma's client-side `uuid(7)` (pinned Prisma version); raw SQL inserts pass explicit UUIDs.
8a. **No answers in public HTML**: answers and explanations only via the reveal/check APIs (K.7, L.2).
9. **Authorize on the server** in every route and action via `authorize()`; default deny.
10. **No unnecessary abstractions**: no repository layers over Prisma, no generic base services, no new libraries without a stated need.
11. **Respect the 4 GB allocation**: no new long-running services; memory-conscious code (streaming imports, bounded caches, bounded queues); never build on the VPS.
12. **Tests for every critical business rule**, in the same PR.
13. **One vertical slice at a time** (B.1–B.3 slice IDs); a slice is done only when its Definition of Done passes.
14. **Do not start the next phase** until the current phase's exit criteria pass.
15. **Never treat sample data as verified**; never invent academic content.
16. **Report honestly**: what was done, what remains, which tests passed/failed. Never claim incomplete features are production-ready.

---

## Q. Open Decisions

Items needing founder confirmation. Each has a default so work is not blocked.

| # | Decision | Default in this PRD | Blocks |
| --- | --- | --- | --- |
| Q1 | Locked Decisions document contents (all **[LD-PENDING]** items) | Defaults as written | Final audit |
| Q2 | Gap Analysis recommendations | Independent risk analysis (0.4) | Final audit |
| Q3 | Guest preview limits | K.3 | Phase 2 |
| Q4 | Free vs Premium limits and prices | I.1, I.2 | Phase 2 |
| Q5 | CQ answer visibility (guest/free/premium) | Logged-in students | Phase 2 |
| Q6 | Negative marking defaults per exam type | 0 for board-paper/custom; admin-set for model tests | Phase 2 |
| Q7 | bKash receiving account type (personal vs PRA/merchant) | Any; recommend PRA | Phase 2 launch |
| Q8 | Shared host reverse proxy vs own Nginx | Option A if a proxy exists | Phase 1 deploy |
| Q9 | Disk quota method on the VPS | Dedicated LVM/loop volume | Phase 1 deploy |
| Q10 | PDF quota unit | Per paper snapshot | Phase 3 |
| Q11 | Teacher private questions in Phase 3 | Included, limit 200 | Phase 3 |
| Q12 | Content Editors may publish in assigned subjects | Yes | Phase 2 |
| Q13 | Staff 2FA | TOTP for Admin/Super Admin in Phase 2 | Phase 2 |
| Q14 | AI-assisted label shown to students | Footer note when human-checked + About page | Phase 2 |
| Q15 | Launch threshold if < 6,000 MCQs ready | Launch with honest empty states if ≥ 3,000 | Phase 2 launch |

---

## R. Consistency Audit

Re-run for v1.0.1 on 19 December 2026 across PRD ↔ DATABASE_SCHEMA.md ↔ DEPLOYMENT.md ↔ QUESTION_DATA_FORMAT.md ↔ CLAUDE.md.

### R.1 Audit checks

| # | Check | Result |
| --- | --- | --- |
| 1 | Every Locked Decision preserved | **Partial — pending document.** All principles quoted in the master prompt and PRD v2.0 §27 decisions are preserved (0.3). Full check after the Locked Decisions document arrives. |
| 2 | Gap Analysis risks addressed | **Pending document.** Independent analysis (0.4) plus the 19 v1.0.1 fixes. |
| 3 | No conflicting rules remain | Pass (R.2 lists 0 contradictions). |
| 4 | Four phases realistic | Pass with caveat: unchanged scope; v1.0.1 adds work mainly to P1-S4/S6 (stimulus, hashes, rollback) and P2-S6 (device lease); content volume remains the main schedule risk. |
| 5 | Data model supports all features | Pass: new features map to `StimulusGroup`, `SyllabusVariant(Item)`, `examOnly`, lease fields, `filesReadyAt`, `EXPIRED`. |
| 6 | CQ and MCQ answers cannot leak via exam, public pages or PDF | Pass: no answers in public HTML (K.7, L.2, N.7 public-page test); `409 IN_EXAM`; CQ PDF restrictions unchanged (H.6). |
| 7 | Question version history preserved | Pass: stimulus edits create new groups and versions; `lastSelectedOptionId`; rollback deletes only unreferenced rows. |
| 8 | Import, payment, quota, offline edge cases defined | Pass: E.8 (versionHash, rollback), I.5 (partial unique), H.8–H.9 (gate, expiry), G.7.1–G.8 (lease, late sync). |
| 9 | Architecture fits 4 GB / 60 GB | Pass: no new services; Next.js cache tmpfs (128 MB) sits inside web's 768 MB limit; email and OG images are external/R2. |
| 10 | Future features deferred clearly | Pass: B and O unchanged. |

### R.2 Cross-document link check

| Topic | PRD | DATABASE_SCHEMA | DEPLOYMENT | QUESTION_DATA_FORMAT | CLAUDE.md | Status |
| --- | --- | --- | --- | --- | --- | --- |
| examOnly | D.3.1, K.7, L.2 | `Question.examOnly` | — | `examOnly` field | No answers in public HTML rule | Consistent |
| Device lease | D.6, G.6–G.7.1 | `activeDeviceId`, `leaseEpoch`, `AttemptAnswer.leaseEpoch` | — | — | Exam device lease rule | Consistent |
| Late sync | G.4, G.5, G.8 | `adjustedAnsweredAt`, `finalizedAt`, `lateSyncApplied` | — | — | Exam device lease rule (ranked strict, idempotent scoring) | Consistent |
| Stimulus / বহুপদী | D.3.8, G.2, H.4 | `StimulusGroup`, `stimulusGroupId/Order`, `mcqFormat` | — | §2.1–2.2, §3 `stimuli`, `stimulus`, `mcqFormat` | Stimulus blocks rule | Consistent |
| Hashes | E.7, E.8 | `duplicateHash`, `versionHash` | — | §4 checks | Hashes rule | Consistent |
| Rollback order | E.8 step 6 | §2.2 `rollback_delete_question()` | — | — | — | Consistent |
| Search | C.5, L.8 | §2 indexes and query notes | — | — | — | Consistent |
| Bijoy | E.9 | — | — | §2 rich text, §4 | — | Consistent |
| Boards / syllabus | D.2, D.4.2–4.3, E.4 | `ALL_BOARDS` seed, `SyllabusVariant`, `board_paper_no_set` check | — | `set` null rule, `syllabusVariant` | Board appearances rule | Consistent |
| Representative / search sync | D.3.7, D.4.1 | §2.1 `release_family_member()`, §2.3 | — | — | Search rows rule | Consistent |
| UUIDv7 | D.1 | header note | — | — | Rule | Consistent |
| trxId | D.7, I.3–I.5 | partial unique index | — | — | — | Consistent |
| Cache invalidation | C.1, I.6 | — | — | — | Rule | Consistent |
| Guest limits | K.3, L.4 | `GuestRevealCounter` | — | — | — | Consistent |
| PDF gate / expiry | D.8, H.8–H.10 | `filesReadyAt`, `EXPIRED`, `regenerationCount` | — | — | — | Consistent |
| ISR tmpfs, proxy, auth origins | L.5, M.7 | — | §2, §2.1, §2.2 | — | — | Consistent |
| WAL-G env, archiver alert | M.9–M.12 | §3 `pg_monitor` grant to `app_worker` | §2, §2.1, §5, §7 | — | — | Consistent |
| Email provider | C.1, I.4, M.2 | — | §2.3 | — | — | Consistent |
| Images / SEO | F.2, F.7, K.7 | — | — | §1, §6 | — | Consistent |

**(a) Confirmed contradictions: 0.**

### R.3 Unresolved Open Decisions

Q1–Q15 (section Q) remain open and unchanged. New configurable defaults introduced in v1.0.1 are not decisions: `guestRevealsPerIpRangePerDay` (250), `guestRevealsPerDay` (10, was already the K.3 default), `searchWordSimilarityThreshold` (0.35), `pdfFreeRegenerationsPerDay` (8), `pdfRetentionDays` (90), `unrankedLateSyncSeconds` (900), `graceSeconds` (30). The transactional email provider choice is also open (DEPLOYMENT §2.3).

### R.4 Items to verify during P1-S1 (and where noted, later)

| Item | How to verify | When |
| --- | --- | --- |
| Next.js standalone cache directory path for the tmpfs mount | Inspect the built image (`.next/cache` location under the standalone output); update DEPLOYMENT §2 | P1-S1 |
| Prisma version with `uuid(7)` support | Pin it; unit test checks UUID version nibble | P1-S1 |
| Better Auth `baseURL` / `trustedOrigins` behind Cloudflare + proxy | Google OAuth round trip on staging or local proxy | P1-S2 |
| WAL-G binary in the `db` image and R2 compatibility | Push and fetch a WAL segment in staging | P1-S9 |
| pg_trgm `<%` and `ILIKE` index use on Bengali data | `EXPLAIN (ANALYZE)` record | P2-S3 |
| Host specifics (CPU count, shared proxy, disk quota method) | Q8, Q9 | Before first deploy |

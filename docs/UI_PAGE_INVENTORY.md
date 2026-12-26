# UI_PAGE_INVENTORY.md — HSC Question Bank & Exam Practice Platform

Version 1.0 (draft for founder review) · 19 December 2026 · Derived from PRD v1.0.1 (B, C, G, H, I, J, K, L, O, Q), DATABASE_SCHEMA.md v1.0.1, CLAUDE.md and DESIGN_SYSTEM.md v1.0. The PRD is authoritative.

**What this is:** the complete list of route-level pages (Section A) and overlays (Section B) across all four phases, the phase-by-phase visual preview protocol (Section C), and a coverage and quality audit (Section D). It is documentation only. No page, component or route exists yet.

**Conventions**

- **Route accuracy:** a route is marked *canonical* only when PRD v1.0.1 defines it (K.7: `/board/[body]/[year]/[subject]/[paper]/[section]`, `/q/[publicCode]`, `/hsc/[subject]/[paper]/[chapter]`; J: the `/admin` route-group prefix). Every other route is marked **[PROPOSED ROUTE — FOUNDER APPROVAL REQUIRED]**.
- **Counting:** each unique route is counted once, however many roles, states or tabs it has. Tabs that change a route segment (the board paper `[section]` MCQ/CQ tabs) belong to that one route. Modals, sheets, drawers, tabs and states are never counted as pages.
- **States** are always the six: Loading, Empty, Error, Success / Populated, Offline / Reconnecting, Permission Denied / Access Restricted. A state that cannot occur is marked `Not applicable (reason)`.
- **Components** named in *Layout* are defined in DESIGN_SYSTEM.md §4.
- **Tags:** `[LD-PENDING]`, Q1–Q15 (PRD §Q), `[PROPOSED — FOUNDER APPROVAL REQUIRED]`, `[PHASE-4-FUTURE]`. Previews use PRD defaults wherever a tag appears.
- **Slices:** `P1-S1`…`P1-S9`, `P2-S1`…`P2-S10`, Phase 3 (`P3`, PRD B.3 has no sub-slices), Phase 4 candidates. Backend-only slices (P1-S1 except the PRD-named maintenance page, P1-S4, P1-S5, P1-S7 CLI, P1-S9) have no web screens here.

---

## Section A — Route-level page inventory (Phases 1–4)

### A.0 Route map at a glance

| ID | Page | Route | Route status | Phase | Slice |
| --- | --- | --- | --- | --- | --- |
| PUB-01 | Home | `/` | PROPOSED — founder approval required | 2 | P2-S1 (guest view); P2-S4 adds signed-in resume card, goal ring, streak |
| PUB-02 | Board Questions entry (board chooser) | `/board` | PROPOSED — founder approval required | 2 | P2-S1 |
| PUB-03 | Board year list | `/board/[body]` | PROPOSED — founder approval required | 2 | P2-S1 |
| PUB-04 | Board subject list | `/board/[body]/[year]` | PROPOSED — founder approval required | 2 | P2-S1 |
| PUB-05 | Board paper chooser | `/board/[body]/[year]/[subject]` | PROPOSED — founder approval required | 2 | P2-S1 |
| PUB-06 | Board paper page | `/board/[body]/[year]/[subject]/[paper]/[section]` | Canonical (PRD) | 2 | P2-S1 (view); P2-S2 adds practice; P2-S6 adds "Take as exam" |
| PUB-07 | Question page | `/q/[publicCode]` | Canonical (PRD) | 2 | P2-S1 (view); P2-S2 (check/practice actions, Variations tab) |
| PUB-08 | Subject list | `/hsc` | PROPOSED — founder approval required | 2 | P2-S1 |
| PUB-09 | Subject page (paper list) | `/hsc/[subject]` | PROPOSED — founder approval required | 2 | P2-S1 |
| PUB-10 | Paper page (chapter list) | `/hsc/[subject]/[paper]` | PROPOSED — founder approval required | 2 | P2-S1 |
| PUB-11 | Chapter page | `/hsc/[subject]/[paper]/[chapter]` | Canonical (PRD) | 2 | P2-S1 (view); P2-S2 (practice) |
| PUB-12 | Topic page | `/hsc/[subject]/[paper]/[chapter]/[topic]` | PROPOSED — founder approval required | 2 | P2-S1 |
| PUB-13 | Search results | `/search` | PROPOSED — founder approval required | 2 | P2-S3 |
| PUB-14 | Pricing | `/pricing` | PROPOSED — founder approval required | 2 | P2-S8 |
| PUB-15 | About | `/about` | PROPOSED — founder approval required | 2 | P2-S1 |
| AUTH-01 | Sign in | `/login` | PROPOSED — founder approval required | 1 | P1-S2 (staff use in Phase 1; student styling in P2-S1) |
| AUTH-02 | Sign up | `/signup` | PROPOSED — founder approval required | 2 | P2-S1 (UI); account creation backend exists from P1-S2 |
| AUTH-03 | Forgot password | `/forgot-password` | PROPOSED — founder approval required | 1 | P1-S2 |
| AUTH-04 | Reset password | `/reset-password` | PROPOSED — founder approval required | 1 | P1-S2 |
| AUTH-05 | Email verification result | `/verify-email` | PROPOSED — founder approval required | 1 | P1-S2 |
| AUTH-06 | Devices (active sessions) | `/me/devices` | PROPOSED — founder approval required | 1 | P1-S2 (C.1 acceptance: sign out a device remotely) |
| STU-01 | Practice hub (অনুশীলন tab) | `/practice` | PROPOSED — founder approval required | 2 | P2-S2 |
| STU-02 | Practice session | `/practice/session` | PROPOSED — founder approval required | 2 | P2-S2 |
| STU-03 | Exams hub (পরীক্ষা tab) | `/exams` | PROPOSED — founder approval required | 2 | P2-S6 |
| STU-04 | Custom exam setup | `/exams/new` | PROPOSED — founder approval required | 2 | P2-S6 |
| STU-05 | Exam intro (model test / board-paper exam details) | `/exams/[examId]` | PROPOSED — founder approval required | 2 | P2-S6 |
| STU-06 | Exam attempt (Live Exam) | `/exams/attempt/[attemptId]` | PROPOSED — founder approval required | 2 | P2-S6 |
| STU-07 | Exam result | `/exams/attempt/[attemptId]/result` | PROPOSED — founder approval required | 2 | P2-S6 |
| STU-08 | Exam review | `/exams/attempt/[attemptId]/review` | PROPOSED — founder approval required | 2 | P2-S6 |
| STU-09 | Me hub / student dashboard (আমি tab) | `/me` | PROPOSED — founder approval required | 2 | P2-S7 |
| STU-10 | Subject progress detail | `/me/progress/[subject]` | PROPOSED — founder approval required | 2 | P2-S7 |
| STU-11 | My Mistakes (Mistake Notebook) | `/me/mistakes` | PROPOSED — founder approval required | 2 | P2-S4 |
| STU-12 | Bookmarks | `/me/bookmarks` | PROPOSED — founder approval required | 2 | P2-S4 |
| STU-13 | My reports | `/me/reports` | PROPOSED — founder approval required | 2 | P2-S5 |
| STU-14 | Notices | `/me/notices` | PROPOSED — founder approval required | 2 | P2-S7 |
| STU-15 | Settings | `/me/settings` | PROPOSED — founder approval required | 2 | P2-S4 (C.14) |
| STU-16 | Premium checkout (bKash manual) | `/premium/[planCode]` | PROPOSED — founder approval required | 2 | P2-S8 |
| STU-17 | Payment history | `/me/payments` | PROPOSED — founder approval required | 2 | P2-S8 |
| ADM-01 | Admin home | `/admin` | PROPOSED — founder approval required | 1 | P1-S2 (minimal landing: links to permitted screens); becomes the J.1 content progress dashboard in P2-S9 (same route, counted once) |
| ADM-02 | Academic structure tree | `/admin/academic` | PROPOSED — founder approval required | 1 | P1-S3 |
| ADM-03 | Exam bodies | `/admin/exam-bodies` | PROPOSED — founder approval required | 1 | P1-S3 |
| ADM-04 | New import (wizard) | `/admin/imports/new` | PROPOSED — founder approval required | 1 | P1-S6 |
| ADM-05 | Import batch history | `/admin/imports` | PROPOSED — founder approval required | 1 | P1-S6 |
| ADM-06 | Import batch report and rollback | `/admin/imports/[batchId]` | PROPOSED — founder approval required | 1 | P1-S6 |
| ADM-07 | Question list | `/admin/questions` | PROPOSED — founder approval required | 1 | P1-S8 (read-only list with "অধ্যায় নেই" (Needs chapter) filter, B.1 criterion 3); full list with saved filters, columns, bulk actions in P2-S9 (same route) |
| ADM-08 | Question preview (read-only) | `/admin/questions/[publicCode]` | PROPOSED — founder approval required | 1 | P1-S8 |
| ADM-09 | Question editor | `/admin/questions/[publicCode]/edit` | PROPOSED — founder approval required | 2 | P2-S9 |
| ADM-10 | New question | `/admin/questions/new` | PROPOSED — founder approval required | 2 | P2-S9 |
| ADM-11 | Exam sources | `/admin/exam-sources` | PROPOSED — founder approval required | 2 | P2-S9 (J.2). In Phase 1 the importer may create sources (QUESTION_DATA_FORMAT §4), so no Phase 1 screen |
| ADM-12 | Duplicate review queue | `/admin/duplicates` | PROPOSED — founder approval required | 2 | P2-S9 |
| ADM-13 | Recent bulk actions | `/admin/bulk-actions` | PROPOSED — founder approval required | 2 | P2-S9 |
| ADM-14 | Reports queue | `/admin/reports` | PROPOSED — founder approval required | 2 | P2-S5 |
| ADM-15 | Payments queue | `/admin/payments` | PROPOSED — founder approval required | 2 | P2-S8 |
| ADM-16 | Payment detail | `/admin/payments/[paymentId]` | PROPOSED — founder approval required | 2 | P2-S8 |
| ADM-17 | Plans list | `/admin/plans` | PROPOSED — founder approval required | 2 | P2-S8 |
| ADM-18 | Plan editor | `/admin/plans/[planId]` | PROPOSED — founder approval required | 2 | P2-S8 |
| ADM-19 | Receiving accounts | `/admin/payment-accounts` | PROPOSED — founder approval required | 2 | P2-S8 |
| ADM-20 | Users list | `/admin/users` | BUILT P2-S9b | 2 | P2-S9 |
| ADM-21 | User detail | `/admin/users/[userId]` | BUILT P2-S9b | 2 | P2-S9 (entitlement viewer from P2-S8) |
| ADM-22 | Notices admin | `/admin/notices` | BUILT P2-S9b | 2 | P2-S9 |
| ADM-23 | Model tests list | `/admin/model-tests` | BUILT P2-S6b (founder-directed route) | 2 | P2-S6 |
| ADM-24 | Model test editor | `/admin/model-tests/[examId]` | BUILT P2-S6b (founder-directed route) | 2 | P2-S6 |
| ADM-25 | Settings (feature, verification and system configuration) | `/admin/settings` | BUILT P2-S9b (with OV-29..OV-32, OV-44) | 2 | P2-S9 (J.11, J.12) |
| ADM-26 | Audit log | `/admin/audit` | BUILT P2-S9b | 2 | P2-S9 (J.14; audit table exists from P1-S2) |
| ADM-27 | System monitor | `/admin/system` | PROPOSED — founder approval required | 2 | P2-S10 (M.12 charts; the sampling script itself is P1-S9 and has no UI) [slice assumption, see §D.2] |
| TCH-01 | Teacher application | `/teacher/apply` | PROPOSED — founder approval required | 3 | P3 (H.1) |
| TCH-02 | Teacher home | `/teacher` | PROPOSED — founder approval required | 3 | P3 |
| TCH-03 | My papers | `/teacher/papers` | PROPOSED — founder approval required | 3 | P3 |
| TCH-04 | Paper Builder | `/teacher/papers/[paperId]` | PROPOSED — founder approval required | 3 | P3 (H.2–H.4) |
| TCH-05 | Paper snapshot (sets and downloads) | `/teacher/papers/[paperId]/snapshots/[snapshotId]` | PROPOSED — founder approval required | 3 | P3 (H.4, H.8–H.10) |
| TCH-06 | Online exams list | `/teacher/exams` | PROPOSED — founder approval required | 3 | P3 (H.11) |
| TCH-07 | Online exam setup | `/teacher/exams/[examId]` | PROPOSED — founder approval required | 3 | P3 |
| TCH-08 | Online exam results | `/teacher/exams/[examId]/results` | PROPOSED — founder approval required | 3 | P3 |
| TCH-09 | Private questions | `/teacher/questions` | PROPOSED — founder approval required | 3 | P3 (H.11) [LD-PENDING Q11] |
| TCH-10 | Private question editor | `/teacher/questions/[questionId]` | PROPOSED — founder approval required | 3 | P3 [LD-PENDING Q11] |
| TCH-11 | Teacher plan and quota | `/teacher/plan` | PROPOSED — founder approval required | 3 | P3 |
| TCH-12 | Join teacher exam | `/join/[code]` | PROPOSED — founder approval required | 3 | P3 (H.11) |
| TCH-13 | Teacher applications (admin) | `/admin/teachers` | PROPOSED — founder approval required | 3 | P3 (J.10) |
| TCH-14 | Teacher detail (admin) | `/admin/teachers/[userId]` | PROPOSED — founder approval required | 3 | P3 (J.9, J.10) |
| SYS-01 | Not found (404) | `Next.js `not-found` (any unmatched path)` | Framework/proxy page (no path to approve) | 1 | P1-S2 (first UI slice; student styling P2-S1) |
| SYS-02 | Server error (500) | `Next.js `error` / `global-error` boundary` | Framework/proxy page (no path to approve) | 1 | P1-S2 |
| SYS-03 | Access denied (403) | `Rendered by server authorization on protected routes (`forbidden` page)` | Framework/proxy page (no path to approve) | 1 | P1-S2 (B.1 criterion 9) |
| SYS-04 | Offline fallback | `/offline` | PROPOSED — founder approval required | 2 | P2-S1 (K.8 service worker) |
| SYS-05 | Maintenance page | `Static HTML served by the reverse proxy on 502 during deploys (M.2, M.14); not an app route` | Framework/proxy page (no path to approve) | 1 | P1-S1 infra (PRD-named page; static file, no app code) |
| SYS-06 | Privacy policy | `/privacy` | PROPOSED — founder approval required | 2 | P2-S10 |
| SYS-07 | Terms of use | `/terms` | PROPOSED — founder approval required | 2 | P2-S10 |
| SYS-08 | Refund policy | `/refund-policy` | PROPOSED — founder approval required | 2 | P2-S10 |
| SYS-09 | Copyright and takedown | `/copyright` | PROPOSED — founder approval required | 2 | P2-S10 [PROPOSED — FOUNDER APPROVAL REQUIRED: the PRD lists privacy, terms and refund pages; the takedown action exists (C.8, O.5) but no page is named] |

Phase 1 admin screens (PRD B.1) are ADM-01 (minimal landing), ADM-02, ADM-03, ADM-04, ADM-05, ADM-06, ADM-07 (read-only, Needs chapter) and ADM-08. The full admin screens of P2-S9 (editor, bulk actions, duplicates, users, notices, settings, audit, exam sources) are Phase 2 only. ADM-01 and ADM-07 keep their route and gain Phase 2 features; they are counted once, in Phase 1.

### A.1 Public / guest and SEO pages

#### PUB-01 · Home

| Field | Detail |
| --- | --- |
| Route | `/` — **[PROPOSED ROUTE — FOUNDER APPROVAL REQUIRED]** |
| Phase · Slice | Phase 2 · P2-S1 (guest view); P2-S4 adds signed-in resume card, goal ring, streak |
| Roles / access | Everyone. Guest and signed-in variants of the same route (counted once) |
| Purpose · primary action | Get to a board paper or chapter fast. Primary: "বোর্ড প্রশ্ন দেখো" (guest) / resume card "চালিয়ে যাও" (signed in) |
| Layout (360 px · 1280 px) | Mobile 360: top bar, recent board+year chips (device-local), Board Selector step 1 chips, three entry rows (বোর্ড প্রশ্ন, অধ্যায়ভিত্তিক অনুশীলন, আমার ভুলগুলো), one-line notice (pinned `Notice`), bottom nav. Signed in: Resume card, Today's goal ring, streak pill above entries. Desktop 1280: left rail, content 68ch, goal ring + streak in right column. No marketing hero |
| Entry · exit | Entry: direct, search engines, PWA icon. Exit: board chip → PUB-03 (tap 1 of 4), entry rows → PUB-09 / STU-01 / STU-11, resume card → last context |
| States | **Loading:** Skeleton after 300 ms matching the final layout<br>**Empty:** Guest: never empty (board list is seed data). Signed-in new user: no resume card; goal ring shows ০/৩০ with "আজ প্রথম প্রশ্নটা দিয়ে শুরু করো"<br>**Error:** Plain-Bengali error + "আবার চেষ্টা করো" + reference id (K.8); board chips still render from static HTML<br>**Success / Populated:** Populated board chips, entries, notice line<br>**Offline / Reconnecting:** Offline banner; service worker serves the cached copy if viewed before (K.8), else the Offline page<br>**Permission Denied / Access Restricted:** Not applicable (public page; signed-in widgets simply hidden for guests) |
| Preview mock data | Recent chips "ঢাকা ২০২৫ · পদার্থ ১ম", "রাজশাহী ২০২৪ · রসায়ন ২য়"; goal ১৮/৩০; streak ৫ দিন; notice "এইচএসসি ২০২৬ মডেল টেস্ট শুরু শুক্রবার রাত ৯টায়"; resume "পদার্থ ১ম · অধ্যায় ৩: গতিবিদ্যা · ১২/২০" |
| Open decisions | Q14 (AI-assisted footer note); streak freeze [LD-PENDING] |

#### PUB-02 · Board Questions entry (board chooser)

| Field | Detail |
| --- | --- |
| Route | `/board` — **[PROPOSED ROUTE — FOUNDER APPROVAL REQUIRED]** |
| Phase · Slice | Phase 2 · P2-S1 |
| Roles / access | Everyone |
| Purpose · primary action | Pick a board. Primary: board chip |
| Layout (360 px · 1280 px) | Mobile: Board Selector (recent boards first, nine boards, সকল বোর্ড, সব) as a wrapped chip grid, breadcrumbs. Desktop: chips + year preview column |
| Entry · exit | Entry: bottom nav বোর্ড প্রশ্ন, Home. Exit: chip → PUB-03. Same step as the Home board chips (Home path does not pass through this page) |
| States | **Loading:** Skeleton after 300 ms matching the final layout<br>**Empty:** Not applicable (boards are seed data)<br>**Error:** Plain-Bengali error + "আবার চেষ্টা করো" + reference id (K.8)<br>**Success / Populated:** Chips for 9 boards + সকল বোর্ড + সব<br>**Offline / Reconnecting:** Offline banner; service worker serves the cached copy if viewed before (K.8), else the Offline page<br>**Permission Denied / Access Restricted:** Not applicable (public) |
| Preview mock data | ঢাকা, রাজশাহী, কুমিল্লা, যশোর, চট্টগ্রাম, বরিশাল, সিলেট, দিনাজপুর, ময়মনসিংহ, সকল বোর্ড |
| Open decisions | None |

#### PUB-03 · Board year list

| Field | Detail |
| --- | --- |
| Route | `/board/[body]` — **[PROPOSED ROUTE — FOUNDER APPROVAL REQUIRED]** |
| Phase · Slice | Phase 2 · P2-S1 |
| Roles / access | Everyone |
| Purpose · primary action | Pick a year. Primary: year row |
| Layout (360 px · 1280 px) | Mobile: list rows (year in Bengali digits, paper count, সংক্ষিপ্ত সিলেবাস badge where `ExamSource.syllabusVariantId` is set), breadcrumbs. Desktop: same list in 68ch column |
| Entry · exit | Entry: PUB-02 / Home chip (tap 1). Exit: year → PUB-04 (tap 2) |
| States | **Loading:** Skeleton after 300 ms matching the final layout<br>**Empty:** Board with no published papers: "এই বোর্ডের প্রশ্ন এখনো যোগ হয়নি" + "অন্য বোর্ড দেখো"<br>**Error:** Plain-Bengali error + "আবার চেষ্টা করো" + reference id (K.8)<br>**Success / Populated:** Years descending, e.g. ২০২৫ … ২০১৮<br>**Offline / Reconnecting:** Offline banner; service worker serves the cached copy if viewed before (K.8), else the Offline page<br>**Permission Denied / Access Restricted:** Not applicable (public) |
| Preview mock data | ঢাকা: ২০২৫ (৯টি পেপার), ২০২৪ (৯টি), ২০২২ (৯টি, সংক্ষিপ্ত সিলেবাস) |
| Open decisions | None |

#### PUB-04 · Board subject list

| Field | Detail |
| --- | --- |
| Route | `/board/[body]/[year]` — **[PROPOSED ROUTE — FOUNDER APPROVAL REQUIRED]** |
| Phase · Slice | Phase 2 · P2-S1 |
| Roles / access | Everyone |
| Purpose · primary action | Pick a subject. Primary: subject row |
| Layout (360 px · 1280 px) | Mobile: five subject rows with available-paper counts. Desktop: same |
| Entry · exit | Entry: PUB-03 (tap 2). Exit: subject → PUB-05 (tap 3) |
| States | **Loading:** Skeleton after 300 ms matching the final layout<br>**Empty:** No papers for that year: honest empty line + back to years<br>**Error:** Plain-Bengali error + "আবার চেষ্টা করো" + reference id (K.8)<br>**Success / Populated:** পদার্থবিজ্ঞান, রসায়ন, উচ্চতর গণিত, জীববিজ্ঞান, আইসিটি<br>**Offline / Reconnecting:** Offline banner; service worker serves the cached copy if viewed before (K.8), else the Offline page<br>**Permission Denied / Access Restricted:** Not applicable (public) |
| Preview mock data | ঢাকা ২০২৫: পদার্থবিজ্ঞান (২টি পত্র) … |
| Open decisions | None |

#### PUB-05 · Board paper chooser

| Field | Detail |
| --- | --- |
| Route | `/board/[body]/[year]/[subject]` — **[PROPOSED ROUTE — FOUNDER APPROVAL REQUIRED]** |
| Phase · Slice | Phase 2 · P2-S1 |
| Roles / access | Everyone |
| Purpose · primary action | Pick 1st/2nd paper. Primary: paper row (lands on MCQ section by default) |
| Layout (360 px · 1280 px) | Mobile: paper rows (১ম পত্র, ২য় পত্র; ICT shows one row `single`), each with MCQ/CQ availability text. Desktop: same |
| Entry · exit | Entry: PUB-04 (tap 3). Exit: paper → PUB-06 (tap 4) — B.2 criterion 1 met |
| States | **Loading:** Skeleton after 300 ms matching the final layout<br>**Empty:** Paper missing: listed with "এখনো যোগ হয়নি" (honest, not hidden)<br>**Error:** Plain-Bengali error + "আবার চেষ্টা করো" + reference id (K.8)<br>**Success / Populated:** Two rows<br>**Offline / Reconnecting:** Offline banner; service worker serves the cached copy if viewed before (K.8), else the Offline page<br>**Permission Denied / Access Restricted:** Not applicable (public) |
| Preview mock data | পদার্থবিজ্ঞান ১ম পত্র · MCQ ২৫ · CQ ৮ |
| Open decisions | None |

#### PUB-06 · Board paper page

| Field | Detail |
| --- | --- |
| Route | `/board/[body]/[year]/[subject]/[paper]/[section]` — canonical (PRD K.7/J) |
| Phase · Slice | Phase 2 · P2-S1 (view); P2-S2 adds practice; P2-S6 adds "Take as exam" |
| Roles / access | Everyone (reveal counted against guest limit, K.3) |
| Purpose · primary action | Read the paper in printed order. Primary (sticky): "এই পেপার অনুশীলন করো"; secondary: "পরীক্ষা হিসেবে দাও" |
| Layout (360 px · 1280 px) | Mobile: breadcrumbs, title, badges (সংক্ষিপ্ত সিলেবাস / সকল বোর্ড), "২৫টির মধ্যে ২৩টি প্রশ্ন আছে" when incomplete, MCQ/CQ section tabs (each tab is the `[section]` segment), MCQ Question Blocks in Public/SEO mode, Passage blocks and Multiple-Completion blocks as authored, personal status dots after hydration (signed in). Desktop: 68ch column + sticky right column with question-number jump list |
| Entry · exit | Entry: PUB-05, search engines, shared links (OG preview). Exit: question number → PUB-07; practice → STU-02; exam → OV-14 Exam start sheet → STU-06 |
| States | **Loading:** ISR HTML arrives complete; personal status dots load after hydration with dot skeletons<br>**Empty:** Section with zero published questions: "এই পেপারের প্রশ্ন এখনো যোগ হয়নি" + "অন্য বছর দেখো"<br>**Error:** Plain-Bengali error + "আবার চেষ্টা করো" + reference id (K.8); reveal failure shows inline retry inside the block<br>**Success / Populated:** All stems/options/Appeared-in in printed order; no answer fields in HTML (K.7, N.7)<br>**Offline / Reconnecting:** Offline banner; service worker serves the cached copy if viewed before (K.8), else the Offline page; reveal disabled offline with "উত্তর দেখতে নেট লাগবে"<br>**Permission Denied / Access Restricted:** Guest limit → Guest limit sheet; reveal during own open exam → inline `409 IN_EXAM` lock notice; CQ answer tap by guest → Login prompt sheet [LD-PENDING Q5] |
| Preview mock data | ঢাকা বোর্ড ২০২৫ · পদার্থবিজ্ঞান ১ম পত্র · MCQ ২৫টি; Q1 "সরল দোলকের দৈর্ঘ্য চারগুণ করলে পর্যায়কাল কতগুণ হবে?" ক) ২ খ) ৪ গ) ১/২ ঘ) ১৬; a stimulus block (প্রশ্ন ১২–১৪) about projectile motion with a diagram; one বহুপদী question with i/ii/iii; one question with badge "৬ বার বোর্ডে এসেছে" |
| Open decisions | Q3 guest limits; Q5 CQ answer visibility; Q15 launch threshold (honest partial counts) |

#### PUB-07 · Question page

| Field | Detail |
| --- | --- |
| Route | `/q/[publicCode]` — canonical (PRD K.7/J) |
| Phase · Slice | Phase 2 · P2-S1 (view); P2-S2 (check/practice actions, Variations tab) |
| Roles / access | Everyone (reveal counted against guest limit); `examOnly` questions return 404 to the public (D.3.1) |
| Purpose · primary action | Understand one question. Primary: "উত্তর দেখো" (browse) or "চেক করো" after choosing an option (signed in) |
| Layout (360 px · 1280 px) | Mobile: breadcrumbs, badges, MCQ / Passage / Multiple-Completion / CQ block in Public/SEO mode, "কোথায় এসেছে" list in HTML, explanation tabs after reveal, Bookmark + "ভুল জানাও" row. Desktop: 68ch + right column (Appeared in, Variations) |
| Entry · exit | Entry: PUB-06, search, chapter pages, shared links. Exit: Appeared-in row → PUB-06; variation → another PUB-07; Report → Report sheet |
| States | **Loading:** ISR HTML complete; explanation area shows a 3-line skeleton during reveal (>300 ms)<br>**Empty:** Explanation missing → "ব্যাখ্যা শীঘ্রই আসছে"; no family → Variations tab hidden<br>**Error:** Plain-Bengali error + "আবার চেষ্টা করো" + reference id (K.8); removed question after grace → "এই প্রশ্নটা সরিয়ে নেওয়া হয়েছে"<br>**Success / Populated:** Stem, options, Appeared-in; after reveal: correct option + tabs<br>**Offline / Reconnecting:** Offline banner; service worker serves the cached copy if viewed before (K.8), else the Offline page; reveal disabled offline<br>**Permission Denied / Access Restricted:** Guest limit sheet; `409 IN_EXAM` inline notice; CQ guest → Login prompt sheet [LD-PENDING Q5] |
| Preview mock data | Q7K2M9P · "নিচের কোনটি ভেক্টর রাশি?" ক) কাজ খ) ক্ষমতা গ) সরণ ঘ) শক্তি · Appeared in: ঢাকা ২০২৫ প্রশ্ন ৭, যশোর ২০২৩ প্রশ্ন ১১ · explanation concept + why-wrong notes |
| Open decisions | Q3, Q5 |

#### PUB-08 · Subject list

| Field | Detail |
| --- | --- |
| Route | `/hsc` — **[PROPOSED ROUTE — FOUNDER APPROVAL REQUIRED]** |
| Phase · Slice | Phase 2 · P2-S1 |
| Roles / access | Everyone |
| Purpose · primary action | Pick a subject for chapter study. Primary: subject row |
| Layout (360 px · 1280 px) | Mobile: five rows with published-question counts. Desktop: same in 68ch |
| Entry · exit | Entry: Home entry row "অধ্যায়ভিত্তিক অনুশীলন", bottom nav অনুশীলন (via STU-01). Exit: PUB-09 |
| States | **Loading:** Skeleton after 300 ms matching the final layout<br>**Empty:** Not applicable (subjects are seed data)<br>**Error:** Plain-Bengali error + "আবার চেষ্টা করো" + reference id (K.8)<br>**Success / Populated:** Five subjects with counts<br>**Offline / Reconnecting:** Offline banner; service worker serves the cached copy if viewed before (K.8), else the Offline page<br>**Permission Denied / Access Restricted:** Not applicable (public) |
| Preview mock data | পদার্থবিজ্ঞান · ২,৪১০টি প্রশ্ন |
| Open decisions | None |

#### PUB-09 · Subject page (paper list)

| Field | Detail |
| --- | --- |
| Route | `/hsc/[subject]` — **[PROPOSED ROUTE — FOUNDER APPROVAL REQUIRED]** |
| Phase · Slice | Phase 2 · P2-S1 |
| Roles / access | Everyone |
| Purpose · primary action | Pick a paper. Primary: paper row |
| Layout (360 px · 1280 px) | Mobile: paper rows with counts and (signed in) completion %. Desktop: same |
| Entry · exit | Entry: PUB-08. Exit: PUB-10 |
| States | **Loading:** Skeleton after 300 ms matching the final layout<br>**Empty:** Paper with zero questions: shown with empty line, not hidden (C.2)<br>**Error:** Plain-Bengali error + "আবার চেষ্টা করো" + reference id (K.8)<br>**Success / Populated:** ১ম পত্র, ২য় পত্র<br>**Offline / Reconnecting:** Offline banner; service worker serves the cached copy if viewed before (K.8), else the Offline page<br>**Permission Denied / Access Restricted:** Not applicable (public) |
| Preview mock data | রসায়ন ১ম পত্র · ১,১২০টি প্রশ্ন · তোমার ২৩% |
| Open decisions | None |

#### PUB-10 · Paper page (chapter list)

| Field | Detail |
| --- | --- |
| Route | `/hsc/[subject]/[paper]` — **[PROPOSED ROUTE — FOUNDER APPROVAL REQUIRED]** |
| Phase · Slice | Phase 2 · P2-S1 |
| Roles / access | Everyone |
| Purpose · primary action | Pick a chapter. Primary: chapter row |
| Layout (360 px · 1280 px) | Mobile: chapter rows with counts and completion bar (signed in); first 10 stems not needed here (K.7 applies to chapter/topic pages). Desktop: same |
| Entry · exit | Entry: PUB-09. Exit: PUB-11 |
| States | **Loading:** Skeleton after 300 ms matching the final layout<br>**Empty:** Chapter with zero questions shows the empty line (C.2)<br>**Error:** Plain-Bengali error + "আবার চেষ্টা করো" + reference id (K.8)<br>**Success / Populated:** Ordered chapter list<br>**Offline / Reconnecting:** Offline banner; service worker serves the cached copy if viewed before (K.8), else the Offline page<br>**Permission Denied / Access Restricted:** Not applicable (public) |
| Preview mock data | অধ্যায় ৩: গতিবিদ্যা · ৩১২টি প্রশ্ন · ৪২% |
| Open decisions | None |

#### PUB-11 · Chapter page

| Field | Detail |
| --- | --- |
| Route | `/hsc/[subject]/[paper]/[chapter]` — canonical (PRD K.7/J) |
| Phase · Slice | Phase 2 · P2-S1 (view); P2-S2 (practice) |
| Roles / access | Everyone |
| Purpose · primary action | Browse or practise a chapter. Primary (sticky): "এই অধ্যায় অনুশীলন করো" |
| Layout (360 px · 1280 px) | Mobile: title, count, topic chips (if topics exist), first 10 stems in HTML then cursor "আরও দেখাও", filter button (opens Filter sheet). Desktop: 68ch + topic list column |
| Entry · exit | Entry: PUB-10, search engines. Exit: question → PUB-07; topic → PUB-12; practice → STU-02 |
| States | **Loading:** Skeleton after 300 ms matching the final layout<br>**Empty:** "এই অধ্যায়ে এখনো প্রশ্ন যোগ হয়নি। শীঘ্রই আসছে।" + "অন্য অধ্যায় দেখো" (K.8)<br>**Error:** Plain-Bengali error + "আবার চেষ্টা করো" + reference id (K.8)<br>**Success / Populated:** Stems list with badges<br>**Offline / Reconnecting:** Offline banner; service worker serves the cached copy if viewed before (K.8), else the Offline page<br>**Permission Denied / Access Restricted:** Guest practice beyond 1 session/day → Guest limit sheet (K.3) |
| Preview mock data | পদার্থ ১ম · অধ্যায় ৩: গতিবিদ্যা · টপিক: প্রক্ষেপক, বৃত্তাকার গতি |
| Open decisions | Q3 |

#### PUB-12 · Topic page

| Field | Detail |
| --- | --- |
| Route | `/hsc/[subject]/[paper]/[chapter]/[topic]` — **[PROPOSED ROUTE — FOUNDER APPROVAL REQUIRED]** |
| Phase · Slice | Phase 2 · P2-S1 |
| Roles / access | Everyone |
| Purpose · primary action | Browse a topic. Primary: "এই টপিক অনুশীলন করো" |
| Layout (360 px · 1280 px) | As PUB-11, scoped to a topic |
| Entry · exit | Entry: PUB-11 topic chip. Exit: PUB-07, STU-02 |
| States | **Loading:** Skeleton after 300 ms matching the final layout<br>**Empty:** Empty topic line + back to chapter<br>**Error:** Plain-Bengali error + "আবার চেষ্টা করো" + reference id (K.8)<br>**Success / Populated:** Stems list<br>**Offline / Reconnecting:** Offline banner; service worker serves the cached copy if viewed before (K.8), else the Offline page<br>**Permission Denied / Access Restricted:** Guest practice limit sheet |
| Preview mock data | টপিক: প্রক্ষেপক গতি · ৪৮টি প্রশ্ন |
| Open decisions | Q3 |

#### PUB-13 · Search results

| Field | Detail |
| --- | --- |
| Route | `/search` — **[PROPOSED ROUTE — FOUNDER APPROVAL REQUIRED]** |
| Phase · Slice | Phase 2 · P2-S3 |
| Roles / access | Everyone (guests 30 searches/hour, students 300/hour, C.5); `noindex` |
| Purpose · primary action | Find questions by words or filters. Primary: result row |
| Layout (360 px · 1280 px) | Mobile: opened from the full-screen search overlay; results list with highlighted snippet, subject/chapter, badges; active-filter pills; Filter sheet; cursor "আরও দেখাও"; guests see "২০+" not totals. Desktop: filters in a left column, results 68ch |
| Entry · exit | Entry: Search overlay submit, top bar. Exit: result → PUB-07 |
| States | **Loading:** Skeleton after 300 ms matching the final layout<br>**Empty:** "কিছু পাওয়া যায়নি। ফিল্টার কমিয়ে দেখো।" + reset; digits/punctuation-only query → helpful message (C.5)<br>**Error:** Plain-Bengali error + "আবার চেষ্টা করো" + reference id (K.8)<br>**Success / Populated:** 20 results per page<br>**Offline / Reconnecting:** Offline banner; service worker serves the cached copy if viewed before (K.8), else the Offline page; search itself needs the network: "খুঁজতে নেট লাগবে"<br>**Permission Denied / Access Restricted:** Rate limit reached → friendly "একটু পরে আবার খোঁজো" (no code shown) |
| Preview mock data | Query "নিউটন" → "নিউটনের ২য় সূত্র থেকে F = ma …" · পদার্থ ১ম · ঢাকা ’২৪ |
| Open decisions | None |

#### PUB-14 · Pricing

| Field | Detail |
| --- | --- |
| Route | `/pricing` — **[PROPOSED ROUTE — FOUNDER APPROVAL REQUIRED]** |
| Phase · Slice | Phase 2 · P2-S8 |
| Roles / access | Everyone (indexed, K.7) |
| Purpose · primary action | Compare Free and Premium. Primary: "প্রিমিয়াম নাও" on a plan (guest → Login prompt sheet) |
| Layout (360 px · 1280 px) | Mobile: plan rows (name, price, duration, what it includes from `PlanFeatureLimit`), honest line "বহুনির্বাচনি প্রশ্নের সঠিক উত্তর ও ব্যাখ্যা সবসময় ফ্রি" (I.2; scoped to MCQ in P2-S10a because CQ answers are Premium on chapters with a partial free preview). Offers: crossed-out `compareAtPriceBdt`, computed "% ছাড়" pill, promo badge, "শুধু প্রথমবার কেনার জন্য" note. Desktop: plans side by side (max 3 columns; no icon-card grid) |
| Entry · exit | Entry: plan-limit sheets, Me hub, footer. Exit: STU-16 |
| States | **Loading:** Skeleton after 300 ms matching the final layout<br>**Empty:** No purchasable plan → "এখন কোনো প্ল্যান কেনা যাচ্ছে না"<br>**Error:** Plain-Bengali error + "আবার চেষ্টা করো" + reference id (K.8)<br>**Success / Populated:** Plans from data<br>**Offline / Reconnecting:** Offline banner; service worker serves the cached copy if viewed before (K.8), else the Offline page<br>**Permission Denied / Access Restricted:** Not applicable (public); purchase needs sign-in |
| Preview mock data | ফ্রি ৳০ · প্রিমিয়াম মাসিক ৳১৪৯/৩০ দিন · ৬ মাস ৳৪৯৯ · এইচএসসি ২০২৭ পর্যন্ত ৳৭৯৯ |
| Open decisions | Q4 prices and limits [LD-PENDING] |

#### PUB-15 · About

| Field | Detail |
| --- | --- |
| Route | `/about` — **[PROPOSED ROUTE — FOUNDER APPROVAL REQUIRED]** |
| Phase · Slice | Phase 2 · P2-S1 |
| Roles / access | Everyone (indexed, K.7) |
| Purpose · primary action | Explain who makes the platform and how content is checked. Primary: none (static); link to Board Questions |
| Layout (360 px · 1280 px) | Mobile: text page, 68ch, headings, the AI-assisted content note (Q14). Desktop: same |
| Entry · exit | Entry: footer. Exit: Home, Board Questions |
| States | **Loading:** Not applicable (static content, no data fetch)<br>**Empty:** Not applicable (static content, no data fetch)<br>**Error:** Not applicable (static ISR page)<br>**Success / Populated:** Text<br>**Offline / Reconnecting:** Offline banner; service worker serves the cached copy if viewed before (K.8), else the Offline page<br>**Permission Denied / Access Restricted:** Not applicable (public) |
| Preview mock data | "প্রতিটি প্রশ্ন কনটেন্ট টিম হাতে যাচাই করে…" |
| Open decisions | Q14 |

### A.2 Authentication and account pages

#### AUTH-01 · Sign in

| Field | Detail |
| --- | --- |
| Route | `/login` — **[PROPOSED ROUTE — FOUNDER APPROVAL REQUIRED]** |
| Phase · Slice | Phase 1 · P1-S2 (staff use in Phase 1; student styling in P2-S1) |
| Roles / access | Guests; signed-in users are redirected |
| Purpose · primary action | Sign in. Primary: "Google দিয়ে চালিয়ে যাও"; secondary: email + password |
| Layout (360 px · 1280 px) | Mobile: logo, one-line value, Google button, divider, email/password fields, "পাসওয়ার্ড ভুলে গেছ?", link to Sign up (Phase 2). Desktop: centred 400 px column |
| Entry · exit | Entry: Login prompt sheet, admin routes for guests, top bar. Exit: return URL (same question with action completed, K.3), /admin for staff |
| States | **Loading:** Button loading state<br>**Empty:** Not applicable (form)<br>**Error:** Wrong credentials: "ইমেইল বা পাসওয়ার্ড মেলেনি"; suspended: neutral message with support contact (C.1)<br>**Success / Populated:** Redirect<br>**Offline / Reconnecting:** Offline banner; sign-in disabled with "সাইন ইন করতে নেট লাগবে"<br>**Permission Denied / Access Restricted:** Not applicable (public form) |
| Preview mock data | Email rahim.student@example.com |
| Open decisions | Q13 staff 2FA (TOTP step for Admin/Super Admin) [LD-PENDING] |

#### AUTH-02 · Sign up

| Field | Detail |
| --- | --- |
| Route | `/signup` — **[PROPOSED ROUTE — FOUNDER APPROVAL REQUIRED]** |
| Phase · Slice | Phase 2 · P2-S1 (UI); account creation backend exists from P1-S2 |
| Roles / access | Guests |
| Purpose · primary action | Create a student account. Primary: Google button; secondary: email form |
| Layout (360 px · 1280 px) | Mobile: Google button, email/password, display name, optional HSC year, group (default Science) and version (default Bengali) as defaults not questions. Desktop: centred column |
| Entry · exit | Entry: Login prompt sheet, Guest limit sheet, AUTH-01. Exit: return URL; verification email sent in background |
| States | **Loading:** Button loading<br>**Empty:** Not applicable (form)<br>**Error:** Email exists → link to sign in; weak password message<br>**Success / Populated:** Account created → return URL<br>**Offline / Reconnecting:** Offline banner; submit disabled<br>**Permission Denied / Access Restricted:** Not applicable (public form) |
| Preview mock data | Display name "রাফি", HSC 2026 |
| Open decisions | None |

#### AUTH-03 · Forgot password

| Field | Detail |
| --- | --- |
| Route | `/forgot-password` — **[PROPOSED ROUTE — FOUNDER APPROVAL REQUIRED]** |
| Phase · Slice | Phase 1 · P1-S2 |
| Roles / access | Guests |
| Purpose · primary action | Request a reset link. Primary: "লিংক পাঠাও" |
| Layout (360 px · 1280 px) | Mobile/desktop: one email field; neutral success text regardless of account existence |
| Entry · exit | Entry: AUTH-01. Exit: AUTH-01 |
| States | **Loading:** Button loading<br>**Empty:** Not applicable (form)<br>**Error:** Rate-limited: "একটু পরে আবার চেষ্টা করো"<br>**Success / Populated:** "ইমেইল থাকলে লিংক চলে যাবে"<br>**Offline / Reconnecting:** Offline banner; submit disabled<br>**Permission Denied / Access Restricted:** Not applicable (public) |
| Preview mock data | — |
| Open decisions | Email provider choice (DEPLOYMENT §2.3) — not a Q item |

#### AUTH-04 · Reset password

| Field | Detail |
| --- | --- |
| Route | `/reset-password` — **[PROPOSED ROUTE — FOUNDER APPROVAL REQUIRED]** |
| Phase · Slice | Phase 1 · P1-S2 |
| Roles / access | Holder of a valid 30-minute link |
| Purpose · primary action | Set a new password. Primary: "নতুন পাসওয়ার্ড সেভ করো" |
| Layout (360 px · 1280 px) | Two password fields; staff minimum 12 characters (C.1) |
| Entry · exit | Entry: email link. Exit: AUTH-01 |
| States | **Loading:** Button loading<br>**Empty:** Not applicable (form)<br>**Error:** Expired link: "লিংকের মেয়াদ শেষ" + request again<br>**Success / Populated:** Saved → sign in<br>**Offline / Reconnecting:** Offline banner; submit disabled<br>**Permission Denied / Access Restricted:** Invalid token → expired-link state |
| Preview mock data | — |
| Open decisions | None |

#### AUTH-05 · Email verification result

| Field | Detail |
| --- | --- |
| Route | `/verify-email` — **[PROPOSED ROUTE — FOUNDER APPROVAL REQUIRED]** |
| Phase · Slice | Phase 1 · P1-S2 |
| Roles / access | Holder of a verification link |
| Purpose · primary action | Confirm verification. Primary: "চালিয়ে যাও" |
| Layout (360 px · 1280 px) | Single message + button |
| Entry · exit | Entry: email link. Exit: return URL or Home |
| States | **Loading:** Short spinner while verifying<br>**Empty:** Not applicable<br>**Error:** Expired/used link + resend (3/hour, C.1)<br>**Success / Populated:** "ইমেইল যাচাই হয়েছে"<br>**Offline / Reconnecting:** Offline banner; retry button<br>**Permission Denied / Access Restricted:** Not applicable |
| Preview mock data | — |
| Open decisions | None |

#### AUTH-06 · Devices (active sessions)

| Field | Detail |
| --- | --- |
| Route | `/me/devices` — **[PROPOSED ROUTE — FOUNDER APPROVAL REQUIRED]** |
| Phase · Slice | Phase 1 · P1-S2 (C.1 acceptance: sign out a device remotely) |
| Roles / access | Any signed-in user (students and staff) |
| Purpose · primary action | See and end sessions. Primary: "সাইন আউট" per row |
| Layout (360 px · 1280 px) | List rows: device/browser family, last active, "এই ডিভাইস" tag. Desktop: same |
| Entry · exit | Entry: Me hub (Phase 2), admin account menu (Phase 1). Exit: back |
| States | **Loading:** Skeleton after 300 ms matching the final layout<br>**Empty:** Only current device: "শুধু এই ডিভাইসে সাইন ইন করা আছে"<br>**Error:** Plain-Bengali error + "আবার চেষ্টা করো" + reference id (K.8)<br>**Success / Populated:** Session rows<br>**Offline / Reconnecting:** Offline banner; last loaded data stays visible read-only; actions that need the server are disabled with a reason<br>**Permission Denied / Access Restricted:** Guest → Sign in |
| Preview mock data | Chrome · Android · এখন সক্রিয় (এই ডিভাইস); Chrome · Windows · ২ দিন আগে |
| Open decisions | None |

### A.3 Student pages (practice, board questions, search, exams, dashboard, mistakes, reports, payments)

#### STU-01 · Practice hub (অনুশীলন tab)

| Field | Detail |
| --- | --- |
| Route | `/practice` — **[PROPOSED ROUTE — FOUNDER APPROVAL REQUIRED]** |
| Phase · Slice | Phase 2 · P2-S2 |
| Roles / access | Everyone (guests: 1 session of up to 10 questions per day) |
| Purpose · primary action | Start a practice session. Primary: subject → chapter picker; quick rows for "আমার ভুলগুলো অনুশীলন" and "বুকমার্ক অনুশীলন" |
| Layout (360 px · 1280 px) | Mobile: subject list with chapter completion; quick-start rows; recent sessions (device-local). Desktop: subjects + chapters in two columns |
| Entry · exit | Entry: bottom nav অনুশীলন. Exit: PUB-10/PUB-11 or STU-02 |
| States | **Loading:** Skeleton after 300 ms matching the final layout<br>**Empty:** Not applicable (subject list always present)<br>**Error:** Plain-Bengali error + "আবার চেষ্টা করো" + reference id (K.8)<br>**Success / Populated:** Subjects and quick rows<br>**Offline / Reconnecting:** Offline banner; last loaded data stays visible read-only; actions that need the server are disabled with a reason<br>**Permission Denied / Access Restricted:** Mistakes/bookmark rows for guests → Login prompt sheet; free mistake-session limit → Plan-limit sheet [LD-PENDING default 3/day] |
| Preview mock data | পদার্থ ১ম ৪২% · রসায়ন ২য় ১৮% · "আমার ভুলগুলো (৩৪)" |
| Open decisions | Q3, Q4 |

#### STU-02 · Practice session

| Field | Detail |
| --- | --- |
| Route | `/practice/session` — **[PROPOSED ROUTE — FOUNDER APPROVAL REQUIRED]** |
| Phase · Slice | Phase 2 · P2-S2 |
| Roles / access | Everyone within guest limits; signed-in students |
| Purpose · primary action | Answer, check, learn. Primary (sticky): "চেক করো", then "পরের প্রশ্ন" |
| Layout (360 px · 1280 px) | Mobile: progress "৭/২০", MCQ / Passage / Multiple-Completion block in Practice mode, feedback line, explanation tabs, Previous/Next always visible, optional swipe [PROPOSED], Bookmark, Report. Desktop: 68ch + keyboard shortcuts [PROPOSED]. Session source passed as query (`?source=chapter&id=…`) because no session table exists (see §D.2) |
| Entry · exit | Entry: PUB-06, PUB-11, PUB-12, STU-01, STU-11, STU-10, PUB-07 Variations. Exit: session summary (in-route state) → back to source |
| States | **Loading:** Next question skeleton after 300 ms; check request shows button loading<br>**Empty:** Pool empty (e.g. all mastered): "এই অধ্যায়ের সব প্রশ্ন করা হয়ে গেছে" + "আবার শুরু করো"<br>**Error:** Plain-Bengali error + "আবার চেষ্টা করো" + reference id (K.8); check failure keeps the selection and offers retry<br>**Success / Populated:** Question with feedback; end summary "২০টির মধ্যে ১৪টি ঠিক"<br>**Offline / Reconnecting:** Offline banner; current question readable, Check disabled "চেক করতে নেট লাগবে"<br>**Permission Denied / Access Restricted:** Guest daily session used → Guest limit sheet; question in own open exam → inline `409 IN_EXAM` notice |
| Preview mock data | 20-question Chemistry 2nd Paper chapter 1 session; one wrong answer showing why-wrong note "খ ভুল কারণ সমআয়ন প্রভাবে দ্রাব্যতা কমে" |
| Open decisions | Q3 |

#### STU-03 · Exams hub (পরীক্ষা tab)

| Field | Detail |
| --- | --- |
| Route | `/exams` — **[PROPOSED ROUTE — FOUNDER APPROVAL REQUIRED]** |
| Phase · Slice | Phase 2 · P2-S6 |
| Roles / access | Signed-in students (guests see a short description + Login prompt) |
| Purpose · primary action | Start or resume an exam. Primary: "নিজের পরীক্ষা বানাও"; open attempt banner wins |
| Layout (360 px · 1280 px) | Mobile: open-attempt banner (if any), Model tests list (schedule window, Premium tag), "নিজের পরীক্ষা বানাও", past attempts list. Desktop: two columns |
| Entry · exit | Entry: bottom nav পরীক্ষা. Exit: STU-04, STU-05, STU-06 (resume), STU-07 |
| States | **Loading:** Skeleton after 300 ms matching the final layout<br>**Empty:** No model tests: "এখন কোনো মডেল টেস্ট চালু নেই"; no past attempts: "প্রথম পরীক্ষাটা দিয়ে দেখো"<br>**Error:** Plain-Bengali error + "আবার চেষ্টা করো" + reference id (K.8)<br>**Success / Populated:** Lists<br>**Offline / Reconnecting:** Offline banner; last loaded data stays visible read-only; actions that need the server are disabled with a reason; resume of an open attempt still works (attempt cached in IndexedDB)<br>**Permission Denied / Access Restricted:** Guest → Login prompt sheet at exam start (K.4) |
| Preview mock data | "এইচএসসি ২০২৬ পদার্থ মডেল টেস্ট ১ · শুক্র ৯:০০–১১:০০ · র‍্যাঙ্কড"; past: "রসায়ন ১ম কাস্টম · ১৮/২৫" |
| Open decisions | Q4 exams/day |

#### STU-04 · Custom exam setup

| Field | Detail |
| --- | --- |
| Route | `/exams/new` — **[PROPOSED ROUTE — FOUNDER APPROVAL REQUIRED]** |
| Phase · Slice | Phase 2 · P2-S6 |
| Roles / access | Signed-in students |
| Purpose · primary action | Build a custom exam. Primary: "পরীক্ষা শুরু করো" |
| Layout (360 px · 1280 px) | Mobile: subject → paper → chapters (multi-select chips), question count stepper (10–100), duration, summary line; may note "২৬টি প্রশ্ন" when a stimulus block is kept whole (G.10). Desktop: form + summary column |
| Entry · exit | Entry: STU-03. Exit: Exam start sheet → STU-06 |
| States | **Loading:** Skeleton after 300 ms matching the final layout<br>**Empty:** Pool smaller than requested: "এই অধ্যায়গুলোতে মাত্র ১৮টি প্রশ্ন আছে" with adjust option<br>**Error:** Plain-Bengali error + "আবার চেষ্টা করো" + reference id (K.8)<br>**Success / Populated:** Ready summary<br>**Offline / Reconnecting:** Offline banner; last loaded data stays visible read-only; actions that need the server are disabled with a reason<br>**Permission Denied / Access Restricted:** Daily free limit reached → Plan-limit sheet [LD-PENDING Q4] |
| Preview mock data | পদার্থ ১ম · অধ্যায় ২, ৩ · ২৫টি প্রশ্ন · ২৫ মিনিট |
| Open decisions | Q4, Q6 |

#### STU-05 · Exam intro (model test / board-paper exam details)

| Field | Detail |
| --- | --- |
| Route | `/exams/[examId]` — **[PROPOSED ROUTE — FOUNDER APPROVAL REQUIRED]** |
| Phase · Slice | Phase 2 · P2-S6 |
| Roles / access | Signed-in students; Premium-flagged model tests need `MODEL_TEST_ACCESS` |
| Purpose · primary action | Read rules, then start. Primary: "শুরু করো" |
| Layout (360 px · 1280 px) | Mobile: title, question count, duration, marks/negative marks, window, ranked notice "সময় শেষ হলে নেট না থাকলে শেষ সেভ হওয়া উত্তর গণনা হবে", attempts left. Desktop: same |
| Entry · exit | Entry: STU-03, PUB-06 "পরীক্ষা হিসেবে দাও". Exit: STU-06 |
| States | **Loading:** Skeleton after 300 ms matching the final layout<br>**Empty:** Not applicable (single exam)<br>**Error:** Plain-Bengali error + "আবার চেষ্টা করো" + reference id (K.8); window closed: "পরীক্ষার সময় শেষ"<br>**Success / Populated:** Rules and start<br>**Offline / Reconnecting:** Offline banner; last loaded data stays visible read-only; actions that need the server are disabled with a reason; start disabled<br>**Permission Denied / Access Restricted:** Premium model test → Plan-limit sheet; max attempts used → "এই পরীক্ষা আর দেওয়া যাবে না" |
| Preview mock data | মডেল টেস্ট ১ · ২৫ প্রশ্ন · ২৫ মিনিট · ভুলে −০.২৫ (admin-set) |
| Open decisions | Q4, Q6 |

#### STU-06 · Exam attempt (Live Exam)

| Field | Detail |
| --- | --- |
| Route | `/exams/attempt/[attemptId]` — **[PROPOSED ROUTE — FOUNDER APPROVAL REQUIRED]** |
| Phase · Slice | Phase 2 · P2-S6 |
| Roles / access | Owner of the attempt; writes only from the active device (G.7.1) |
| Purpose · primary action | Answer under time. Primary: next / select option; Submit via confirmation |
| Layout (360 px · 1280 px) | Mobile: Exam Chrome (timer, progress, sync pill), one MCQ or stimulus block per screen in Exam mode, bottom bar Previous/Grid/Next, no student bottom nav. Desktop: 68ch question + right column question grid. Client-rendered shell under `app/(exam)/**` (G.9) |
| Entry · exit | Entry: STU-05, Exam start sheet, open-attempt banner. Exit: Submit → STU-07; Back → Leave-exam sheet |
| States | **Loading:** Attempt load skeleton; from IndexedDB first when available<br>**Empty:** Not applicable (attempt always has items)<br>**Error:** Save errors retry silently; persistent server error shows pill "সেভ হচ্ছে…" + banner "সার্ভারে সমস্যা — উত্তর ফোনে সেভ আছে"<br>**Success / Populated:** Saved pill<br>**Offline / Reconnecting:** Pill `অফলাইন — ফোনে সেভ হচ্ছে`; submit-pending banner; IndexedDB-unavailable banner (G.5, G.7)<br>**Permission Denied / Access Restricted:** Other device active → Device switch sheet; superseded → DEVICE_SUPERSEDED screen (in-route state); not owner → 403 |
| Preview mock data | 25-question Physics 1st Paper attempt at ১২/২৫, timer 24:13, one stimulus block, one বহুপদী item, 2 marked for review |
| Open decisions | Q6 negative marking defaults |

#### STU-07 · Exam result

| Field | Detail |
| --- | --- |
| Route | `/exams/attempt/[attemptId]/result` — **[PROPOSED ROUTE — FOUNDER APPROVAL REQUIRED]** |
| Phase · Slice | Phase 2 · P2-S6 |
| Roles / access | Owner; model tests with `resultReleaseAt` show a waiting state until then |
| Purpose · primary action | See the score. Primary: "ভুলগুলো দেখো" (review mistakes) |
| Layout (360 px · 1280 px) | Mobile: score with negative-mark breakdown, correct/wrong/unanswered (icon + number + word), time used, chapter breakdown bars, "এই পরীক্ষার ভুলগুলো অনুশীলন". No confetti. Desktop: score left, chapters right |
| Entry · exit | Entry: STU-06 submit, STU-03 past attempts, Me hub. Exit: STU-08, STU-02 (mistakes) |
| States | **Loading:** Skeleton after 300 ms matching the final layout; after offline submit shows "ফলাফল তৈরি হচ্ছে…"<br>**Empty:** EXPIRED_EMPTY: "কোনো উত্তর জমা পড়েনি" (unranked may later update via late sync)<br>**Error:** Plain-Bengali error + "আবার চেষ্টা করো" + reference id (K.8)<br>**Success / Populated:** Score; late sync applied note when `lateSyncApplied`<br>**Offline / Reconnecting:** Offline banner; last loaded data stays visible read-only; actions that need the server are disabled with a reason<br>**Permission Denied / Access Restricted:** Not owner → 403; before `resultReleaseAt` → "ফলাফল প্রকাশ হবে রাত ১০টায়" |
| Preview mock data | ১৮.৭৫/২৫ · ঠিক ২০ · ভুল ৫ (−১.২৫) · বাকি ০ · সময় ২১ মিনিট · অধ্যায় ৩: ৬০% |
| Open decisions | Q6 |

#### STU-08 · Exam review

| Field | Detail |
| --- | --- |
| Route | `/exams/attempt/[attemptId]/review` — **[PROPOSED ROUTE — FOUNDER APPROVAL REQUIRED]** |
| Phase · Slice | Phase 2 · P2-S6 |
| Roles / access | Owner after `SUBMITTED`/`AUTO_SUBMITTED` (and after `resultReleaseAt`) |
| Purpose · primary action | Learn from the attempt. Primary: "পরের প্রশ্ন"; filter "শুধু ভুলগুলো" |
| Layout (360 px · 1280 px) | Mobile: MCQ blocks in Review mode with correction notice banners (`AttemptCorrectionNotice`), filter chips (সব/ভুল/বাকি). Desktop: list + detail |
| Entry · exit | Entry: STU-07. Exit: STU-02 mistakes practice, PUB-07 |
| States | **Loading:** Skeleton after 300 ms matching the final layout<br>**Empty:** Filter with no items: "কোনো ভুল নেই — দারুণ!"<br>**Error:** Plain-Bengali error + "আবার চেষ্টা করো" + reference id (K.8)<br>**Success / Populated:** Items with answers and explanations<br>**Offline / Reconnecting:** Offline banner; last loaded data stays visible read-only; actions that need the server are disabled with a reason<br>**Permission Denied / Access Restricted:** Before release → waiting message; not owner → 403 |
| Preview mock data | Item 9 with correction notice "এই প্রশ্নের উত্তর পরে সংশোধন করা হয়েছে" |
| Open decisions | None |

#### STU-09 · Me hub / student dashboard (আমি tab)

| Field | Detail |
| --- | --- |
| Route | `/me` — **[PROPOSED ROUTE — FOUNDER APPROVAL REQUIRED]** |
| Phase · Slice | Phase 2 · P2-S7 |
| Roles / access | Signed-in students (guest → Login prompt sheet) |
| Purpose · primary action | See progress and reach personal pages. Primary: weakest chapter "অনুশীলন করো" |
| Layout (360 px · 1280 px) | Mobile: profile line + plan status, goal ring, streak, subject progress bars, weak chapters, last three exams, notice line, links (বুকমার্ক, আমার ভুল, আমার রিপোর্ট, নোটিশ, পেমেন্ট, সেটিংস, ডিভাইস). Desktop: dashboard grid of two columns (no card nesting) |
| Entry · exit | Entry: bottom nav আমি. Exit: STU-10–STU-17, AUTH-06 |
| States | **Loading:** Skeleton after 300 ms matching the final layout<br>**Empty:** New student: bars at ০%, "১০টা প্রশ্ন করলেই দুর্বল অধ্যায় দেখাবে"<br>**Error:** Plain-Bengali error + "আবার চেষ্টা করো" + reference id (K.8)<br>**Success / Populated:** All widgets populated<br>**Offline / Reconnecting:** Offline banner; last loaded data stays visible read-only; actions that need the server are disabled with a reason<br>**Permission Denied / Access Restricted:** Guest → Login prompt sheet |
| Preview mock data | রাফি · প্রিমিয়াম (৩০ জুন ২০২৭ পর্যন্ত) · goal ১৮/৩০ · weak: রসায়ন ২য় অধ্যায় ৪ (৪৮%) |
| Open decisions | Streak freeze [LD-PENDING]; Q4 |

#### STU-10 · Subject progress detail

| Field | Detail |
| --- | --- |
| Route | `/me/progress/[subject]` — **[PROPOSED ROUTE — FOUNDER APPROVAL REQUIRED]** |
| Phase · Slice | Phase 2 · P2-S7 |
| Roles / access | Signed-in students |
| Purpose · primary action | See chapter-level progress. Primary: chapter "অনুশীলন করো" |
| Layout (360 px · 1280 px) | Chapter rows: completion bar, accuracy text, weak tag (icon + word) |
| Entry · exit | Entry: STU-09 subject bar. Exit: STU-02 |
| States | **Loading:** Skeleton after 300 ms matching the final layout<br>**Empty:** No answers yet in subject: "এই বিষয়ে এখনো কিছু করোনি" + start<br>**Error:** Plain-Bengali error + "আবার চেষ্টা করো" + reference id (K.8)<br>**Success / Populated:** Chapter list<br>**Offline / Reconnecting:** Offline banner; last loaded data stays visible read-only; actions that need the server are disabled with a reason<br>**Permission Denied / Access Restricted:** Guest → Sign in |
| Preview mock data | পদার্থ ১ম: অধ্যায় ১ ৮০% (নির্ভুলতা ৭৫%), অধ্যায় ৩ ৪২% (৫৫%, দুর্বল) |
| Open decisions | ANALYTICS_ADVANCED scope (see §D.2) |

#### STU-11 · My Mistakes (Mistake Notebook)

| Field | Detail |
| --- | --- |
| Route | `/me/mistakes` — **[PROPOSED ROUTE — FOUNDER APPROVAL REQUIRED]** |
| Phase · Slice | Phase 2 · P2-S4 |
| Roles / access | Signed-in students |
| Purpose · primary action | Review wrong answers. Primary (sticky): "আমার ভুলগুলো অনুশীলন করো" |
| Layout (360 px · 1280 px) | List: subject, chapter, times wrong, last wrong date, correction banner where key changed (C.7); subject filter chips; manual remove with Undo toast. Desktop: table-like list |
| Entry · exit | Entry: STU-09, Home row, STU-01. Exit: STU-02 (mistakes source), PUB-07 |
| States | **Loading:** Skeleton after 300 ms matching the final layout<br>**Empty:** "এখনো কোনো ভুল জমেনি — অনুশীলন শুরু করো"<br>**Error:** Plain-Bengali error + "আবার চেষ্টা করো" + reference id (K.8)<br>**Success / Populated:** List<br>**Offline / Reconnecting:** Offline banner; last loaded data stays visible read-only; actions that need the server are disabled with a reason<br>**Permission Denied / Access Restricted:** Free session limit → Plan-limit sheet [LD-PENDING default 3/day]; list stays visible (C.7) |
| Preview mock data | ৩৪টি · "রসায়ন ২য় · অধ্যায় ১ · ৩ বার ভুল · গতকাল" |
| Open decisions | Q4 |

#### STU-12 · Bookmarks

| Field | Detail |
| --- | --- |
| Route | `/me/bookmarks` — **[PROPOSED ROUTE — FOUNDER APPROVAL REQUIRED]** |
| Phase · Slice | Phase 2 · P2-S4 |
| Roles / access | Signed-in students |
| Purpose · primary action | Revisit saved questions. Primary: "বুকমার্ক অনুশীলন করো" |
| Layout (360 px · 1280 px) | List with subject filter; count vs limit for Free ("১৮৭/২০০") |
| Entry · exit | Entry: STU-09. Exit: PUB-07, STU-02 |
| States | **Loading:** Skeleton after 300 ms matching the final layout<br>**Empty:** "কোনো বুকমার্ক নেই — প্রশ্নের পাশে বুকমার্ক চাপো"<br>**Error:** Plain-Bengali error + "আবার চেষ্টা করো" + reference id (K.8)<br>**Success / Populated:** List<br>**Offline / Reconnecting:** Offline banner; last loaded data stays visible read-only; actions that need the server are disabled with a reason<br>**Permission Denied / Access Restricted:** At limit: adding elsewhere opens Plan-limit sheet; existing kept (C.6) |
| Preview mock data | ১৮৭টি বুকমার্ক; filter জীববিজ্ঞান |
| Open decisions | Q4 (bookmark limit default 200) |

#### STU-13 · My reports

| Field | Detail |
| --- | --- |
| Route | `/me/reports` — **[PROPOSED ROUTE — FOUNDER APPROVAL REQUIRED]** |
| Phase · Slice | Phase 2 · P2-S5 |
| Roles / access | Signed-in students |
| Purpose · primary action | Track mistake reports. Primary: none (list); row → question |
| Layout (360 px · 1280 px) | Rows: question excerpt, category, status (Open/In review/Fixed/Not a mistake) with icon + text, resolution note |
| Entry · exit | Entry: STU-09. Exit: PUB-07 |
| States | **Loading:** Skeleton after 300 ms matching the final layout<br>**Empty:** "তুমি এখনো কোনো ভুল জানাওনি"<br>**Error:** Plain-Bengali error + "আবার চেষ্টা করো" + reference id (K.8)<br>**Success / Populated:** List<br>**Offline / Reconnecting:** Offline banner; last loaded data stays visible read-only; actions that need the server are disabled with a reason<br>**Permission Denied / Access Restricted:** Guest → Login prompt sheet (K.4) |
| Preview mock data | "উত্তর ভুল · ঠিক করা হয়েছে · ১২ জানুয়ারি" |
| Open decisions | None |

#### STU-14 · Notices

| Field | Detail |
| --- | --- |
| Route | `/me/notices` — **[PROPOSED ROUTE — FOUNDER APPROVAL REQUIRED]** |
| Phase · Slice | Phase 2 · P2-S7 |
| Roles / access | Signed-in users (audience rules, C.11) |
| Purpose · primary action | Read notices. Primary: none; row expands |
| Layout (360 px · 1280 px) | List with unread marker (dot + "নতুন") |
| Entry · exit | Entry: notice line on Home/STU-09. Exit: back |
| States | **Loading:** Skeleton after 300 ms matching the final layout<br>**Empty:** "কোনো নোটিশ নেই"<br>**Error:** Plain-Bengali error + "আবার চেষ্টা করো" + reference id (K.8)<br>**Success / Populated:** List<br>**Offline / Reconnecting:** Offline banner; last loaded data stays visible read-only; actions that need the server are disabled with a reason<br>**Permission Denied / Access Restricted:** Guest → Sign in |
| Preview mock data | "মডেল টেস্ট ১ শুক্রবার রাত ৯টায়" (pinned) |
| Open decisions | None |

#### STU-15 · Settings

| Field | Detail |
| --- | --- |
| Route | `/me/settings` — **[PROPOSED ROUTE — FOUNDER APPROVAL REQUIRED]** |
| Phase · Slice | Phase 2 · P2-S4 (C.14) |
| Roles / access | Signed-in users (UI language and data saver also work for guests via device storage) |
| Purpose · primary action | Personalise. Primary: changes save instantly (toast) |
| Layout (360 px · 1280 px) | Rows: interface language, data saver toggle, daily goal (10–200), HSC year, display name, delete account. Theme follows system (light; dark in Phase 4) |
| Entry · exit | Entry: STU-09. Exit: back |
| States | **Loading:** Skeleton after 300 ms matching the final layout<br>**Empty:** Not applicable (settings always exist)<br>**Error:** Save failed toast + revert<br>**Success / Populated:** Saved toast<br>**Offline / Reconnecting:** Offline banner; last loaded data stays visible read-only; actions that need the server are disabled with a reason; local-only settings (language, data saver) still change<br>**Permission Denied / Access Restricted:** Guest → only device-local rows shown |
| Preview mock data | Goal ৩০ · ডেটা সেভার চালু · HSC ২০২৬ |
| Open decisions | None |

#### STU-16 · Premium checkout (bKash manual)

| Field | Detail |
| --- | --- |
| Route | `/premium/[planCode]` — **[PROPOSED ROUTE — FOUNDER APPROVAL REQUIRED]** |
| Phase · Slice | Phase 2 · P2-S8 |
| Roles / access | Signed-in students with verified email (teachers reuse it in Phase 3 for teacher plans) |
| Purpose · primary action | Pay by bKash Send Money. Primary: "জমা দাও" |
| Layout (360 px · 1280 px) | Mobile: bKash payment box (receiving number + label, exact amount, reference code, steps), form (sender number, trxId, amount). Desktop: steps left, form right |
| Entry · exit | Entry: PUB-14, Plan-limit sheets. Exit: STU-17 with pending status |
| States | **Loading:** Skeleton after 300 ms matching the final layout<br>**Empty:** Plan retired/not purchasable → message + back to Pricing<br>**Error:** Field errors inline; duplicate trxId; ≥ 3 pending; rate limit (I.3)<br>**Success / Populated:** "যাচাই চলছে · সাধারণত ৬ ঘণ্টার মধ্যে"<br>**Offline / Reconnecting:** Offline banner; last loaded data stays visible read-only; actions that need the server are disabled with a reason; submit disabled, typed values kept<br>**Permission Denied / Access Restricted:** Guest → Login prompt sheet; unverified email → Verify-email sheet |
| Preview mock data | প্রিমিয়াম ৬ মাস · ঠিক ৳৪৯৯ · রিসিভিং 01712-345678 (label as configured) · রেফারেন্স HK7Q2M · trxId 9BH2KX4LQ1 |
| Open decisions | Q4 prices; Q7 receiving account type |

#### STU-17 · Payment history

| Field | Detail |
| --- | --- |
| Route | `/me/payments` — **[PROPOSED ROUTE — FOUNDER APPROVAL REQUIRED]** |
| Phase · Slice | Phase 2 · P2-S8 |
| Roles / access | Signed-in users |
| Purpose · primary action | See submissions and outcomes. Primary: none; "আবার জমা দাও" on rejected |
| Layout (360 px · 1280 px) | Rows: plan, amount, trxId, status (Pending/Approved/Rejected/Reversed) with icon + text, rejection reason, entitlement end date |
| Entry · exit | Entry: STU-09, STU-16. Exit: STU-16 |
| States | **Loading:** Skeleton after 300 ms matching the final layout<br>**Empty:** "এখনো কোনো পেমেন্ট নেই" + Pricing link<br>**Error:** Plain-Bengali error + "আবার চেষ্টা করো" + reference id (K.8)<br>**Success / Populated:** List<br>**Offline / Reconnecting:** Offline banner; last loaded data stays visible read-only; actions that need the server are disabled with a reason<br>**Permission Denied / Access Restricted:** Guest → Sign in |
| Preview mock data | ৳৪৯৯ · 9BH2KX4LQ1 · যাচাই চলছে; ৳১৪৯ · বাতিল: ট্রানজেকশন পাওয়া যায়নি |
| Open decisions | Q4 |

### A.4 Admin and content-team pages

#### ADM-01 · Admin home

| Field | Detail |
| --- | --- |
| Route | `/admin` — **[PROPOSED ROUTE — FOUNDER APPROVAL REQUIRED]** |
| Phase · Slice | Phase 1 · P1-S2 (minimal landing: links to permitted screens); becomes the J.1 content progress dashboard in P2-S9 (same route, counted once) |
| Roles / access | Content Editor, Content Admin, Admin, Super Admin |
| Purpose · primary action | Phase 1: reach permitted screens. Phase 2: see content progress. Primary: Phase 1 "নতুন ইমপোর্ট" (Content Admin); Phase 2 coverage grid cell |
| Layout (360 px · 1280 px) | Desktop: left rail, Phase 1 link list by role; Phase 2 counts, board×year coverage grid (cells show "৭/৯" text + fill), per-member activity. Mobile: stacked sections, grid scrolls horizontally |
| Entry · exit | Entry: sign-in redirect for staff. Exit: all admin routes |
| States | **Loading:** Skeleton after 300 ms matching the final layout<br>**Empty:** Phase 2 with no content: zero counts shown honestly<br>**Error:** Plain-Bengali error + "আবার চেষ্টা করো" + reference id (K.8)<br>**Success / Populated:** Links / dashboard<br>**Offline / Reconnecting:** Banner "অফলাইন — সংযোগ ফিরলে আবার চেষ্টা করো"; save/commit buttons disabled; unsaved form input kept in memory<br>**Permission Denied / Access Restricted:** Guest → Sign in; wrong role → 403 page (server-enforced, B.1 criterion 9) |
| Preview mock data | Phase 2: প্রকাশিত ৬,২১০ · খসড়া ৪৪০ · ব্যাখ্যা নেই ৮১২ · অধ্যায় নেই ৩৭ · কভারেজ ঢাকা ২০২৫ ৯/৯ |
| Open decisions | None |

#### ADM-02 · Academic structure tree

| Field | Detail |
| --- | --- |
| Route | `/admin/academic` — **[PROPOSED ROUTE — FOUNDER APPROVAL REQUIRED]** |
| Phase · Slice | Phase 1 · P1-S3 |
| Roles / access | Content Admin, Super Admin (Content Editor → 403, B.1 criterion 9) |
| Purpose · primary action | Manage Level → Curriculum → Subject → Paper → Chapter → Topic. Primary: "নতুন যোগ করো" at the selected level |
| Layout (360 px · 1280 px) | Desktop: Academic tree with drag reorder, inline rename (bn/en), status toggle, impact counts. Mobile: tree with up/down buttons |
| Entry · exit | Entry: admin rail. Exit: node drawer |
| States | **Loading:** Skeleton after 300 ms matching the final layout<br>**Empty:** Before seed: "এখনো কোনো কাঠামো নেই" + seed hint (seed runs in P1-S3)<br>**Error:** Plain-Bengali error + "আবার চেষ্টা করো" + reference id (K.8); delete with references blocked with reason (J.2)<br>**Success / Populated:** Seeded HSC Science tree<br>**Offline / Reconnecting:** Banner "অফলাইন — সংযোগ ফিরলে আবার চেষ্টা করো"; save/commit buttons disabled; unsaved form input kept in memory<br>**Permission Denied / Access Restricted:** Guest → Sign in; wrong role → 403 page (server-enforced, B.1 criterion 9) |
| Preview mock data | HSC › NCTB 2024 › বিজ্ঞান › পদার্থবিজ্ঞান › ১ম পত্র › অধ্যায় ৩ গতিবিদ্যা › প্রক্ষেপক গতি (৩১২ প্রশ্ন ম্যাপ করা) |
| Open decisions | None |

#### ADM-03 · Exam bodies

| Field | Detail |
| --- | --- |
| Route | `/admin/exam-bodies` — **[PROPOSED ROUTE — FOUNDER APPROVAL REQUIRED]** |
| Phase · Slice | Phase 1 · P1-S3 |
| Roles / access | Content Admin, Super Admin |
| Purpose · primary action | Manage boards and universities. Primary: "নতুন বোর্ড/বিশ্ববিদ্যালয়" |
| Layout (360 px · 1280 px) | Table: name bn/en, code, type, status; archive action |
| Entry · exit | Entry: admin rail. Exit: Exam body drawer |
| States | **Loading:** Skeleton after 300 ms matching the final layout<br>**Empty:** Not applicable (seeded with nine boards + ALL_BOARDS)<br>**Error:** Plain-Bengali error + "আবার চেষ্টা করো" + reference id (K.8)<br>**Success / Populated:** Rows<br>**Offline / Reconnecting:** Banner "অফলাইন — সংযোগ ফিরলে আবার চেষ্টা করো"; save/commit buttons disabled; unsaved form input kept in memory<br>**Permission Denied / Access Restricted:** Guest → Sign in; wrong role → 403 page (server-enforced, B.1 criterion 9) |
| Preview mock data | DHAKA ঢাকা · ALL_BOARDS সকল বোর্ড · DU ঢাকা বিশ্ববিদ্যালয় (Phase 4 data) |
| Open decisions | None |

#### ADM-04 · New import (wizard)

| Field | Detail |
| --- | --- |
| Route | `/admin/imports/new` — **[PROPOSED ROUTE — FOUNDER APPROVAL REQUIRED]** |
| Phase · Slice | Phase 1 · P1-S6 |
| Roles / access | Content Admin, Super Admin |
| Purpose · primary action | Upload → Validate → Preview → Commit. Primary per step: "যাচাই করো" / "কমিট করো" |
| Layout (360 px · 1280 px) | Desktop: stepper, dropzone (JSON or ZIP), mode choice (CREATE_ONLY/UPSERT) in plain words, validation progress, preview counts by action, Dry-run error table, duplicate decisions per row (Row drawer). Mobile: same steps stacked |
| Entry · exit | Entry: ADM-05, admin home. Exit: ADM-06 report |
| States | **Loading:** Validation and commit progress bars with counts (background job)<br>**Empty:** Not applicable (upload form)<br>**Error:** File-level errors (schema version, size, hash mismatch) in plain words (E.11)<br>**Success / Populated:** Committed → report<br>**Offline / Reconnecting:** Banner "অফলাইন — সংযোগ ফিরলে আবার চেষ্টা করো"; save/commit buttons disabled; unsaved form input kept in memory; job keeps running on the server; page resumes progress on reconnect<br>**Permission Denied / Access Restricted:** Guest → Sign in; wrong role → 403 page (server-enforced, B.1 criterion 9) |
| Preview mock data | golden-dataset-v1.zip · 50 records: CREATE 48, HELD_DUPLICATE 1, ERROR 1 (KATEX_PARSE "প্রশ্ন ১৪: সূত্রে বন্ধনী মেলেনি") |
| Open decisions | None |

#### ADM-05 · Import batch history

| Field | Detail |
| --- | --- |
| Route | `/admin/imports` — **[PROPOSED ROUTE — FOUNDER APPROVAL REQUIRED]** |
| Phase · Slice | Phase 1 · P1-S6 |
| Roles / access | Content Admin, Super Admin |
| Purpose · primary action | See past batches. Primary: "নতুন ইমপোর্ট" |
| Layout (360 px · 1280 px) | Table: file, mode, status, counts, by, committed at; status as icon + text |
| Entry · exit | Entry: admin rail. Exit: ADM-04, ADM-06 |
| States | **Loading:** Skeleton after 300 ms matching the final layout<br>**Empty:** "এখনো কোনো ইমপোর্ট হয়নি" + start<br>**Error:** Plain-Bengali error + "আবার চেষ্টা করো" + reference id (K.8)<br>**Success / Populated:** Rows<br>**Offline / Reconnecting:** Banner "অফলাইন — সংযোগ ফিরলে আবার চেষ্টা করো"; save/commit buttons disabled; unsaved form input kept in memory<br>**Permission Denied / Access Restricted:** Guest → Sign in; wrong role → 403 page (server-enforced, B.1 criterion 9) |
| Preview mock data | physics1-dhaka-2025.zip · UPSERT · COMMITTED · ২৫ নতুন, ২ নতুন সংস্করণ |
| Open decisions | None |

#### ADM-06 · Import batch report and rollback

| Field | Detail |
| --- | --- |
| Route | `/admin/imports/[batchId]` — **[PROPOSED ROUTE — FOUNDER APPROVAL REQUIRED]** |
| Phase · Slice | Phase 1 · P1-S6 |
| Roles / access | Content Admin, Super Admin |
| Purpose · primary action | Read the report; download failed rows; roll back. Primary: "ভুল সারি ডাউনলোড"; Destructive: "রোলব্যাক" (opens Rollback preview) |
| Layout (360 px · 1280 px) | Summary counts, row table filterable by action/code, rollback button |
| Entry · exit | Entry: ADM-04, ADM-05. Exit: Rollback preview modal |
| States | **Loading:** Skeleton after 300 ms matching the final layout<br>**Empty:** Not applicable (a batch always has rows)<br>**Error:** Plain-Bengali error + "আবার চেষ্টা করো" + reference id (K.8)<br>**Success / Populated:** Report<br>**Offline / Reconnecting:** Banner "অফলাইন — সংযোগ ফিরলে আবার চেষ্টা করো"; save/commit buttons disabled; unsaved form input kept in memory<br>**Permission Denied / Access Restricted:** Guest → Sign in; wrong role → 403 page (server-enforced, B.1 criterion 9) |
| Preview mock data | Batch 2026-12-21 · 1 error row with field `options[2].text` |
| Open decisions | None |

#### ADM-07 · Question list

| Field | Detail |
| --- | --- |
| Route | `/admin/questions` — **[PROPOSED ROUTE — FOUNDER APPROVAL REQUIRED]** |
| Phase · Slice | Phase 1 · P1-S8 (read-only list with "অধ্যায় নেই" (Needs chapter) filter, B.1 criterion 3); full list with saved filters, columns, bulk actions in P2-S9 (same route) |
| Roles / access | Content Editor, Content Admin, Super Admin (Admin read-only in Phase 2 for reports context) |
| Purpose · primary action | Find questions. Primary: row → preview (P1) / editor (P2) |
| Layout (360 px · 1280 px) | Admin data table; Phase 1 filters: subject, paper, chapter, Needs chapter, triage, type; Phase 2 adds all J.3 filters, keyboard J/K/X/Enter, Bulk action bar |
| Entry · exit | Entry: admin rail, admin home counts. Exit: ADM-08 (P1), ADM-09 (P2) |
| States | **Loading:** Skeleton after 300 ms matching the final layout<br>**Empty:** Filter with no results: "এই ফিল্টারে কোনো প্রশ্ন নেই"<br>**Error:** Plain-Bengali error + "আবার চেষ্টা করো" + reference id (K.8)<br>**Success / Populated:** Rows with public code, stem excerpt, status, triage badge<br>**Offline / Reconnecting:** Banner "অফলাইন — সংযোগ ফিরলে আবার চেষ্টা করো"; save/commit buttons disabled; unsaved form input kept in memory<br>**Permission Denied / Access Restricted:** Guest → Sign in; wrong role → 403 page (server-enforced, B.1 criterion 9) |
| Preview mock data | Q7K2M9P · "নিচের কোনটি ভেক্টর রাশি?" · প্রকাশিত · GREEN; Q3RT8WX · অধ্যায় নেই |
| Open decisions | None |

#### ADM-08 · Question preview (read-only)

| Field | Detail |
| --- | --- |
| Route | `/admin/questions/[publicCode]` — **[PROPOSED ROUTE — FOUNDER APPROVAL REQUIRED]** |
| Phase · Slice | Phase 1 · P1-S8 |
| Roles / access | Content Editor, Content Admin, Super Admin |
| Purpose · primary action | See exactly what students will see. Primary: mobile-width toggle (360/390) |
| Layout (360 px · 1280 px) | MCQ / Passage / Multiple-Completion / CQ block in Admin Preview mode (student renderer), metadata panel (versions list, mappings, appearances, family, triage), "ছাপা সংস্করণ" toggle. Desktop: preview left, metadata right |
| Entry · exit | Entry: ADM-07, import report rows. Exit: back; editor in Phase 2 |
| States | **Loading:** Skeleton after 300 ms matching the final layout<br>**Empty:** Not applicable (a question always has a version)<br>**Error:** Plain-Bengali error + "আবার চেষ্টা করো" + reference id (K.8); formula render failure shows the field and source excerpt<br>**Success / Populated:** Rendered question<br>**Offline / Reconnecting:** Banner "অফলাইন — সংযোগ ফিরলে আবার চেষ্টা করো"; save/commit buttons disabled; unsaved form input kept in memory<br>**Permission Denied / Access Restricted:** Guest → Sign in; wrong role → 403 page (server-enforced, B.1 criterion 9) |
| Preview mock data | Golden Dataset CQ with all four sub-questions, mhchem equation `\ce{N2 + 3H2 <=> 2NH3}` and a transparent WebP diagram |
| Open decisions | None |

#### ADM-09 · Question editor

| Field | Detail |
| --- | --- |
| Route | `/admin/questions/[publicCode]/edit` — **[PROPOSED ROUTE — FOUNDER APPROVAL REQUIRED]** |
| Phase · Slice | Phase 2 · P2-S9 |
| Roles / access | Content Editor (assigned subjects if any), Content Admin, Super Admin |
| Purpose · primary action | Edit and save a new version. Primary: "নতুন সংস্করণ সেভ করো" (opens Save-version modal) |
| Layout (360 px · 1280 px) | Desktop split: form left (stem, options with correct radio, explanation fields, CQ sub-questions/answers, difficulty, marks, rights/source, `examOnly` for Content Admin), live student preview right (mobile-width toggle), inline formula errors; tabs: Content, Mappings, Appearances, Family, Versions (Version diff viewer), Reports, Audit. Mobile: tabs, preview as a toggle |
| Entry · exit | Entry: ADM-07, reports queue Fix, duplicate queue. Exit: back to list; linked reports close offer |
| States | **Loading:** Skeleton after 300 ms matching the final layout<br>**Empty:** Not applicable<br>**Error:** Field errors inline; save conflict (someone saved first) → "অন্য কেউ আগে সেভ করেছেন — নতুন সংস্করণ দেখো"<br>**Success / Populated:** Saved toast with version number<br>**Offline / Reconnecting:** Banner "অফলাইন — সংযোগ ফিরলে আবার চেষ্টা করো"; save/commit buttons disabled; unsaved form input kept in memory<br>**Permission Denied / Access Restricted:** Guest → Sign in; wrong role → 403 page (server-enforced, B.1 criterion 9); editor outside assigned subjects → 403 |
| Preview mock data | Editing Q7K2M9P v2 → v3 with change type "টাইপো" |
| Open decisions | Q12 editor publish rights [LD-PENDING] |

#### ADM-10 · New question

| Field | Detail |
| --- | --- |
| Route | `/admin/questions/new` — **[PROPOSED ROUTE — FOUNDER APPROVAL REQUIRED]** |
| Phase · Slice | Phase 2 · P2-S9 |
| Roles / access | Content Editor, Content Admin, Super Admin |
| Purpose · primary action | Create a question by hand. Primary: "খসড়া সেভ করো" |
| Layout (360 px · 1280 px) | Same editor layout with type choice (MCQ/CQ, mcqFormat, optional stimulus) |
| Entry · exit | Entry: ADM-07. Exit: ADM-09 |
| States | **Loading:** Not applicable (empty form)<br>**Empty:** Not applicable<br>**Error:** Field errors inline<br>**Success / Populated:** Draft created → editor<br>**Offline / Reconnecting:** Banner "অফলাইন — সংযোগ ফিরলে আবার চেষ্টা করো"; save/commit buttons disabled; unsaved form input kept in memory<br>**Permission Denied / Access Restricted:** Guest → Sign in; wrong role → 403 page (server-enforced, B.1 criterion 9) |
| Preview mock data | New MCQ, জীববিজ্ঞান ২য় পত্র অধ্যায় ৫ |
| Open decisions | Q12 |

#### ADM-11 · Exam sources

| Field | Detail |
| --- | --- |
| Route | `/admin/exam-sources` — **[PROPOSED ROUTE — FOUNDER APPROVAL REQUIRED]** |
| Phase · Slice | Phase 2 · P2-S9 (J.2). In Phase 1 the importer may create sources (QUESTION_DATA_FORMAT §4), so no Phase 1 screen |
| Roles / access | Content Admin, Super Admin |
| Purpose · primary action | List and create board/university papers. Primary: "নতুন বছরের পেপার তৈরি" (bulk wizard) |
| Layout (360 px · 1280 px) | Table filterable by body/year/subject; expected question count; syllabus variant; setCode empty for board papers |
| Entry · exit | Entry: admin rail. Exit: Exam-source wizard modal |
| States | **Loading:** Skeleton after 300 ms matching the final layout<br>**Empty:** Filter empty line<br>**Error:** Plain-Bengali error + "আবার চেষ্টা করো" + reference id (K.8); second board paper for the same slot blocked (`board_paper_no_set`)<br>**Success / Populated:** Rows<br>**Offline / Reconnecting:** Banner "অফলাইন — সংযোগ ফিরলে আবার চেষ্টা করো"; save/commit buttons disabled; unsaved form input kept in memory<br>**Permission Denied / Access Restricted:** Guest → Sign in; wrong role → 403 page (server-enforced, B.1 criterion 9) |
| Preview mock data | ঢাকা · ২০২৫ · পদার্থ ১ম · MCQ · প্রত্যাশিত ২৫ |
| Open decisions | None |

#### ADM-12 · Duplicate review queue

| Field | Detail |
| --- | --- |
| Route | `/admin/duplicates` — **[PROPOSED ROUTE — FOUNDER APPROVAL REQUIRED]** |
| Phase · Slice | Phase 2 · P2-S9 |
| Roles / access | Content Editor, Content Admin, Super Admin (merge: Content Admin) |
| Purpose · primary action | Resolve near-duplicates. Primary: Same / Variant / Different |
| Layout (360 px · 1280 px) | Side-by-side pair with differences highlighted (marker + colour), action bar |
| Entry · exit | Entry: admin home, import warnings. Exit: Merge modal |
| States | **Loading:** Skeleton after 300 ms matching the final layout<br>**Empty:** "কোনো সম্ভাব্য ডুপ্লিকেট নেই"<br>**Error:** Plain-Bengali error + "আবার চেষ্টা করো" + reference id (K.8)<br>**Success / Populated:** Pairs<br>**Offline / Reconnecting:** Banner "অফলাইন — সংযোগ ফিরলে আবার চেষ্টা করো"; save/commit buttons disabled; unsaved form input kept in memory<br>**Permission Denied / Access Restricted:** Guest → Sign in; wrong role → 403 page (server-enforced, B.1 criterion 9) |
| Preview mock data | Pair: ঢাকা ২০২৪ Q7 vs রাজশাহী ২০২৪ Q12, similarity ০.৯১ |
| Open decisions | None |

#### ADM-13 · Recent bulk actions

| Field | Detail |
| --- | --- |
| Route | `/admin/bulk-actions` — **[PROPOSED ROUTE — FOUNDER APPROVAL REQUIRED]** |
| Phase · Slice | Phase 2 · P2-S9 |
| Roles / access | Content Editor, Content Admin, Super Admin (own actions; Content Admin sees all) |
| Purpose · primary action | Undo within 24 hours. Primary: "আনডু" |
| Layout (360 px · 1280 px) | Rows: action, count, actor, time, undo countdown |
| Entry · exit | Entry: toast link, admin rail. Exit: list |
| States | **Loading:** Skeleton after 300 ms matching the final layout<br>**Empty:** "গত ২৪ ঘণ্টায় কোনো বাল্ক কাজ নেই"<br>**Error:** Plain-Bengali error + "আবার চেষ্টা করো" + reference id (K.8)<br>**Success / Populated:** Rows<br>**Offline / Reconnecting:** Banner "অফলাইন — সংযোগ ফিরলে আবার চেষ্টা করো"; save/commit buttons disabled; unsaved form input kept in memory<br>**Permission Denied / Access Restricted:** Guest → Sign in; wrong role → 403 page (server-enforced, B.1 criterion 9) |
| Preview mock data | "৩২টি প্রশ্নে অধ্যায় যোগ · ১০ মিনিট আগে" |
| Open decisions | None |

#### ADM-14 · Reports queue

| Field | Detail |
| --- | --- |
| Route | `/admin/reports` — **[PROPOSED ROUTE — FOUNDER APPROVAL REQUIRED]** |
| Phase · Slice | Phase 2 · P2-S5 |
| Roles / access | Content Editor, Content Admin, Admin, Super Admin |
| Purpose · primary action | Handle mistake reports. Primary: "ঠিক করো" (opens editor) |
| Layout (360 px · 1280 px) | Grouped by question; category, comment, version reported, student's answer if from an attempt; age with overdue marker (48 h); actions Fix / Not a mistake / Duplicate / Hide |
| Entry · exit | Entry: admin home count. Exit: ADM-09, resolve modals |
| States | **Loading:** Skeleton after 300 ms matching the final layout<br>**Empty:** "কোনো খোলা রিপোর্ট নেই"<br>**Error:** Plain-Bengali error + "আবার চেষ্টা করো" + reference id (K.8)<br>**Success / Populated:** Groups<br>**Offline / Reconnecting:** Banner "অফলাইন — সংযোগ ফিরলে আবার চেষ্টা করো"; save/commit buttons disabled; unsaved form input kept in memory<br>**Permission Denied / Access Restricted:** Guest → Sign in; wrong role → 403 page (server-enforced, B.1 criterion 9) |
| Preview mock data | Q3RT8WX · ৪ জন রিপোর্ট · "উত্তর ভুল" · ৫২ ঘণ্টা (বিলম্বিত) |
| Open decisions | None |

#### ADM-15 · Payments queue

| Field | Detail |
| --- | --- |
| Route | `/admin/payments` — **[PROPOSED ROUTE — FOUNDER APPROVAL REQUIRED]** |
| Phase · Slice | Phase 2 · P2-S8 |
| Roles / access | Admin, Super Admin |
| Purpose · primary action | Approve or reject payments, oldest first. Primary: row → detail |
| Layout (360 px · 1280 px) | Table: plan, expected, claimed (difference marked with icon + text), masked sender (`017••••3421`), trxId, reference code, submitted; search by trxId/sender/reference/email; "আগে বাতিল" badge |
| Entry · exit | Entry: admin home count. Exit: ADM-16 |
| States | **Loading:** Skeleton after 300 ms matching the final layout<br>**Empty:** "কোনো পেন্ডিং পেমেন্ট নেই"<br>**Error:** Plain-Bengali error + "আবার চেষ্টা করো" + reference id (K.8)<br>**Success / Populated:** Rows<br>**Offline / Reconnecting:** Banner "অফলাইন — সংযোগ ফিরলে আবার চেষ্টা করো"; save/commit buttons disabled; unsaved form input kept in memory<br>**Permission Denied / Access Restricted:** Guest → Sign in; wrong role → 403 page (server-enforced, B.1 criterion 9) |
| Preview mock data | ৳৪৯৯ প্রত্যাশিত · ৳৪৯৯ দাবি · 9BH2KX4LQ1 · HK7Q2M · ৩ ঘণ্টা আগে |
| Open decisions | Q7 |

#### ADM-16 · Payment detail

| Field | Detail |
| --- | --- |
| Route | `/admin/payments/[paymentId]` — **[PROPOSED ROUTE — FOUNDER APPROVAL REQUIRED]** |
| Phase · Slice | Phase 2 · P2-S8 |
| Roles / access | Admin, Super Admin (full sender number visible here only, I.10) |
| Purpose · primary action | Decide one payment. Primary: "অনুমোদন" (Approve modal); also Reject, Edit, Reopen, Reverse |
| Layout (360 px · 1280 px) | Payment facts, user's past payments, `PaymentAuditLog` timeline |
| Entry · exit | Entry: ADM-15. Exit: back to queue (next item) |
| States | **Loading:** Skeleton after 300 ms matching the final layout<br>**Empty:** Not applicable<br>**Error:** Plain-Bengali error + "আবার চেষ্টা করো" + reference id (K.8); concurrent approval → "আগেই অনুমোদিত"<br>**Success / Populated:** Status updated with audit entry<br>**Offline / Reconnecting:** Banner "অফলাইন — সংযোগ ফিরলে আবার চেষ্টা করো"; save/commit buttons disabled; unsaved form input kept in memory<br>**Permission Denied / Access Restricted:** Guest → Sign in; wrong role → 403 page (server-enforced, B.1 criterion 9) |
| Preview mock data | Sender 01712345678 · trxId 9BH2KX4LQ1 · audit: SUBMITTED 21 Dec 10:14 |
| Open decisions | Q7 |

#### ADM-17 · Plans list

| Field | Detail |
| --- | --- |
| Route | `/admin/plans` — **[PROPOSED ROUTE — FOUNDER APPROVAL REQUIRED]** |
| Phase · Slice | Phase 2 · P2-S8 |
| Roles / access | Admin, Super Admin |
| Purpose · primary action | See plans. Primary: "নতুন প্ল্যান" |
| Layout (360 px · 1280 px) | Rows: code, audience, price, duration/fixed end, status, rank |
| Entry · exit | Entry: admin rail. Exit: ADM-18 |
| States | **Loading:** Skeleton after 300 ms matching the final layout<br>**Empty:** Not applicable (free plan always exists)<br>**Error:** Plain-Bengali error + "আবার চেষ্টা করো" + reference id (K.8)<br>**Success / Populated:** Rows<br>**Offline / Reconnecting:** Banner "অফলাইন — সংযোগ ফিরলে আবার চেষ্টা করো"; save/commit buttons disabled; unsaved form input kept in memory<br>**Permission Denied / Access Restricted:** Guest → Sign in; wrong role → 403 page (server-enforced, B.1 criterion 9) |
| Preview mock data | PREMIUM_6M · STUDENT · ৳৪৯৯ · ১৮০ দিন · ACTIVE |
| Open decisions | Q4 |

#### ADM-18 · Plan editor

| Field | Detail |
| --- | --- |
| Route | `/admin/plans/[planId]` — **[PROPOSED ROUTE — FOUNDER APPROVAL REQUIRED]** |
| Phase · Slice | Phase 2 · P2-S8 |
| Roles / access | Admin, Super Admin |
| Purpose · primary action | Edit plan and feature limits. Primary: "সেভ করো" |
| Layout (360 px · 1280 px) | Plan fields, feature-limit table (featureKey, value, period), preview of the student Pricing page |
| Entry · exit | Entry: ADM-17. Exit: back |
| States | **Loading:** Skeleton after 300 ms matching the final layout<br>**Empty:** Not applicable<br>**Error:** Validation errors (e.g. fixed end date in the past)<br>**Success / Populated:** Saved; price change applies to new submissions only (I.1)<br>**Offline / Reconnecting:** Banner "অফলাইন — সংযোগ ফিরলে আবার চেষ্টা করো"; save/commit buttons disabled; unsaved form input kept in memory<br>**Permission Denied / Access Restricted:** Guest → Sign in; wrong role → 403 page (server-enforced, B.1 criterion 9) |
| Preview mock data | EXAMS_PER_DAY 3 / DAY on Free |
| Open decisions | Q4 |

#### ADM-19 · Receiving accounts

| Field | Detail |
| --- | --- |
| Route | `/admin/payment-accounts` — **[PROPOSED ROUTE — FOUNDER APPROVAL REQUIRED]** |
| Phase · Slice | Phase 2 · P2-S8 |
| Roles / access | Admin, Super Admin |
| Purpose · primary action | Manage bKash receiving numbers. Primary: "নতুন অ্যাকাউন্ট" |
| Layout (360 px · 1280 px) | Rows: method, msisdn, label (free text), active toggle |
| Entry · exit | Entry: admin rail. Exit: Receiving-account drawer |
| States | **Loading:** Skeleton after 300 ms matching the final layout<br>**Empty:** "কোনো রিসিভিং অ্যাকাউন্ট নেই — পেমেন্ট নেওয়া যাবে না" (warning)<br>**Error:** Plain-Bengali error + "আবার চেষ্টা করো" + reference id (K.8)<br>**Success / Populated:** Rows<br>**Offline / Reconnecting:** Banner "অফলাইন — সংযোগ ফিরলে আবার চেষ্টা করো"; save/commit buttons disabled; unsaved form input kept in memory<br>**Permission Denied / Access Restricted:** Guest → Sign in; wrong role → 403 page (server-enforced, B.1 criterion 9) |
| Preview mock data | BKASH_SEND_MONEY · 01712345678 · label as typed by admin |
| Open decisions | Q7 |

#### ADM-20 · Users list

| Field | Detail |
| --- | --- |
| Route | `/admin/users` — **[PROPOSED ROUTE — FOUNDER APPROVAL REQUIRED]** |
| Phase · Slice | Phase 2 · P2-S9 |
| Roles / access | Admin, Super Admin |
| Purpose · primary action | Find a user. Primary: row → detail |
| Layout (360 px · 1280 px) | Search by email/name/reference code; columns: roles, plan, status |
| Entry · exit | Entry: admin rail, payment detail. Exit: ADM-21 |
| States | **Loading:** Skeleton after 300 ms matching the final layout<br>**Empty:** Search empty line<br>**Error:** Plain-Bengali error + "আবার চেষ্টা করো" + reference id (K.8)<br>**Success / Populated:** Rows<br>**Offline / Reconnecting:** Banner "অফলাইন — সংযোগ ফিরলে আবার চেষ্টা করো"; save/commit buttons disabled; unsaved form input kept in memory<br>**Permission Denied / Access Restricted:** Guest → Sign in; wrong role → 403 page (server-enforced, B.1 criterion 9) |
| Preview mock data | rafi@example.com · STUDENT · প্রিমিয়াম · ACTIVE |
| Open decisions | None |

#### ADM-21 · User detail

| Field | Detail |
| --- | --- |
| Route | `/admin/users/[userId]` — **[PROPOSED ROUTE — FOUNDER APPROVAL REQUIRED]** |
| Phase · Slice | Phase 2 · P2-S9 (entitlement viewer from P2-S8) |
| Roles / access | Admin, Super Admin (role assignment: Super Admin only) |
| Purpose · primary action | Manage one account. Primary: context action (grant entitlement, suspend, assign role) |
| Layout (360 px · 1280 px) | Profile, roles, entitlements (grant/revoke), payments, sessions, audit excerpt |
| Entry · exit | Entry: ADM-20. Exit: Role / Entitlement / Suspend modals |
| States | **Loading:** Skeleton after 300 ms matching the final layout<br>**Empty:** Not applicable<br>**Error:** Plain-Bengali error + "আবার চেষ্টা করো" + reference id (K.8)<br>**Success / Populated:** Profile<br>**Offline / Reconnecting:** Banner "অফলাইন — সংযোগ ফিরলে আবার চেষ্টা করো"; save/commit buttons disabled; unsaved form input kept in memory<br>**Permission Denied / Access Restricted:** Guest → Sign in; wrong role → 403 page (server-enforced, B.1 criterion 9) |
| Preview mock data | রাফি · STUDENT · Entitlement PREMIUM_6M ২১ ডিসেম্বর ২০২৬ – ১৯ জুন ২০২৭ |
| Open decisions | Q13 staff 2FA |

#### ADM-22 · Notices admin

| Field | Detail |
| --- | --- |
| Route | `/admin/notices` — **[PROPOSED ROUTE — FOUNDER APPROVAL REQUIRED]** |
| Phase · Slice | Phase 2 · P2-S9 |
| Roles / access | Admin, Super Admin |
| Purpose · primary action | Create notices. Primary: "নতুন নোটিশ" |
| Layout (360 px · 1280 px) | Rows: title, audience, window, pinned |
| Entry · exit | Entry: admin rail. Exit: Notice drawer |
| States | **Loading:** Skeleton after 300 ms matching the final layout<br>**Empty:** "কোনো নোটিশ নেই"<br>**Error:** Plain-Bengali error + "আবার চেষ্টা করো" + reference id (K.8)<br>**Success / Populated:** Rows<br>**Offline / Reconnecting:** Banner "অফলাইন — সংযোগ ফিরলে আবার চেষ্টা করো"; save/commit buttons disabled; unsaved form input kept in memory<br>**Permission Denied / Access Restricted:** Guest → Sign in; wrong role → 403 page (server-enforced, B.1 criterion 9) |
| Preview mock data | "মডেল টেস্ট ১" · শিক্ষার্থী · পিন করা |
| Open decisions | None |

#### ADM-23 · Model tests list

| Field | Detail |
| --- | --- |
| Route | `/admin/model-tests` (founder-directed, P2-S6b) |
| Phase · Slice | Phase 2 · P2-S6 |
| Roles / access | Content Admin, Admin, Super Admin [assumption: PRD C.0 has no explicit exam-authoring row; see §D.2] |
| Purpose · primary action | Manage admin-scheduled model tests. Primary: "নতুন মডেল টেস্ট" |
| Layout (360 px · 1280 px) | Rows: title, status, window, ranked, Premium-only, attempts |
| Entry · exit | Entry: admin rail. Exit: ADM-24 |
| States | **Loading:** Skeleton after 300 ms matching the final layout<br>**Empty:** "কোনো মডেল টেস্ট নেই"<br>**Error:** Plain-Bengali error + "আবার চেষ্টা করো" + reference id (K.8)<br>**Success / Populated:** Rows<br>**Offline / Reconnecting:** Banner "অফলাইন — সংযোগ ফিরলে আবার চেষ্টা করো"; save/commit buttons disabled; unsaved form input kept in memory<br>**Permission Denied / Access Restricted:** Guest → Sign in; wrong role → 403 page (server-enforced, B.1 criterion 9) |
| Preview mock data | এইচএসসি ২০২৬ পদার্থ মডেল টেস্ট ১ · PUBLISHED · র‍্যাঙ্কড |
| Open decisions | Q6 |

#### ADM-24 · Model test editor

| Field | Detail |
| --- | --- |
| Route | `/admin/model-tests/[examId]` (founder-directed, P2-S6b) |
| Phase · Slice | Phase 2 · P2-S6 |
| Roles / access | As ADM-23 |
| Purpose · primary action | Build a model test. Primary: "প্রকাশ করো" (Publish confirm) |
| Layout (360 px · 1280 px) | Settings (duration, marks, negative marks, window, ranked, linear navigation, result release, required plan feature), question list with picker (blocks kept whole; examOnly allowed here only), warnings for archived pinned versions (G.1) |
| Entry · exit | Entry: ADM-23. Exit: back |
| States | **Loading:** Skeleton after 300 ms matching the final layout<br>**Empty:** No questions yet: "প্রশ্ন যোগ করো"<br>**Error:** Validation (MCQ only; no duplicates)<br>**Success / Populated:** Published<br>**Offline / Reconnecting:** Banner "অফলাইন — সংযোগ ফিরলে আবার চেষ্টা করো"; save/commit buttons disabled; unsaved form input kept in memory<br>**Permission Denied / Access Restricted:** Guest → Sign in; wrong role → 403 page (server-enforced, B.1 criterion 9) |
| Preview mock data | ২৫ প্রশ্ন, ২৫ মিনিট, −০.২৫, ফল প্রকাশ রাত ১০টা |
| Open decisions | Q6 |

#### ADM-25 · Settings (feature, verification and system configuration)

| Field | Detail |
| --- | --- |
| Route | `/admin/settings` — **[PROPOSED ROUTE — FOUNDER APPROVAL REQUIRED]** |
| Phase · Slice | Phase 2 · P2-S9 (J.11, J.12) |
| Roles / access | Super Admin (C.0: feature and system settings) |
| Purpose · primary action | Change `AppSetting` values. Primary: per-setting "সেভ" |
| Layout (360 px · 1280 px) | Grouped settings (Guest limits, Exam defaults, Search, Engagement, Payments, PDF, Notices, Verification switches) with default, description, last change |
| Entry · exit | Entry: admin rail. Exit: Setting-change confirm modal |
| States | **Loading:** Skeleton after 300 ms matching the final layout<br>**Empty:** Not applicable (typed defaults always exist)<br>**Error:** Validation per type<br>**Success / Populated:** Saved with audit<br>**Offline / Reconnecting:** Banner "অফলাইন — সংযোগ ফিরলে আবার চেষ্টা করো"; save/commit buttons disabled; unsaved form input kept in memory<br>**Permission Denied / Access Restricted:** Guest → Sign in; wrong role → 403 page (server-enforced, B.1 criterion 9) |
| Preview mock data | guestRevealsPerDay ১০ (default ১০) · graceSeconds ৩০ · requireExplanationToPublish বন্ধ (চালু করলে ৮১২টি প্রশ্ন আটকাবে) |
| Open decisions | Q1, Q3 (values are defaults) |

#### ADM-26 · Audit log

| Field | Detail |
| --- | --- |
| Route | `/admin/audit` — **[PROPOSED ROUTE — FOUNDER APPROVAL REQUIRED]** |
| Phase · Slice | Phase 2 · P2-S9 (J.14; audit table exists from P1-S2) |
| Roles / access | Content Admin (own actions), Admin, Super Admin (CSV export: Super Admin) |
| Purpose · primary action | Trace changes. Primary: filter |
| Layout (360 px · 1280 px) | Filters: actor, entity by public code, action, date; rows with before/after expandable |
| Entry · exit | Entry: admin rail, editor Audit tab. Exit: entity links |
| States | **Loading:** Skeleton after 300 ms matching the final layout<br>**Empty:** Filter empty line<br>**Error:** Plain-Bengali error + "আবার চেষ্টা করো" + reference id (K.8)<br>**Success / Populated:** Rows<br>**Offline / Reconnecting:** Banner "অফলাইন — সংযোগ ফিরলে আবার চেষ্টা করো"; save/commit buttons disabled; unsaved form input kept in memory<br>**Permission Denied / Access Restricted:** Guest → Sign in; wrong role → 403 page (server-enforced, B.1 criterion 9) |
| Preview mock data | "নাসরিন · Q7K2M9P · নতুন সংস্করণ v3 (টাইপো)" |
| Open decisions | None |

#### ADM-27 · System monitor

| Field | Detail |
| --- | --- |
| Route | `/admin/system` — **[PROPOSED ROUTE — FOUNDER APPROVAL REQUIRED]** |
| Phase · Slice | Phase 2 · P2-S10 (M.12 charts; the sampling script itself is P1-S9 and has no UI) [slice assumption, see §D.2] |
| Roles / access | Super Admin, Admin [assumption] |
| Purpose · primary action | Watch memory, disk, queues, database. Primary: time-range chips |
| Layout (360 px · 1280 px) | Per-container memory/CPU charts vs limits (4 GB total line), disk usage vs 60 GB with 70/85% markers, queue depths, `pg_stat_statements` top queries, backup freshness |
| Entry · exit | Entry: admin rail. Exit: none |
| States | **Loading:** Skeleton after 300 ms matching the final layout<br>**Empty:** No samples yet: "এখনো কোনো ডেটা আসেনি"<br>**Error:** Plain-Bengali error + "আবার চেষ্টা করো" + reference id (K.8)<br>**Success / Populated:** Charts with text values<br>**Offline / Reconnecting:** Banner "অফলাইন — সংযোগ ফিরলে আবার চেষ্টা করো"; save/commit buttons disabled; unsaved form input kept in memory<br>**Permission Denied / Access Restricted:** Guest → Sign in; wrong role → 403 page (server-enforced, B.1 criterion 9) |
| Preview mock data | db 910/1280 MB · web 520/768 MB · worker 210/384 MB · disk 18.2/60 GB |
| Open decisions | None |

### A.5 Teacher portal pages (Phase 3)

#### TCH-01 · Teacher application

| Field | Detail |
| --- | --- |
| Route | `/teacher/apply` — **[PROPOSED ROUTE — FOUNDER APPROVAL REQUIRED]** |
| Phase · Slice | Phase 3 · P3 (H.1) |
| Roles / access | Any verified-email user |
| Purpose · primary action | Apply to become a teacher. Primary: "আবেদন জমা দাও" |
| Layout (360 px · 1280 px) | Fields: full name, institution, subjects, mobile, optional proof upload (private). Status view after submission |
| Entry · exit | Entry: Me hub link, Pricing footer. Exit: status view |
| States | **Loading:** Skeleton after 300 ms matching the final layout<br>**Empty:** Not applicable (form)<br>**Error:** Field errors; upload too large<br>**Success / Populated:** "আবেদন যাচাই হচ্ছে" / approved / rejected with note<br>**Offline / Reconnecting:** Offline banner; last loaded data stays visible read-only; actions that need the server are disabled with a reason<br>**Permission Denied / Access Restricted:** Unverified email → Verify-email sheet; guest → Sign in |
| Preview mock data | নাম: মো. করিম · প্রতিষ্ঠান: আইডিয়াল কোচিং, রাজশাহী · বিষয়: পদার্থ |
| Open decisions | None |

#### TCH-02 · Teacher home

| Field | Detail |
| --- | --- |
| Route | `/teacher` — **[PROPOSED ROUTE — FOUNDER APPROVAL REQUIRED]** |
| Phase · Slice | Phase 3 · P3 |
| Roles / access | TEACHER role (suspended: read-only, downloads for 30 days, H.1) |
| Purpose · primary action | Start a paper. Primary: "নতুন পেপার" |
| Layout (360 px · 1280 px) | Quota counter, recent papers, recent online exams, plan line. Desktop: teacher left rail |
| Entry · exit | Entry: sign-in redirect for teachers, Me hub. Exit: TCH-03–TCH-11 |
| States | **Loading:** Skeleton after 300 ms matching the final layout<br>**Empty:** "প্রথম পেপারটা বানাও"<br>**Error:** Plain-Bengali error + "আবার চেষ্টা করো" + reference id (K.8)<br>**Success / Populated:** Populated<br>**Offline / Reconnecting:** Offline banner; last loaded data stays visible read-only; actions that need the server are disabled with a reason<br>**Permission Denied / Access Restricted:** Non-teacher → 403; suspended → banner and disabled generation |
| Preview mock data | এই মাসে বাকি ২/৩ · "আইডিয়াল কোচিং সাপ্তাহিক পরীক্ষা ৩" |
| Open decisions | Q10 quota unit |

#### TCH-03 · My papers

| Field | Detail |
| --- | --- |
| Route | `/teacher/papers` — **[PROPOSED ROUTE — FOUNDER APPROVAL REQUIRED]** |
| Phase · Slice | Phase 3 · P3 |
| Roles / access | Teacher (own papers only) |
| Purpose · primary action | Find a paper. Primary: "নতুন পেপার" |
| Layout (360 px · 1280 px) | Rows: title, type, sets, last generated, status |
| Entry · exit | Entry: TCH-02. Exit: TCH-04 |
| States | **Loading:** Skeleton after 300 ms matching the final layout<br>**Empty:** "কোনো পেপার নেই"<br>**Error:** Plain-Bengali error + "আবার চেষ্টা করো" + reference id (K.8)<br>**Success / Populated:** Rows<br>**Offline / Reconnecting:** Offline banner; last loaded data stays visible read-only; actions that need the server are disabled with a reason<br>**Permission Denied / Access Restricted:** Non-teacher → 403 |
| Preview mock data | MCQ · ২৫ প্রশ্ন · ৩ সেট · গতকাল তৈরি |
| Open decisions | H.2 saved-paper limit [LD-PENDING] |

#### TCH-04 · Paper Builder

| Field | Detail |
| --- | --- |
| Route | `/teacher/papers/[paperId]` — **[PROPOSED ROUTE — FOUNDER APPROVAL REQUIRED]** |
| Phase · Slice | Phase 3 · P3 (H.2–H.4) |
| Roles / access | Teacher (owner) |
| Purpose · primary action | Build and generate. Primary: "তৈরি করো" (Generate confirm modal) |
| Layout (360 px · 1280 px) | Teacher Paper Builder layout: finder · paper list (reorder, remove, swap with variation, stimulus blocks as units) · summary (count, marks, warnings), quota counter, PDF status indicator. Mobile: tabs |
| Entry · exit | Entry: TCH-03, TCH-02. Exit: TCH-05 after generation |
| States | **Loading:** Skeleton after 300 ms matching the final layout; draft auto-save indicator<br>**Empty:** New paper: "প্রশ্ন যোগ করো" with finder open<br>**Error:** Max questions reached (MCQ 100 / CQ 12 default); archived question warning<br>**Success / Populated:** Ready to generate<br>**Offline / Reconnecting:** Offline banner; last loaded data stays visible read-only; actions that need the server are disabled with a reason; builder edits disabled with reason (the PRD defines no offline drafts)<br>**Permission Denied / Access Restricted:** Not owner → 403; quota exhausted → message in Generate modal |
| Preview mock data | ২৫টি MCQ পদার্থ ১ম, অধ্যায় ২–৩, ২ কলাম, ৩ সেট |
| Open decisions | Q10; H.2 limits [LD-PENDING] |

#### TCH-05 · Paper snapshot (sets and downloads)

| Field | Detail |
| --- | --- |
| Route | `/teacher/papers/[paperId]/snapshots/[snapshotId]` — **[PROPOSED ROUTE — FOUNDER APPROVAL REQUIRED]** |
| Phase · Slice | Phase 3 · P3 (H.4, H.8–H.10) |
| Roles / access | Teacher (owner), Super Admin |
| Purpose · primary action | Preview sets and download. Primary: "সব ডাউনলোড" (only when `filesReadyAt` set) |
| Layout (360 px · 1280 px) | Set A/B/C tabs with order preview; per kind/set PDF status; download buttons; expired state with free regeneration |
| Entry · exit | Entry: TCH-04. Exit: downloads (presigned URL) |
| States | **Loading:** Generation progress per file (QUEUED/RUNNING)<br>**Empty:** Not applicable<br>**Error:** FAILED → "হয়নি — আবার চেষ্টা করো"; quota released message<br>**Success / Populated:** All files ready<br>**Offline / Reconnecting:** Offline banner; last loaded data stays visible read-only; actions that need the server are disabled with a reason<br>**Permission Denied / Access Restricted:** `409 FILES_NOT_READY` → status view; regeneration cap reached → message (H.9) |
| Preview mock data | Set A MCQ প্রশ্ন ✓ · উত্তরপত্র ✓ · Set B তৈরি হচ্ছে |
| Open decisions | Q10 |

#### TCH-06 · Online exams list

| Field | Detail |
| --- | --- |
| Route | `/teacher/exams` — **[PROPOSED ROUTE — FOUNDER APPROVAL REQUIRED]** |
| Phase · Slice | Phase 3 · P3 (H.11) |
| Roles / access | Teacher |
| Purpose · primary action | Manage online exams. Primary: "নতুন অনলাইন পরীক্ষা" |
| Layout (360 px · 1280 px) | Rows: title, window, join code, attempts |
| Entry · exit | Entry: TCH-02. Exit: TCH-07, TCH-08 |
| States | **Loading:** Skeleton after 300 ms matching the final layout<br>**Empty:** "কোনো অনলাইন পরীক্ষা নেই"<br>**Error:** Plain-Bengali error + "আবার চেষ্টা করো" + reference id (K.8)<br>**Success / Populated:** Rows<br>**Offline / Reconnecting:** Offline banner; last loaded data stays visible read-only; actions that need the server are disabled with a reason<br>**Permission Denied / Access Restricted:** Monthly limit reached → plan notice (I.2) |
| Preview mock data | সাপ্তাহিক পরীক্ষা ৩ · কোড K7Q2MA · ৪২ জন |
| Open decisions | Q4 teacher limits |

#### TCH-07 · Online exam setup

| Field | Detail |
| --- | --- |
| Route | `/teacher/exams/[examId]` — **[PROPOSED ROUTE — FOUNDER APPROVAL REQUIRED]** |
| Phase · Slice | Phase 3 · P3 |
| Roles / access | Teacher (owner) |
| Purpose · primary action | Configure and share. Primary: "প্রকাশ করো" then Share modal |
| Layout (360 px · 1280 px) | From an MCQ paper: window, duration, marks, negative marks, result release, attempts; link + 6-char join code |
| Entry · exit | Entry: TCH-06, TCH-03. Exit: Share modal, TCH-08 |
| States | **Loading:** Skeleton after 300 ms matching the final layout<br>**Empty:** No MCQ paper yet: "আগে একটি MCQ পেপার বানাও"<br>**Error:** Validation<br>**Success / Populated:** Published<br>**Offline / Reconnecting:** Offline banner; last loaded data stays visible read-only; actions that need the server are disabled with a reason<br>**Permission Denied / Access Restricted:** Not owner → 403 |
| Preview mock data | কোড K7Q2MA · শুক্র ৮–৯টা · ৩০ মিনিট |
| Open decisions | Q6 |

#### TCH-08 · Online exam results

| Field | Detail |
| --- | --- |
| Route | `/teacher/exams/[examId]/results` — **[PROPOSED ROUTE — FOUNDER APPROVAL REQUIRED]** |
| Phase · Slice | Phase 3 · P3 |
| Roles / access | Teacher (owner) |
| Purpose · primary action | See results. Primary: "CSV ডাউনলোড" |
| Layout (360 px · 1280 px) | Results table (name, score, time), question-wise correct rate bars with numbers |
| Entry · exit | Entry: TCH-06. Exit: CSV |
| States | **Loading:** Skeleton after 300 ms matching the final layout<br>**Empty:** "এখনো কেউ পরীক্ষা দেয়নি"<br>**Error:** Plain-Bengali error + "আবার চেষ্টা করো" + reference id (K.8)<br>**Success / Populated:** Table<br>**Offline / Reconnecting:** Offline banner; last loaded data stays visible read-only; actions that need the server are disabled with a reason<br>**Permission Denied / Access Restricted:** Not owner → 403 |
| Preview mock data | ৪২ জন · গড় ১৭.৫/২৫ · প্রশ্ন ৯: ৩১% সঠিক |
| Open decisions | None |

#### TCH-09 · Private questions

| Field | Detail |
| --- | --- |
| Route | `/teacher/questions` — **[PROPOSED ROUTE — FOUNDER APPROVAL REQUIRED]** |
| Phase · Slice | Phase 3 · P3 (H.11) [LD-PENDING Q11] |
| Roles / access | Teacher |
| Purpose · primary action | Manage own questions. Primary: "নতুন প্রশ্ন" |
| Layout (360 px · 1280 px) | List with count vs limit ("৪৫/২০০") |
| Entry · exit | Entry: teacher rail. Exit: TCH-10 |
| States | **Loading:** Skeleton after 300 ms matching the final layout<br>**Empty:** "নিজের কোনো প্রশ্ন নেই"<br>**Error:** Plain-Bengali error + "আবার চেষ্টা করো" + reference id (K.8)<br>**Success / Populated:** Rows<br>**Offline / Reconnecting:** Offline banner; last loaded data stays visible read-only; actions that need the server are disabled with a reason<br>**Permission Denied / Access Restricted:** Limit reached → plan notice |
| Preview mock data | "আমাদের কোচিং টেস্ট: তড়িৎ প্রবাহ" MCQ |
| Open decisions | Q11 |

#### TCH-10 · Private question editor

| Field | Detail |
| --- | --- |
| Route | `/teacher/questions/[questionId]` — **[PROPOSED ROUTE — FOUNDER APPROVAL REQUIRED]** |
| Phase · Slice | Phase 3 · P3 [LD-PENDING Q11] |
| Roles / access | Teacher (owner) |
| Purpose · primary action | Create/edit a private question. Primary: "সেভ করো" |
| Layout (360 px · 1280 px) | Simplified editor (stem, options + correct radio, CQ sub-questions) with live preview |
| Entry · exit | Entry: TCH-09. Exit: back |
| States | **Loading:** Skeleton after 300 ms matching the final layout<br>**Empty:** Not applicable<br>**Error:** Field/formula errors inline<br>**Success / Populated:** Saved<br>**Offline / Reconnecting:** Offline banner; last loaded data stays visible read-only; actions that need the server are disabled with a reason<br>**Permission Denied / Access Restricted:** Not owner → 403 |
| Preview mock data | MCQ with one formula `$I = \frac{V}{R}$` |
| Open decisions | Q11 |

#### TCH-11 · Teacher plan and quota

| Field | Detail |
| --- | --- |
| Route | `/teacher/plan` — **[PROPOSED ROUTE — FOUNDER APPROVAL REQUIRED]** |
| Phase · Slice | Phase 3 · P3 |
| Roles / access | Teacher |
| Purpose · primary action | See plan, quota and buy a teacher plan. Primary: "প্ল্যান নাও" → STU-16 checkout |
| Layout (360 px · 1280 px) | Current plan, period usage (consumed/reserved/limit), teacher plans list |
| Entry · exit | Entry: quota counter, teacher rail. Exit: STU-16 |
| States | **Loading:** Skeleton after 300 ms matching the final layout<br>**Empty:** Not applicable (free teacher plan always exists)<br>**Error:** Plain-Bengali error + "আবার চেষ্টা করো" + reference id (K.8)<br>**Success / Populated:** Usage<br>**Offline / Reconnecting:** Offline banner; last loaded data stays visible read-only; actions that need the server are disabled with a reason<br>**Permission Denied / Access Restricted:** Non-teacher → 403 |
| Preview mock data | ফ্রি শিক্ষক: ৩/মাস · ব্যবহৃত ১ · রিজার্ভ ০ |
| Open decisions | Q4 (teacher prices set before Phase 3), Q10 |

#### TCH-12 · Join teacher exam

| Field | Detail |
| --- | --- |
| Route | `/join/[code]` — **[PROPOSED ROUTE — FOUNDER APPROVAL REQUIRED]** |
| Phase · Slice | Phase 3 · P3 (H.11) |
| Roles / access | Signed-in students (account required) |
| Purpose · primary action | Enter a teacher's exam. Primary: "পরীক্ষা শুরু করো" → STU-06 |
| Layout (360 px · 1280 px) | Exam intro facts (teacher name, window, duration) — same pattern as STU-05 |
| Entry · exit | Entry: shared link, Join-code sheet. Exit: STU-06 |
| States | **Loading:** Skeleton after 300 ms matching the final layout<br>**Empty:** Not applicable<br>**Error:** Wrong/expired code: "কোডটা মেলেনি বা মেয়াদ শেষ"<br>**Success / Populated:** Ready to start<br>**Offline / Reconnecting:** Offline banner; last loaded data stays visible read-only; actions that need the server are disabled with a reason<br>**Permission Denied / Access Restricted:** Guest → Login prompt sheet; window not open → time message |
| Preview mock data | আইডিয়াল কোচিং · সাপ্তাহিক পরীক্ষা ৩ · শুক্র ৮–৯টা |
| Open decisions | None |

#### TCH-13 · Teacher applications (admin)

| Field | Detail |
| --- | --- |
| Route | `/admin/teachers` — **[PROPOSED ROUTE — FOUNDER APPROVAL REQUIRED]** |
| Phase · Slice | Phase 3 · P3 (J.10) |
| Roles / access | Admin, Super Admin |
| Purpose · primary action | Review applications. Primary: row → detail |
| Layout (360 px · 1280 px) | Queue: name, institution, subjects, submitted, status |
| Entry · exit | Entry: admin rail. Exit: TCH-14 |
| States | **Loading:** Skeleton after 300 ms matching the final layout<br>**Empty:** "কোনো আবেদন নেই"<br>**Error:** Plain-Bengali error + "আবার চেষ্টা করো" + reference id (K.8)<br>**Success / Populated:** Rows<br>**Offline / Reconnecting:** Banner "অফলাইন — সংযোগ ফিরলে আবার চেষ্টা করো"; save/commit buttons disabled; unsaved form input kept in memory<br>**Permission Denied / Access Restricted:** Guest → Sign in; wrong role → 403 page (server-enforced, B.1 criterion 9) |
| Preview mock data | মো. করিম · আইডিয়াল কোচিং · PENDING |
| Open decisions | None |

#### TCH-14 · Teacher detail (admin)

| Field | Detail |
| --- | --- |
| Route | `/admin/teachers/[userId]` — **[PROPOSED ROUTE — FOUNDER APPROVAL REQUIRED]** |
| Phase · Slice | Phase 3 · P3 (J.9, J.10) |
| Roles / access | Admin, Super Admin |
| Purpose · primary action | Approve/reject, suspend, adjust quota. Primary: "অনুমোদন" |
| Layout (360 px · 1280 px) | Application data, document viewer drawer, decision note, quota viewer (used/reserved/limit) with manual adjustment |
| Entry · exit | Entry: TCH-13. Exit: decision modals |
| States | **Loading:** Skeleton after 300 ms matching the final layout<br>**Empty:** Not applicable<br>**Error:** Plain-Bengali error + "আবার চেষ্টা করো" + reference id (K.8)<br>**Success / Populated:** Decision saved with audit<br>**Offline / Reconnecting:** Banner "অফলাইন — সংযোগ ফিরলে আবার চেষ্টা করো"; save/commit buttons disabled; unsaved form input kept in memory<br>**Permission Denied / Access Restricted:** Guest → Sign in; wrong role → 403 page (server-enforced, B.1 criterion 9) |
| Preview mock data | প্রমাণপত্র: institution-letter.jpg (presigned) |
| Open decisions | None |

### A.6 System, legal and error pages

#### SYS-01 · Not found (404)

| Field | Detail |
| --- | --- |
| Route | `Next.js `not-found` (any unmatched path)` |
| Phase · Slice | Phase 1 · P1-S2 (first UI slice; student styling P2-S1) |
| Roles / access | Everyone |
| Purpose · primary action | Recover from a dead link. Primary: "হোমে যাও" (students) / "অ্যাডমিন হোম" (staff) |
| Layout (360 px · 1280 px) | One line + search field + home link |
| Entry · exit | Entry: any bad URL, removed `examOnly`/archived question. Exit: Home, search |
| States | **Loading:** Not applicable (static content, no data fetch)<br>**Empty:** Not applicable (static content, no data fetch)<br>**Error:** Not applicable (is the error page)<br>**Success / Populated:** Message<br>**Offline / Reconnecting:** Not applicable (served by the app or the offline page)<br>**Permission Denied / Access Restricted:** Not applicable |
| Preview mock data | "এই পাতাটা খুঁজে পাওয়া যায়নি" |
| Open decisions | None |

#### SYS-02 · Server error (500)

| Field | Detail |
| --- | --- |
| Route | `Next.js `error` / `global-error` boundary` |
| Phase · Slice | Phase 1 · P1-S2 |
| Roles / access | Everyone |
| Purpose · primary action | Recover. Primary: "আবার চেষ্টা করো" |
| Layout (360 px · 1280 px) | Plain message + reference id + retry |
| Entry · exit | Entry: unhandled error. Exit: retry, home |
| States | **Loading:** Not applicable (static content, no data fetch)<br>**Empty:** Not applicable (static content, no data fetch)<br>**Error:** Not applicable (is the error page)<br>**Success / Populated:** Message<br>**Offline / Reconnecting:** Not applicable<br>**Permission Denied / Access Restricted:** Not applicable |
| Preview mock data | "কিছু একটা ঠিকমতো হয়নি · রেফারেন্স: 7F3K-21" |
| Open decisions | None |

#### SYS-03 · Access denied (403)

| Field | Detail |
| --- | --- |
| Route | `Rendered by server authorization on protected routes (`forbidden` page)` |
| Phase · Slice | Phase 1 · P1-S2 (B.1 criterion 9) |
| Roles / access | Signed-in users without the role |
| Purpose · primary action | Explain and redirect. Primary: "হোমে যাও" |
| Layout (360 px · 1280 px) | Message + needed role for staff ("এটা কনটেন্ট অ্যাডমিনের কাজ") |
| Entry · exit | Entry: any forbidden route. Exit: home |
| States | **Loading:** Not applicable (static content, no data fetch)<br>**Empty:** Not applicable (static content, no data fetch)<br>**Error:** Not applicable<br>**Success / Populated:** Message<br>**Offline / Reconnecting:** Not applicable<br>**Permission Denied / Access Restricted:** Is the permission-denied state |
| Preview mock data | Content Editor opening /admin/imports/new |
| Open decisions | None |

#### SYS-04 · Offline fallback

| Field | Detail |
| --- | --- |
| Route | `/offline` — **[PROPOSED ROUTE — FOUNDER APPROVAL REQUIRED]** |
| Phase · Slice | Phase 2 · P2-S1 (K.8 service worker) |
| Roles / access | Everyone |
| Purpose · primary action | Show what still works offline. Primary: list of cached pages |
| Layout (360 px · 1280 px) | Message "অফলাইন — আগের দেখা পাতাগুলো দেখা যাবে" + links to cached pages (max 50) |
| Entry · exit | Entry: service worker on uncached navigation. Exit: cached pages |
| States | **Loading:** Not applicable (static content, no data fetch)<br>**Empty:** No cached pages: "এখনো কোনো পাতা সেভ হয়নি — নেট এলে আবার চেষ্টা করো"<br>**Error:** Not applicable<br>**Success / Populated:** Cached list<br>**Offline / Reconnecting:** Is the offline state<br>**Permission Denied / Access Restricted:** Not applicable |
| Preview mock data | Cached: ঢাকা ২০২৫ পদার্থ ১ম MCQ, Q7K2M9P |
| Open decisions | None |

#### SYS-05 · Maintenance page

| Field | Detail |
| --- | --- |
| Route | `Static HTML served by the reverse proxy on 502 during deploys (M.2, M.14); not an app route` |
| Phase · Slice | Phase 1 · P1-S1 infra (PRD-named page; static file, no app code) |
| Roles / access | Everyone |
| Purpose · primary action | Explain a short restart. Primary: auto-refresh after 20 s + "আবার চেষ্টা করো" |
| Layout (360 px · 1280 px) | Inline-CSS static page, Bengali + English line, no web fonts (system stack) to stay tiny |
| Entry · exit | Entry: proxy on 502. Exit: refresh |
| States | **Loading:** Not applicable (static content, no data fetch)<br>**Empty:** Not applicable (static content, no data fetch)<br>**Error:** Not applicable<br>**Success / Populated:** Message<br>**Offline / Reconnecting:** Not applicable (served by the proxy)<br>**Permission Denied / Access Restricted:** Not applicable |
| Preview mock data | "একটু আপডেট হচ্ছে — ২০ সেকেন্ড পরে আবার চেষ্টা করো" |
| Open decisions | Q8 shared proxy vs own Nginx (who serves it) |

#### SYS-06 · Privacy policy

| Field | Detail |
| --- | --- |
| Route | `/privacy` — **[PROPOSED ROUTE — FOUNDER APPROVAL REQUIRED]** |
| Phase · Slice | Phase 2 · P2-S10 |
| Roles / access | Everyone (indexed) |
| Purpose · primary action | Read policy |
| Layout (360 px · 1280 px) | Text page 68ch |
| Entry · exit | Entry: footer, sign-up. Exit: back |
| States | **Loading:** Not applicable (static content, no data fetch)<br>**Empty:** Not applicable (static content, no data fetch)<br>**Error:** Not applicable (static ISR)<br>**Success / Populated:** Text<br>**Offline / Reconnecting:** Offline banner; service worker serves the cached copy if viewed before (K.8), else the Offline page<br>**Permission Denied / Access Restricted:** Not applicable |
| Preview mock data | Reviewed policy text (legal review required, B.2 dependencies) |
| Open decisions | Minors' data guidance (O.5) — not a Q item |

#### SYS-07 · Terms of use

| Field | Detail |
| --- | --- |
| Route | `/terms` — **[PROPOSED ROUTE — FOUNDER APPROVAL REQUIRED]** |
| Phase · Slice | Phase 2 · P2-S10 |
| Roles / access | Everyone (indexed) |
| Purpose · primary action | Read terms |
| Layout (360 px · 1280 px) | Text page |
| Entry · exit | Entry: footer. Exit: back |
| States | **Loading:** Not applicable (static content, no data fetch)<br>**Empty:** Not applicable (static content, no data fetch)<br>**Error:** Not applicable<br>**Success / Populated:** Text<br>**Offline / Reconnecting:** Offline banner; service worker serves the cached copy if viewed before (K.8), else the Offline page<br>**Permission Denied / Access Restricted:** Not applicable |
| Preview mock data | Reviewed terms text |
| Open decisions | None |

#### SYS-08 · Refund policy

| Field | Detail |
| --- | --- |
| Route | `/refund-policy` — **[PROPOSED ROUTE — FOUNDER APPROVAL REQUIRED]** |
| Phase · Slice | Phase 2 · P2-S10 |
| Roles / access | Everyone (indexed) |
| Purpose · primary action | Read refund rules |
| Layout (360 px · 1280 px) | Text page |
| Entry · exit | Entry: footer, checkout. Exit: back |
| States | **Loading:** Not applicable (static content, no data fetch)<br>**Empty:** Not applicable (static content, no data fetch)<br>**Error:** Not applicable<br>**Success / Populated:** Text<br>**Offline / Reconnecting:** Offline banner; service worker serves the cached copy if viewed before (K.8), else the Offline page<br>**Permission Denied / Access Restricted:** Not applicable |
| Preview mock data | Rules text [LD-PENDING] |
| Open decisions | Refund rules [LD-PENDING] (I.8) |

#### SYS-09 · Copyright and takedown

| Field | Detail |
| --- | --- |
| Route | `/copyright` — **[PROPOSED ROUTE — FOUNDER APPROVAL REQUIRED]** |
| Phase · Slice | Phase 2 · P2-S10 [PROPOSED — FOUNDER APPROVAL REQUIRED: the PRD lists privacy, terms and refund pages; the takedown action exists (C.8, O.5) but no page is named] |
| Roles / access | Everyone (indexed) |
| Purpose · primary action | Explain how to raise a copyright concern. Primary: "কপিরাইট সমস্যা জানাও" (opens Report sheet with category preset when on a question; otherwise contact email) |
| Layout (360 px · 1280 px) | Text page |
| Entry · exit | Entry: footer, About. Exit: back |
| States | **Loading:** Not applicable (static content, no data fetch)<br>**Empty:** Not applicable (static content, no data fetch)<br>**Error:** Not applicable<br>**Success / Populated:** Text<br>**Offline / Reconnecting:** Offline banner; service worker serves the cached copy if viewed before (K.8), else the Offline page<br>**Permission Denied / Access Restricted:** Not applicable |
| Preview mock data | Process text |
| Open decisions | None |

### A.7 Phase 4 pages (high-level; each needs its own PRD spec before build, B.4)

Cross-checked against **both** PRD B.4 (Phase 4 candidate list) and O.2 (feature-by-phase table). Every Phase 4 route is [PROPOSED ROUTE — FOUNDER APPROVAL REQUIRED] and `[PHASE-4-FUTURE]` in detail. No acceptance criteria are invented here.

| ID | Page | Route | Feature (PRD source) | Dependencies | Notes |
| --- | --- | --- | --- | --- | --- |
| P4-01 | Verification review queue | `/admin/review` | Verification workflow UI (B.4, O.2, J.11 `requireReviewBeforePublish`) | Reviewer role (O.3); PRD revision with acceptance criteria before build | Queue of versions awaiting review; decision modal. Reviewer role is new |
| P4-02 | Payment gateway return page | `/premium/return` | Official payment gateway (B.4, I.9) | Gateway choice (bKash PGW or aggregator); `PaymentProvider` interface (I.9) | Shows success/pending/failed after redirect; webhook does the real approval. Checkout itself reuses STU-16 with a gateway option |
| P4-03 | Admission home | `/admission` | University Admission module (B.4) | Admission sessions/units data; [PHASE-4-FUTURE] route and page content | Browse universities and units |
| P4-04 | Admission unit page | `/admission/[university]/[unit]` | University Admission module | [PHASE-4-FUTURE] | Past questions per unit, model tests entry |
| P4-05 | Admission data and blueprints (admin) | `/admin/admission` | Admission sessions, units, model test blueprints (B.4) | [PHASE-4-FUTURE] | Extends academic/exam-source admin |
| P4-06 | Referral | `/me/referral` | Referral system with abuse controls (B.4) | Reward rules [PHASE-4-FUTURE]; `Entitlement.source = REFERRAL` exists | Referral link, status of invites; share sheet |
| P4-07 | Organization home | `/org/[orgSlug]` | Organizations / institutions (B.4) | Org data model not yet in schema (O.4 forbids building it before Phase 4) | [PHASE-4-FUTURE] |
| P4-08 | Organization members | `/org/[orgSlug]/members` | Organizations with member roles | As P4-07 | Invite modal; roles [PHASE-4-FUTURE] |
| P4-09 | Rescoring tool (admin) | `/admin/rescoring` | Rescoring past attempts after key corrections (B.4, O.3) | Builds on `AttemptCorrectionNotice` | Pick a correction, preview affected attempts, confirm |
| P4-10 | Phone OTP sign-in | `/login/phone` | Phone OTP sign-in (B.4) | SMS provider [PHASE-4-FUTURE] | Phone field + OTP sheet |
| P4-11 | Notifications inbox | `/me/notifications` | In-app notifications and optional email (B.4) | Notification model [PHASE-4-FUTURE] | Desktop also gets a notification drawer; email preferences live in Settings (no new route) |
| P4-12 | Offline question packs | `/me/offline-packs` | Offline question packs (PWA) (B.4) | Pack format and storage limits [PHASE-4-FUTURE]; must keep exam leak rules | Download/manage packs |
| P4-13 | Advanced analytics | `/me/analytics` | Advanced analytics: family-level accuracy, appearance trends (B.4) | `ANALYTICS_ADVANCED` feature key (I.2) — see §D.2 scope note | Premium analytics page |

**Phase 4 items with no new route:**

| Item | Handling |
| --- | --- |
| SSC expansion (data only) | Reuses existing page types with new academic data. The canonical chapter path starts with `/hsc/…`, so SSC needs a parallel prefix (e.g. `/ssc/…`) [PHASE-4-FUTURE]; no new page types |
| Dark mode | Settings toggle + `[data-theme="dark"]` token block (DESIGN_SYSTEM §2); no route |
| Email notifications (optional) | Preferences section inside Settings (STU-15); no route |
| CQ answer PDFs | [LD-PENDING] (O.2 "decision"); no UI, route or acceptance criteria defined here |

B.4 ↔ O.2 cross-check: Verification workflow UI (P4-01) ✓ both; Payment gateway (P4-02) ✓ both; University Admission (P4-03–05) ✓ both; Referral (P4-06) ✓ both; Organizations (P4-07–08) ✓ both; Rescoring tool (P4-09) ✓ both; Phone OTP (P4-10) ✓ both; In-app notifications and optional email (P4-11; email in Settings) ✓ both (O.2 "Phone OTP, notifications, email"); Offline packs (P4-12) ✓ both; Dark mode ✓ O.2 only (no route); SSC expansion ✓ B.4 only (data only); Advanced analytics (P4-13) ✓ B.4 only; CQ answer PDFs ✓ O.2 "decision" only → `[LD-PENDING]`, not designed.

---

## Section B — Modal, bottom sheet and drawer inventory (Phases 1–4)

Inline states (the `409 IN_EXAM` lock notice, the `DEVICE_SUPERSEDED` screen, banners, toasts, tabs, the data-saver placeholder, the "view as printed" toggle) are not overlays and are specified in DESIGN_SYSTEM.md §4–5. Desktop variants that become inline columns (filters, question grid) are still listed once because the mobile form is an overlay.

### B.1 Phase 1 overlays (6)

| ID | Overlay · type | Slice | Parent page(s) · trigger | Roles / conditions | Primary action · dismissal | 360 px · 1280 px | States | Open decisions |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| OV-01 | Academic node create/edit · Drawer | P1-S3 | ADM-02 "নতুন যোগ করো" / row edit | Content Admin, Super Admin | Primary "সেভ করো"; dismiss ×/Esc/backdrop, unsaved-change prompt | Mobile full-height drawer from right; desktop 480 px right drawer | Loading on save; Error inline field errors + slug conflict; Success toast; Empty/Offline: save disabled offline; Permission: server 403 toast | None |
| OV-02 | Archive impact confirmation · Modal | P1-S3 | ADM-02 / ADM-03 archive | Content Admin, Super Admin | Destructive "আর্কাইভ করো" shows impact ("৩১২টি প্রশ্ন ম্যাপ করা"); dismiss Cancel/Esc | Mobile bottom-anchored dialog; desktop centred 480 px | Loading impact count; Error retry; Success toast; Empty: Not applicable (always has a target); Offline: confirm disabled | None |
| OV-03 | Exam body create/edit · Drawer | P1-S3 | ADM-03 "নতুন" / row edit | Content Admin, Super Admin | "সেভ করো"; dismiss ×/Esc | As OV-01 | As OV-01 | None |
| OV-04 | Import row detail and duplicate decision · Drawer | P1-S6 | ADM-04 preview row / ADM-06 row | Content Admin, Super Admin | Choose "একই প্রশ্ন — appearance যোগ করো" (default) / "ভ্যারিয়েশন" / "আলাদা" (reason required) for HELD_DUPLICATE; dismiss × | Mobile full-screen drawer; desktop 640 px right drawer with rendered preview | Loading render; Error per-field messages (E.11); Success decision saved; Empty: Not applicable; Offline: decision disabled | None |
| OV-05 | Rollback preview · Modal | P1-S6 | ADM-06 "রোলব্যাক" | Content Admin, Super Admin | Lists what will be deleted vs archived (J.6, E.8); Destructive "রোলব্যাক নিশ্চিত করো" + type batch name; dismiss Cancel | Mobile full-screen sheet; desktop 640 px dialog | Loading preview; Error; Success → batch status ROLLED_BACK; Empty: "কিছু মুছবে না — সব আর্কাইভ হবে"; Offline: confirm disabled | None |
| OV-06 | Sign out a session · Modal | P1-S2 | AUTH-06 row "সাইন আউট" | Session owner | "সাইন আউট করো"; dismiss Cancel | Mobile bottom sheet-style dialog; desktop 400 px dialog | Loading; Error retry; Success row removed; Empty: Not applicable; Offline: disabled | None |

### B.2 Phase 2 overlays (38)

| ID | Overlay · type | Slice | Parent page(s) · trigger | Roles / conditions | Primary action · dismissal | 360 px · 1280 px | States | Open decisions |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| OV-07 | Full-screen search · Modal | P2-S3 | Top-bar search icon on every student page (K.6) | Everyone | Submit → PUB-13; recent search tap; dismiss Back/× | Mobile full-screen overlay; desktop: inline expanding search field with dropdown (no overlay) | Loading suggestions: Not applicable (no live suggestions; results page loads); Empty: recent searches empty → hint; Error: on results page; Offline: "খুঁজতে নেট লাগবে"; Permission: rate-limit message on results | None |
| OV-08 | Filters · Bottom Sheet | P2-S3 | PUB-13, PUB-11, STU-11, STU-12 filter button | Everyone (my-status filter signed-in only) | "ফলাফল দেখো (১২৪)"; "সব মুছে ফেলো"; dismiss swipe/backdrop/Back | Mobile 90% height sheet; desktop left filter column (not an overlay) | Loading counts; Empty: zero-result count shown before applying; Error count unavailable → still apply; Offline: apply disabled; Permission: my-status filters hidden for guests | None |
| OV-09 | Guest limit reached · Bottom Sheet | P2-S1 | Reveal on PUB-06/PUB-07 or practice beyond guest limit (K.3) | Guests | Primary "Google দিয়ে খোলো"; secondary email sign-up; dismiss allowed (reading continues) | Mobile bottom sheet; desktop 480 px centred dialog | Loading on sign-in; Error sign-in failure; Success → return to same question with reveal done; Empty/Offline: Not applicable (triggered by a server response) | Q3 |
| OV-10 | Login prompt · Bottom Sheet | P2-S1 | Bookmark, exam start, report history, payment, CQ answer tap by guest (K.4, Q5) | Guests | Google primary, email secondary; dismiss allowed | As OV-09 | As OV-09 | Q5 |
| OV-11 | Report a mistake · Bottom Sheet | P2-S5 | "ভুল জানাও" on PUB-07, STU-02, STU-08, PUB-06 | Everyone (guests throttled, C.8) | Category radio list (8 categories) + optional comment (500); "জমা দাও"; dismiss swipe/× | Mobile 80% sheet; desktop 480 px dialog | Loading submit; Error retry; Success "ধন্যবাদ! আমরা দেখছি"; Empty: Not applicable; Offline: submit disabled; Permission: guest throttle message | Guest throttle [LD-PENDING] |
| OV-12 | Plan limit / upgrade · Bottom Sheet | P2-S8 | Bookmark limit, exams per day, mistake sessions per day, Premium model test | Signed-in Free users | "প্রিমিয়াম দেখো" → PUB-14; ghost "কাল আবার"; dismiss allowed | Mobile sheet; desktop dialog | Loading Not applicable (content from the limit response); Error Not applicable; Success navigates; Offline Not applicable | Q4 |
| OV-13 | Verify email · Bottom Sheet | P2-S8 | Payment start with unverified email; teacher application (P3 reuse) | Signed-in unverified users | "আবার ইমেইল পাঠাও" (3/hour); dismiss allowed | Mobile sheet; desktop dialog | Loading send; Error rate limit; Success "ইমেইল পাঠানো হয়েছে"; Offline: send disabled | None |
| OV-14 | Exam start confirmation · Bottom Sheet | P2-S6 | "পরীক্ষা হিসেবে দাও" on PUB-06; STU-04 start | Signed-in students | Shows count, duration, ranked notice where relevant; "শুরু করো"; dismiss allowed | Mobile sheet; desktop dialog | Loading on create; Error "শুরু করা যায়নি"; Success → STU-06; Offline: start disabled; Permission: exams/day limit → OV-12 | Q4, Q6 |
| OV-15 | Question grid · Bottom Sheet | P2-S6 | Exam bottom bar "প্রশ্ন তালিকা" / `G` | Attempt owner (active device) | Tap a number to jump; "জমা দাও" at bottom; dismiss swipe/Back | Mobile 75% sheet; desktop persistent right column (not an overlay) | Loading Not applicable (local state); Empty Not applicable; Error Not applicable; Offline works (local) | None |
| OV-16 | Submit confirmation · Bottom Sheet | P2-S6 | "জমা দাও" | Attempt owner (active device) | "জমা দাও" (primary) / "ফিরে যাও"; shows answered/unanswered/marked counts (G.11) | Mobile sheet; desktop 480 px dialog | Loading submit; Error retry (idempotent); Success → STU-07; Offline → submit-pending state | None |
| OV-17 | Device switch · Bottom Sheet | P2-S6 | Opening an attempt with `deviceStatus: OTHER_DEVICE_ACTIVE` (G.7.1) | Attempt owner | "এই ডিভাইসে পরীক্ষা চালিয়ে যাও" / "বাতিল"; not dismissible by swipe/backdrop | Mobile bottom sheet; desktop centred dialog (PRD says bottom sheet; task prompt said modal — §D.2) | Loading claim; Error retry; Success → attempt loads with new lease; Offline: confirm disabled "নেট লাগবে" | None |
| OV-18 | Leave exam confirmation · Bottom Sheet | P2-S6 | Back gesture/button during an attempt | Attempt owner | "পরীক্ষায় থাকো" (primary) / "বের হও" | Mobile sheet; desktop dialog | Not applicable for Loading/Empty/Error (local); Offline works | None — [PROPOSED — FOUNDER APPROVAL REQUIRED] (not in PRD) |
| OV-19 | PWA install cue · Bottom Sheet | P2-S1 | Second visit with ≥ 5 questions viewed (rule proposed) | Everyone on supporting browsers | "ইনস্টল" (browser prompt) / × (remember 30 days) | Mobile compact sheet above bottom nav; desktop: not shown | States Not applicable (static prompt) | [PROPOSED — FOUNDER APPROVAL REQUIRED] trigger rule |
| OV-20 | Delete account request · Modal | P2-S4 | STU-15 "অ্যাকাউন্ট মুছে ফেলো" (C.1) | Account owner | Destructive confirm with consequences (data removed/anonymised within 30 days; payments kept anonymised) | Mobile dialog; desktop 480 px | Loading; Error retry; Success signed out with message; Offline disabled | Slice assignment assumption (C.1 has no slice) — §D.2 |
| OV-21 | Save new version · Modal | P2-S9 | ADM-09 "নতুন সংস্করণ সেভ করো" | Content Editor, Content Admin, Super Admin | Change type dropdown (plain words) + note (required for v>1); "সেভ করো" | Mobile full-screen; desktop 480 px dialog | Loading; Error validation; Success toast "v৩ সেভ হয়েছে"; Offline disabled | None |
| OV-22 | Answer-key correction confirmation · Modal | P2-S9 | Saving with type "উত্তর সংশোধন" (J.4) | Content Editor, Content Admin, Super Admin | Shows "N টি পুরনো পরীক্ষায় সংশোধনী নোটিশ দেখাবে"; confirm/cancel | As OV-21 | Loading count; Error; Success; Offline disabled | None |
| OV-23 | Restore version · Modal | P2-S9 | Versions tab "নতুন সংস্করণ হিসেবে ফিরিয়ে আনো" | As OV-21 | Confirm creates a new version copying the old one | As OV-21 | As OV-21 | None |
| OV-24 | Chapter/topic mapping picker · Drawer | P2-S9 | Mappings tab "যোগ করো"; bulk "অধ্যায় দাও" | Content Editor, Content Admin, Super Admin | Search + tree chips; "যোগ করো" / "বদলে দাও" | Mobile full-screen; desktop 480 px right | Loading tree; Empty search none; Error; Offline disabled | None |
| OV-25 | Appearance picker · Drawer | P2-S9 | Appearances tab "যোগ করো" | As OV-24 | Exam source picker + question number + sort key; save | As OV-24 | Loading; Error slot taken (`APPEARANCE_SLOT_TAKEN`); Success; Offline disabled | None |
| OV-26 | Family manage · Drawer | P2-S9 | Family tab "যোগ/সরাও"; bulk "ফ্যামিলিতে যোগ" | As OV-24 | Pick/create family, variant type; representative reassignment shown when removing | As OV-24 | Loading; Error (already in a family); Success; Offline disabled | None |
| OV-27 | Merge questions · Modal | P2-S9 | ADM-12 "একই প্রশ্ন"; J.5 merge tool | Content Admin, Super Admin | Explains moves (appearances, mappings), archives B; blocked when B has exam references (offers family link) | Mobile full-screen; desktop 640 px | Loading check; Error blocked reason; Success; Offline disabled | None |
| OV-28 | Exam-source bulk create wizard · Modal | P2-S9 | ADM-11 "নতুন বছরের পেপার তৈরি" (J.2) | Content Admin, Super Admin | Pick year, boards, papers, expected counts → preview → create | Mobile full-screen; desktop 720 px | Loading; Error duplicates listed; Success counts; Offline disabled | None |
| OV-29 | Setting change confirmation · Modal | P2-S9 | ADM-25 enabling a verification switch (J.11) or changing a limit | Super Admin | Shows impact ("৮১২টি প্রকাশিত প্রশ্ন এই নিয়মে আটকাবে — কিছুই আপনাআপনি সরবে না") | Dialog | Loading impact; Error; Success audit entry; Offline disabled | Q1 |
| OV-30 | Notice editor · Drawer | P2-S9 | ADM-22 new/edit | Admin, Super Admin | Title, body, audience, window, pinned; save | Mobile full-screen; desktop 560 px | Loading; Error; Success; Offline disabled | None |
| OV-31 | Role assignment · Modal | P2-S9 | ADM-21 "রোল দাও" | Super Admin | Role checkboxes + subject assignment for editors; confirm (revokes staff sessions on removal, C.1) | Dialog | Loading; Error; Success; Offline disabled | Q13 |
| OV-32 | Suspend / restore user · Modal | P2-S9 | ADM-21 | Admin, Super Admin | Destructive confirm with reason; all sessions revoked (C.1) | Dialog | Loading; Error; Success; Offline disabled | None |
| OV-33 | Grant / revoke entitlement · Modal | P2-S8 | ADM-21 entitlement section (J.9) | Admin, Super Admin | Plan, dates, reason (required) | Dialog | Loading; Error; Success with audit; Offline disabled | Q4 |
| OV-34 | Not a mistake / duplicate resolution · Modal | P2-S5 | ADM-14 actions | Content Editor, Content Admin, Admin, Super Admin | Reason shown to reporter; confirm | Dialog | Loading; Error; Success; Offline disabled | None |
| OV-35 | Hide question (copyright) · Modal | P2-S5 | ADM-14 "লুকাও" | Admin (C.8), Super Admin | Destructive confirm → `HIDDEN_PENDING_REVIEW` | Dialog | Loading; Error; Success; Offline disabled | None |
| OV-36 | Approve payment · Modal | P2-S8 | ADM-16 "অনুমোদন" | Admin, Super Admin | Confirm; override reason required when claimed < expected (I.4) | Dialog | Loading; Error "আগেই অনুমোদিত"; Success → next item; Offline disabled | Q7 |
| OV-37 | Reject payment · Modal | P2-S8 | ADM-16 "বাতিল" | Admin, Super Admin | Reason enum + note to student | Dialog | Loading; Error; Success; Offline disabled | None |
| OV-38 | Edit pending payment · Drawer | P2-S8 | ADM-16 "সম্পাদনা" | Admin, Super Admin | Plan or claimed amount with before/after audit | Mobile full-screen; desktop 480 px | Loading; Error; Success; Offline disabled | None |
| OV-39 | Reopen rejected payment · Modal | P2-S8 | ADM-16 "আবার খোলো" | Admin, Super Admin | Confirm; conflict message with link if another active payment holds the trxId (I.4) | Dialog | Loading; Error conflict; Success; Offline disabled | None |
| OV-40 | Reverse approved payment · Modal | P2-S8 | ADM-16 "ফেরত/বাতিল" | Admin, Super Admin | Destructive confirm with reason; entitlement revoked; student notified | Dialog | Loading; Error; Success; Offline disabled | None |
| OV-41 | Receiving account edit · Drawer | P2-S8 | ADM-19 new/edit | Admin, Super Admin | Number, label (free text), active | Mobile full-screen; desktop 480 px | Loading; Error format; Success; Offline disabled | Q7 |
| OV-42 | Model test question picker · Drawer | P2-S6 | ADM-24 "প্রশ্ন যোগ করো" | As ADM-23 | Search/filter; stimulus blocks added whole; `examOnly` allowed | Mobile full-screen; desktop 720 px | Loading; Empty; Error; Offline disabled | None |
| OV-43 | Publish model test · Modal | P2-S6 | ADM-24 "প্রকাশ করো" | As ADM-23 | Confirm pins versions (G.1); shows window and ranked flag | Dialog | Loading; Error validation; Success; Offline disabled | Q6 |
| OV-44 | Keyboard shortcuts help · Modal | P2-S9 | `?` in admin (and practice/exam if approved) | Staff; students if proposal approved | Read-only list; dismiss Esc | Desktop only | States Not applicable (static) | [PROPOSED] student shortcuts |

### B.3 Phase 3 overlays (10)

| ID | Overlay · type | Slice | Parent page(s) · trigger | Roles / conditions | Primary action · dismissal | 360 px · 1280 px | States | Open decisions |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| OV-45 | Paper settings · Drawer | P3 | TCH-04 "সেটিংস" | Teacher (owner) | Header fields, layout (1/2 columns, font size), set count (1–3); save | Mobile full-screen; desktop 480 px | Loading; Error; Success; Offline disabled | None |
| OV-46 | Swap with a variation · Drawer | P3 | TCH-04 item "ভ্যারিয়েশন দিয়ে বদলাও" (H.2) | Teacher (owner) | Family members with difference labels; pick to swap | As OV-45 | Loading; Empty "কোনো ভ্যারিয়েশন নেই"; Error; Offline disabled | None |
| OV-47 | Generate paper confirmation · Modal | P3 | TCH-04 "তৈরি করো" | Teacher (owner) | Shows quota use ("১টি কোটা লাগবে · বাকি ২") or "আগের তৈরি ফাইল আছে — কোটা লাগবে না"; confirm | Dialog | Loading; Error "এই মাসের পেপার সীমা শেষ"; Success → TCH-05; Offline disabled | Q10 |
| OV-48 | Regenerate expired files · Modal | P3 | TCH-05 expired "আবার তৈরি করো" (H.9) | Teacher (owner) | Confirm free regeneration; shows daily cap left | Dialog | Loading; Error cap reached; Success status QUEUED; Offline disabled | None (cap is an AppSetting default) |
| OV-49 | Share online exam · Modal | P3 | TCH-07 after publish | Teacher (owner) | Copy link, copy join code; dismiss | Mobile sheet-style dialog; desktop 480 px | States Not applicable (static data) except copy success toast | None |
| OV-50 | Join with code · Bottom Sheet | P3 | STU-03 "কোড দিয়ে যোগ দাও" | Signed-in students | 6-character code input → TCH-12 | Mobile sheet; desktop dialog | Loading; Error wrong code; Success navigate; Offline disabled | None |
| OV-51 | Approve / reject teacher · Modal | P3 | TCH-14 decision | Admin, Super Admin | Decision + note | Dialog | Loading; Error; Success; Offline disabled | None |
| OV-52 | Suspend / restore teacher · Modal | P3 | TCH-14 | Admin, Super Admin | Destructive confirm; explains 30-day download window (H.1) | Dialog | Loading; Error; Success; Offline disabled | None |
| OV-53 | Adjust teacher quota · Modal | P3 | TCH-14 quota viewer (J.9) | Admin, Super Admin | Adjustment value + reason (audited) | Dialog | Loading; Error; Success; Offline disabled | Q10 |
| OV-54 | Application document viewer · Drawer | P3 | TCH-14 document link | Admin, Super Admin | View presigned image/PDF; close | Mobile full-screen; desktop 720 px | Loading; Error expired URL → refresh; Offline unavailable | None |

### B.4 Phase 4 overlays (8)

| ID | Overlay · type | Slice | Parent page(s) · trigger | Roles / conditions | Primary action · dismissal | 360 px · 1280 px | States | Open decisions |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| OV-55 | Verification decision · Modal | Phase 4 | P4-01 item | Reviewer [PHASE-4-FUTURE] | Approve / request changes with note | Dialog | [PHASE-4-FUTURE] | Phase 4 spec |
| OV-56 | Rescoring preview · Modal | Phase 4 | P4-09 | Super Admin [PHASE-4-FUTURE] | Preview affected attempts, confirm | Dialog | [PHASE-4-FUTURE] | Phase 4 spec |
| OV-57 | Referral share · Bottom Sheet | Phase 4 | P4-06 | Signed-in students | Copy/share link | Sheet / dialog | [PHASE-4-FUTURE] | Phase 4 spec |
| OV-58 | Invite organization member · Modal | Phase 4 | P4-08 | Org admin [PHASE-4-FUTURE] | Email/phone + role | Dialog | [PHASE-4-FUTURE] | Phase 4 spec |
| OV-59 | Phone OTP code entry · Bottom Sheet | Phase 4 | P4-10 | Guests | 6-digit code, resend timer | Sheet / dialog | [PHASE-4-FUTURE] | SMS provider |
| OV-60 | Gateway processing · Modal | Phase 4 | STU-16 gateway option | Signed-in users | Non-dismissible while redirecting/confirming | Full-screen / dialog | [PHASE-4-FUTURE] | Gateway choice |
| OV-61 | Offline pack download · Bottom Sheet | Phase 4 | P4-12 | Signed-in students | Pick pack, see size, download | Sheet / dialog | [PHASE-4-FUTURE] | Phase 4 spec |
| OV-62 | Notifications panel · Drawer | Phase 4 | Bell icon (desktop) | Signed-in users | List, mark read | Desktop right drawer; mobile uses P4-11 route | [PHASE-4-FUTURE] | Phase 4 spec |

---

## Section C — Phase-by-phase visual preview protocol

Nothing in this section is built now. It runs only after the founder approves this document.

### C.1 Mandatory order

| Step | What | Rule |
| --- | --- | --- |
| 1. Shared design-system foundation | Tokens (CSS variables + Tailwind/shadcn mapping), the font setup from DESIGN_SYSTEM §2.5.1, primitives (§4.2), metadata badges (§4.3), and the domain components Phase 1 needs: MCQ / Passage / Multiple-Completion / CQ blocks in **Admin Preview** mode, admin data table, import wizard stepper, dry-run error table, triage badge, academic tree | Built before Phase 1 feature-slice UI work (inside the P1-S2 / P1-S3 UI slices, not as a separate slice). Production components in `apps/web`, never demo copies |
| 2. Phase 1 visual previews | The gallery renders those exact production components with mock data | **Zero throwaway UI.** Mock data comes from a separate provider module (`apps/web/src/preview/mocks/*`) injected through the same props/DTO types the real pages use; no preview code imports Prisma, auth, payment or network clients |
| 3. Founder sign-off, then wiring | Founder approves screenshots for the phase | Feature-slice implementation and backend wiring of that phase start only after sign-off. A preview existing never counts as a slice being done (Definition of Done still applies, PRD B) |

### C.2 Dev-only preview route

- **Route:** `/_preview` [PROPOSED ROUTE — FOUNDER APPROVAL REQUIRED]. Not counted in Section A (it is a development tool, not a product page).
- **Exclusion from production:** the route lives in a `(preview)` route group whose layout calls `notFound()` unless `process.env.NEXT_PUBLIC_PREVIEW === "1"`; the production build sets it to `0`, and CI greps the production build output for the `/_preview` path and for mock fixture strings (same technique as the N.7 leak test) and fails if found. Mock data never ships to production and never contains real answer keys from the bank (mocks are written for the gallery; Golden Dataset fixtures are used only in the Phase 1 renderer preview, which is admin-only and dev-only).
- **Sections:**
  1. **Kitchen sink:** every token swatch with its contrast ratio, type scale, spacing, radii, motion, every primitive in all seven states (§4.1), every badge, every domain component in every mode.
  2. **Phase-scoped pages:** one entry per Section A route of the phase, using the route's "Preview mock data" field.
  3. **Phase-scoped overlays:** one entry per Section B overlay of the phase, opened over its parent page.

### C.3 Gallery controls

| Control | Values |
| --- | --- |
| Viewport switcher | 360 px, 390 px, 1280 px (430 px optional) |
| State switcher | Success, Loading, Empty, Error, Offline, Permission Denied (states marked Not applicable are greyed out with the reason) |
| Role switcher (where relevant) | Guest, Student (Free), Student (Premium), Content Editor, Content Admin, Admin, Super Admin, Teacher |
| Language | বাংলা / EN UI labels |
| Data saver | On / Off |
| Reduced motion | On / Off |
| Exam sync simulator (Phase 2) | Saved, Saving, Offline, Submit pending, IndexedDB unavailable, Other device active, Superseded |

### C.4 Phase-gated sign-off scope

**Gate 1 — after the shared foundation, before Phase 1 feature-slice implementation**

| Preview item | Section A/B entries | PRD source |
| --- | --- | --- |
| Design-system kitchen sink (tokens, contrast table, primitives, badges) | — | DESIGN_SYSTEM §2–4 |
| Staff sign-in, forgot/reset password, verify email, devices, 403 differences (Content Editor vs Content Admin on import and academic screens; Student on any admin route) | AUTH-01, AUTH-03–AUTH-06, SYS-01–SYS-03, OV-06, ADM-01 | P1-S2, B.1 criterion 9 |
| Academic structure CRUD and exam bodies | ADM-02, ADM-03, OV-01–OV-03 | P1-S3 |
| Import wizard, dry-run validation errors, import report, rollback preview | ADM-04–ADM-06, OV-04, OV-05 | P1-S6 |
| Golden Dataset read-only student-renderer preview: standard MCQ, Passage (Stimulus) MCQ, Multiple-Completion MCQ, CQ, KaTeX, mhchem, raster diagram with transparency, SVG diagram, table, 6-option MCQ; Needs chapter list | ADM-07, ADM-08 | P1-S8, N.3 |
| Maintenance page | SYS-05 | M.14 |

Not in Gate 1: any P2-S9 editor screen (ADM-09+), any student page, any screen for P1-S1, P1-S4, P1-S5, P1-S7 or P1-S9.

**Gate 2 — before Phase 2 feature-slice implementation**

All Phase 2 entries: PUB-01–PUB-15, AUTH-02, STU-01–STU-17, ADM-09–ADM-27 (plus Phase 2 additions to ADM-01 and ADM-07), SYS-04, SYS-06–SYS-09, and overlays OV-07–OV-44. Must include: public pages with no answers in HTML and the reveal flow, the `409 IN_EXAM` notice, guest-limit sheet, login prompt, all exam sync states, device switch sheet and `DEVICE_SUPERSEDED` screen, stimulus block in exam and review, bKash payment box, the Live Exam mood vs Study mood side by side.

**Gate 3 — before Phase 3 feature-slice implementation**

All Phase 3 entries: TCH-01–TCH-14 and overlays OV-45–OV-54. Must include: Paper Builder at 360 px and 1280 px, Set A/B/C preview, quota counter states (available, reserved, exhausted), PDF status indicator for each status (QUEUED, RUNNING, SUCCEEDED, FAILED, CANCELLED shown as failed, EXPIRED), regeneration cap message, teacher online exam setup, share modal and results table.

**Phase 4:** no gallery until each Phase 4 item has its own PRD spec (B.4).

### C.5 Screenshot capture checklist (per gate)

- [ ] Every page entry of the gate captured at 360 px and 1280 px in Success state.
- [ ] Every applicable non-success state captured at 360 px.
- [ ] Every overlay of the gate captured open over its parent at 360 px and 1280 px.
- [ ] Bengali and English UI label variants for the five most-used screens of the gate.
- [ ] Data saver on for one image-heavy screen; reduced motion on for one animated screen.
- [ ] Kitchen sink contrast table page captured.
- [ ] File names `gate<n>/<entry-id>-<viewport>-<state>.png`; shared with the founder as one folder.
- [ ] Founder approval recorded (date, approved entries, change requests) before wiring starts.

---

## Section D — Final UI coverage and design quality audit

### D.1 Page and overlay coverage summary

Counting rule: each unique route once (role variants, states and `[section]` tabs are not extra pages); separately routed full-page screens count separately; overlays, tabs and states are excluded from page totals.

| Phase | Route-level pages | Overlays (modal / sheet / drawer) |
| --- | --- | --- |
| Phase 1 | 17 | 6 |
| Phase 2 | 57 | 38 |
| Phase 3 | 14 | 10 |
| Phase 4 | 13 | 8 |
| **Total** | **101** | **62** |

**Route-level pages by section and phase (Phases 1–3):**

| Section | Phase 1 | Phase 2 | Phase 3 | Total |
| --- | --- | --- | --- | --- |
| A.1 Public / guest and SEO pages | 0 | 15 | 0 | 15 |
| A.2 Authentication and account pages | 5 | 1 | 0 | 6 |
| A.3 Student pages | 0 | 17 | 0 | 17 |
| A.4 Admin and content-team pages | 8 | 19 | 0 | 27 |
| A.5 Teacher portal pages | 0 | 0 | 14 | 14 |
| A.6 System, legal and error pages | 4 | 5 | 0 | 9 |
| Phase 4 (A.7) | — | — | — | 13 |

Overlay types: Modal 32, Bottom Sheet 16, Drawer 14.

**Feature → page/overlay mapping (every user-facing PRD feature maps to at least one entry):**

| PRD feature | Pages / overlays |
| --- | --- |
| Home, subject/paper/chapter/topic pages (P2-S1) | PUB-01, PUB-08–PUB-12 |
| Board Questions with ≤ 4 taps (C.3, B.2 #1) | PUB-02–PUB-06 (Home chip → PUB-03 → PUB-04 → PUB-05 → PUB-06 = 4 taps) |
| Question page, reveal API, 409 lock (K.7, G.9) | PUB-07, PUB-06; inline notice (DESIGN_SYSTEM §4.4.1) |
| Guest limits and login prompts (K.3, K.4) | OV-09, OV-10 |
| Sitemap, metadata, OG, canonical (K.7) | Non-visual; applies to PUB-01–PUB-12, PUB-14, PUB-15, SYS-06–SYS-09 |
| Practice, feedback, explanations, why-wrong, Appeared in, Variations (P2-S2) | STU-01, STU-02, PUB-07 |
| Search and filters (P2-S3) | PUB-13, OV-07, OV-08 |
| Bookmarks, My Mistakes, status, continue, goal, streak (P2-S4) | STU-12, STU-11, PUB-06 dots, PUB-01, STU-09 |
| Reports and copyright concern (P2-S5, C.8) | OV-11, STU-13, ADM-14, OV-34, OV-35, SYS-09 |
| Exam engine: custom, board-paper, model tests, offline, device lease, results, review (P2-S6, G) | STU-03–STU-08, OV-14–OV-18, ADM-23, ADM-24, OV-42, OV-43 |
| Student dashboard and notices (P2-S7, C.10, C.11) | STU-09, STU-10, STU-14, ADM-22, OV-30 |
| Plans and bKash (P2-S8, I) | PUB-14, STU-16, STU-17, OV-12, OV-13, ADM-15–ADM-19, OV-33, OV-36–OV-41 |
| Admin Panel full (P2-S9, J) | ADM-01, ADM-07, ADM-09–ADM-13, ADM-20–ADM-22, ADM-25, ADM-26, OV-21–OV-32, OV-44 |
| Launch hardening: legal pages, monitoring (P2-S10) | SYS-06–SYS-09, ADM-27 |
| Accounts: sign in/up, verify, reset, devices, suspension, deletion (C.1) | AUTH-01–AUTH-06, OV-06, OV-20 |
| Settings and data saver (C.14) | STU-15 |
| Phase 1 auth/roles 403 (P1-S2) | AUTH-01, AUTH-03–AUTH-06, SYS-03, ADM-01 |
| Phase 1 academic structure (P1-S3) | ADM-02, ADM-03, OV-01–OV-03 |
| Phase 1 import wizard, report, rollback (P1-S6) | ADM-04–ADM-06, OV-04, OV-05 |
| Phase 1 Golden Dataset preview, Needs chapter (P1-S8, B.1 #3) | ADM-07, ADM-08 |
| Teacher onboarding, Paper Builder, sets, PDFs, quota, cache, downloads (B.3, H.1–H.10) | TCH-01–TCH-05, TCH-11, OV-45–OV-48, TCH-13, TCH-14, OV-51–OV-54 |
| Teacher online exams and private questions (H.11) | TCH-06–TCH-10, TCH-12, OV-49, OV-50 |
| Phase 4 candidates (B.4, O.2) | P4-01–P4-13, OV-55–OV-62, no-route items in A.7 |

### D.2 Route, schema and decision gaps

**1. Proposed routes (81 in Phases 1–3, plus 13 in Phase 4), all [PROPOSED ROUTE — FOUNDER APPROVAL REQUIRED]:**

PUB-01 `/`, PUB-02 `/board`, PUB-03 `/board/[body]`, PUB-04 `/board/[body]/[year]`, PUB-05 `/board/[body]/[year]/[subject]`, PUB-08 `/hsc`, PUB-09 `/hsc/[subject]`, PUB-10 `/hsc/[subject]/[paper]`, PUB-12 `/hsc/[subject]/[paper]/[chapter]/[topic]`, PUB-13 `/search`, PUB-14 `/pricing`, PUB-15 `/about`, AUTH-01 `/login`, AUTH-02 `/signup`, AUTH-03 `/forgot-password`, AUTH-04 `/reset-password`, AUTH-05 `/verify-email`, AUTH-06 `/me/devices`, STU-01 `/practice`, STU-02 `/practice/session`, STU-03 `/exams`, STU-04 `/exams/new`, STU-05 `/exams/[examId]`, STU-06 `/exams/attempt/[attemptId]`, STU-07 `/exams/attempt/[attemptId]/result`, STU-08 `/exams/attempt/[attemptId]/review`, STU-09 `/me`, STU-10 `/me/progress/[subject]`, STU-11 `/me/mistakes`, STU-12 `/me/bookmarks`, STU-13 `/me/reports`, STU-14 `/me/notices`, STU-15 `/me/settings`, STU-16 `/premium/[planCode]`, STU-17 `/me/payments`, ADM-01 `/admin`, ADM-02 `/admin/academic`, ADM-03 `/admin/exam-bodies`, ADM-04 `/admin/imports/new`, ADM-05 `/admin/imports`, ADM-06 `/admin/imports/[batchId]`, ADM-07 `/admin/questions`, ADM-08 `/admin/questions/[publicCode]`, ADM-09 `/admin/questions/[publicCode]/edit`, ADM-10 `/admin/questions/new`, ADM-11 `/admin/exam-sources`, ADM-12 `/admin/duplicates`, ADM-13 `/admin/bulk-actions`, ADM-14 `/admin/reports`, ADM-15 `/admin/payments`, ADM-16 `/admin/payments/[paymentId]`, ADM-17 `/admin/plans`, ADM-18 `/admin/plans/[planId]`, ADM-19 `/admin/payment-accounts`, ADM-20 `/admin/users`, ADM-21 `/admin/users/[userId]`, ADM-22 `/admin/notices`, ADM-23 `/admin/exams`, ADM-24 `/admin/exams/[examId]`, ADM-25 `/admin/settings`, ADM-26 `/admin/audit`, ADM-27 `/admin/system`, TCH-01 `/teacher/apply`, TCH-02 `/teacher`, TCH-03 `/teacher/papers`, TCH-04 `/teacher/papers/[paperId]`, TCH-05 `/teacher/papers/[paperId]/snapshots/[snapshotId]`, TCH-06 `/teacher/exams`, TCH-07 `/teacher/exams/[examId]`, TCH-08 `/teacher/exams/[examId]/results`, TCH-09 `/teacher/questions`, TCH-10 `/teacher/questions/[questionId]`, TCH-11 `/teacher/plan`, TCH-12 `/join/[code]`, TCH-13 `/admin/teachers`, TCH-14 `/admin/teachers/[userId]`, SYS-04 `/offline`, SYS-06 `/privacy`, SYS-07 `/terms`, SYS-08 `/refund-policy`, SYS-09 `/copyright`.

Phase 4: P4-01 `/admin/review`, P4-02 `/premium/return`, P4-03 `/admission`, P4-04 `/admission/[university]/[unit]`, P4-05 `/admin/admission`, P4-06 `/me/referral`, P4-07 `/org/[orgSlug]`, P4-08 `/org/[orgSlug]/members`, P4-09 `/admin/rescoring`, P4-10 `/login/phone`, P4-11 `/me/notifications`, P4-12 `/me/offline-packs`, P4-13 `/me/analytics`.

**2. Route conflicts and duplicate patterns:**

- No two entries share a path (checked by script).
- `/hsc/[subject]/[paper]/[chapter]` (canonical) vs proposed `/hsc/[subject]/[paper]/[chapter]/[topic]` (PUB-12): no clash, but chapter and topic slugs must be unique among siblings (D.2 slug rule already says so).
- `/admin/questions/new` (ADM-10) vs `/admin/questions/[publicCode]` (ADM-08): `new` must be reserved so it is never generated as a public code (public codes are 7 characters uppercase, e.g. `Q7K2M9P`, so `new` cannot collide in practice; keep the reservation explicit).
- `/exams/new` (STU-04) vs `/exams/[examId]` (STU-05): same reservation note (exam ids are UUIDs).
- `/me/devices` (AUTH-06) is Phase 1 while the rest of `/me` is Phase 2: acceptable (route prefix only).
- SSC expansion (Phase 4) cannot reuse the `/hsc/…` canonical prefix; a parallel `/ssc/…` prefix is needed `[PHASE-4-FUTURE]`.
- `/premium/[planCode]` (STU-16) is reused for teacher plans in Phase 3 (TCH-11) rather than adding a teacher checkout route.

**3. Schema-unbacked or PRD-silent UI proposals ([PROPOSED — FOUNDER APPROVAL REQUIRED]):**

| Proposal | Why it needs approval |
| --- | --- |
| Optional swipe navigation in practice (DESIGN_SYSTEM §3.4) | Not in the PRD; Previous/Next stay mandatory |
| Practice and exam keyboard shortcuts (§3.6) | PRD defines shortcuts only for the admin list (J.3) |
| PWA install cue trigger rule (OV-19) | PRD only says the app is installable (A.7) |
| Leave-exam confirmation sheet (OV-18) | Not in the PRD; protects against accidental Back |
| Difficulty badge shown to students (§4.3) | `QuestionVersion.difficulty` exists; the PRD does not say students see it |
| Exam timer in Latin digits (§2.5) | Bengali digits in Hind Siliguri are not tabular; Latin Inter digits keep the timer steady |
| Copyright and takedown page (SYS-09) | PRD names privacy, terms, refund pages only |
| Practice session state passed in the URL query (STU-02) | No practice-session table exists (D.5 stores per-question state only); a session is rebuilt from its source, so a refresh may reshuffle unseen items. A server-side session table would be a schema change |
| Single Bengali font weight (DESIGN_SYSTEM §2.5.1) | Needed to meet the 120 KB budget; a true Bengali 600 needs a K.2 budget change |

**4. PRD features with no clear route, slice or acceptance criteria (flagged, not invented):**

- **Student sign-up UI** (AUTH-02): auth is Phase 1 (O.2) but student-facing pages are deferred from Phase 1 (B.1). Assigned to P2-S1 here; the PRD names no slice.
- **Account deletion** (OV-20): C.1 rule exists; no slice or screen named. Assigned to P2-S4 (settings).
- **Model test authoring roles** (ADM-23/24): C.0 has no row for exam authoring. Assumed Content Admin, Admin, Super Admin.
- **Admin System page** (ADM-27): M.12 names the page; B lists only "resource monitoring script" (P1-S9) and "monitoring alerts" (P2-S10). Assigned to P2-S10; role assumed Admin + Super Admin.
- **Phase 1 admin landing** (ADM-01): J.1 dashboard is P2-S9; Phase 1 needs a minimal landing after staff sign-in. Kept minimal (links only).
- **`ANALYTICS_ADVANCED` feature key** (I.2) is "Premium on" in the Phase 2 plan table, while "Advanced analytics" is a Phase 4 candidate (B.4). STU-10 therefore shows only the C.10 data (completion, accuracy, weak chapters) for everyone; no Premium-only analytics UI in Phase 2. Founder to confirm.
- **DESIGN_SYSTEM.md timing:** PRD K.1 says it is produced in P2-S1; it is drafted now (before Phase 1 UI) at the founder's request. No slice moves.
- **KaTeX fonts vs the 120 KB font budget:** K.2 does not say whether KaTeX fonts count. Flagged for measurement in P1-S8/P2-S1.

**5. Discrepancies between the task prompt and the repository documents (repository documents followed):**

| Prompt says | Repository says | Followed |
| --- | --- | --- |
| Device switch "confirmation modal" | G.7.1: a **bottom sheet** | Bottom sheet on mobile, centred dialog on desktop (OV-17) |
| Font pairing Hind Siliguri + Noto Sans/Serif Bengali + Inter within 120 KB | Measured files total 189.6–294.8 KB for those pairings | One Bengali family at one weight (116.6 KB) recommended; alternatives listed |
| i18n path `apps/web/src/i18n/bn.ts` | CLAUDE.md: `src/i18n/bn.ts`, `en.ts`, inside `apps/web` | Same location; both spellings noted |
| Data-saver default not stated | C.14 makes it a setting | Default off, toggle in Settings |
| "Advanced analytics if present" | Present in B.4 only | Included as P4-13 |
| DESIGN_SYSTEM before Phase 1 features | K.1: produced in P2-S1 | Drafted now; flagged above |
| All other v1.0.1 behaviours (no answers in HTML, `409 IN_EXAM`, CQ guest default, sync states, IndexedDB warning, offline banner, guest sheet, data saver) | Match the PRD | Followed |

**6. Pages and overlays affected by open decisions:**

| Decision | Affected entries |
| --- | --- |
| Q1 Locked Decisions ([LD-PENDING] items) | All [LD-PENDING] defaults below; ADM-25, OV-29 |
| Q3 Guest limits | PUB-06, PUB-07, PUB-11, PUB-12, STU-01, STU-02, OV-09 |
| Q4 Free/Premium limits and prices | PUB-14, STU-01, STU-03, STU-04, STU-05, STU-09, STU-11, STU-12, STU-16, STU-17, ADM-17, ADM-18, OV-12, OV-14, OV-33, TCH-06, TCH-11 |
| Q5 CQ answer visibility | PUB-06, PUB-07, OV-10, CQ block |
| Q6 Negative marking defaults | STU-04–STU-07, ADM-23, ADM-24, OV-43, TCH-07 |
| Q7 bKash receiving account type | STU-16, ADM-15, ADM-16, ADM-19, OV-36, OV-41 |
| Q8 Shared proxy vs own Nginx | SYS-05 |
| Q10 PDF quota unit | TCH-02, TCH-04, TCH-05, TCH-11, OV-47, OV-53 |
| Q11 Teacher private questions in Phase 3 | TCH-09, TCH-10 |
| Q12 Editors publish in assigned subjects | ADM-09, ADM-10 |
| Q13 Staff 2FA | AUTH-01, ADM-21, OV-31 |
| Q14 AI-assisted label | PUB-01 (footer), PUB-15 |
| Q15 Launch threshold | PUB-06 (honest partial counts) |
| Q2, Q9 | No UI impact |
| Other [LD-PENDING]: streak freeze, guest report throttle, H.2 paper limits, refund rules, CQ answer PDFs | PUB-01, STU-09, OV-11, TCH-03, TCH-04, SYS-08, A.7 |

### D.3 Design specification quality check

| Check | Result |
| --- | --- |
| Contrast numerically verified | Yes. DESIGN_SYSTEM §2.4 lists 71 foreground/background pairs with computed ratios. Every pair used for text is ≥ 4.5:1; every pair used for meaningful UI (borders, rings, icons, progress) is ≥ 3:1. Mint (2.21–2.54:1) and Amber (2.78–3.19:1) are decorative only; darker tokens replace them (`success-text` 6.70–7.68:1, `success-ui` 4.78–5.48:1, `warning-text` 6.18–7.09:1, `warning-ui` 4.38–5.02:1). Crimson as text on `tint` (4.21:1) is banned; `danger-text` (5.64:1 on tint) is used |
| Large-text rule | No token relies on the 3:1 large-text allowance; all text tokens pass 4.5:1 |
| Not colour alone | Every correct/wrong/warning/triage/status/sync state has an icon and a word (DESIGN_SYSTEM §2.3, §4.4) |
| Consistent component states | One state table (§4.1) applies to all interactive components across student, admin and teacher UIs |
| Responsive | 360/390/430/768/1280 breakpoints (§3.1); every route in Section A states 360 px and 1280 px layout |
| Live Exam bottom-nav hiding | Specified (§3.3, STU-06) |
| Optional swipe + explicit Previous/Next | Specified (§3.4); swipe is a proposal |
| Safe keyboard shortcuts | Specified (§3.6): never destructive without confirmation, never the only path |
| Bengali text 17 px / 1.7 | Specified (§2.5) |
| KaTeX/mhchem overflow | Horizontal scroll regions with keyboard access (§2.6) |
| White-framed diagrams | Specified (§2.6) |
| Long stems/stimuli | Specified (§2.6, §4.4.2), never collapsed in live exams |
| **Honest performance check** | Font plan **targets** ≤ 120 KB: 116.6 KB **estimated** from source WOFF2 files measured on 19 Dec 2026, not from our build. JS budgets (≤ 150 KB question/list, ≤ 200 KB exam) are **targets**; the design avoids heavy dependencies (no animation library, no illustration packs, no client KaTeX, native selects on mobile, no blur effects). Nothing is claimed achieved until measured on build output (bundle analyzer, Lighthouse, real 2–3 GB Android on throttled 3G) at P1-S8, P2-S1 and P2-S10 |
| Budget risks | (1) KaTeX fonts on math-heavy pages may exceed 120 KB; (2) a true Bengali 600 weight adds 73 KB; (3) the Version diff viewer and admin tables are admin-only and must stay out of student bundles (route-group code splitting); (4) OG image generation runs in the worker, not in page JS |
| Unresolved design decisions | Listed in D.2 items 3–6; none silently resolved |

### D.4 Scope confirmation

- Zero application code, CSS files or mock pages were written. Only DESIGN_SYSTEM.md and UI_PAGE_INVENTORY.md were produced.
- The 4-phase roadmap and every slice ID (`P1-S1`…`P1-S9`, `P2-S1`…`P2-S10`, Phase 3, Phase 4 candidates) are unchanged. No Phase 2 screen was pulled into Phase 1; P2-S9 editor screens appear only in Phase 2. Backend-only slices got no invented screens.
- Q1–Q15 and all `[LD-PENDING]` items remain open; previews use PRD defaults.

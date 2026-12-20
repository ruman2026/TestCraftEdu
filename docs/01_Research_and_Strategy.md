# HSC Question Bank & Exam Platform — Research & Strategy Report

Version 1.0 · 19 December 2026 · Companion to PRD v1.0

This report holds the research behind PRD v1.0. It has six parts: competitor analysis, product opportunity and differentiation, UX and design direction, admin usability and automation, the fastest practical launch roadmap, and technical architecture recommendations. The PRD is the authoritative specification. Where this report recommends something, the PRD records what was adopted.

**How to read the evidence.** Statements marked **[Verified]** come from a public source linked in the Sources list at the end (app store listings, company pages, news). Statements marked **[Analysis]** are my judgment from that evidence. Statements marked **[Check]** are things I could not verify from public pages (for example in-app prices behind a login) and that the founder should confirm with a hands-on test.

---

## Part 1. Competitor Analysis — Bangladesh HSC Exam Preparation

### 1.1 Market map

The market splits into four groups. Each group competes for the same student hours, but they win for different reasons.

| Group | Players found | What they sell | Where they win |
| --- | --- | --- | --- |
| Video-first course platforms | 10 Minute School, Shikho | Live and recorded classes, notes, exams inside paid courses | Brand, teachers, structured courses |
| Coaching chains gone digital | Udvash-Unmesh (OnnoRokom) | Coaching enrolment with app access to classes and exams | Trust from offline coaching, exam discipline |
| Exam and question-bank apps | Chorcha, Nirbhul, Shomadhan, Smart Sohay, eTestPaper | Past questions, MCQ practice, mock tests, analytics, some AI | Price, convenience, practice volume |
| Informal and print | Guide books, Facebook groups, YouTube solution videos, free PDFs | Free or cheap answers to board questions | Zero cost, habit |

**[Analysis]** Our product sits in the third group. The real competitors for daily practice minutes are Chorcha and the newer question-bank apps, plus the free informal channel. 10 Minute School and Shikho matter because students already have their apps, and both bundle MCQ practice into courses.

### 1.2 Competitor profiles

#### 10 Minute School (10MS)

- **Target audience [Verified]:** K-12, HSC, SSC, admission and skills learners. The company says 52% of students are from rural or semi-urban areas and 34% are girls (TechCrunch, Oct 2023).
- **Core product [Verified]:** Live and recorded classes, about 35,000 recorded lessons and over 82,000 quizzes (2023). The HSC 26 Online Batch for Physics, Chemistry, Math and Biology lists 12 weekly live classes, recorded classes, printed chapter lecture sheets, an MCQ question bank, in-class poll quizzes, doubt-solving, progress reports, an exam leaderboard, a Facebook community and three full model tests. The page shows 25,292 enrolled students. Daily and weekly exams are MCQ and chapter exams are CQ.
- **Funding [Verified]:** $5.5M pre-Series A in 2023, $7.5M total at that time.
- **Pricing [Check]:** The course page did not show a price publicly in the fetched copy; it says to call 16910.
- **Student frustrations [Verified, small sample]:** Trustpilot shows 3.6/5 from only 8 reviews. Complaints mention course value, login loss, a weak video player and quiz options that sometimes don't display.
- **Strengths [Analysis]:** The strongest brand in Bangladeshi edtech, famous teachers, large free YouTube funnel, full courses.
- **Weaknesses [Analysis]:** The question bank is a feature inside a course, not the product. Practice is tied to batch schedules. Heavy video apps are expensive on mobile data.
- **Opportunity for us [Analysis]:** Be the practice and board-question companion that a 10MS student also uses. Do not compete on video.

#### Shikho

- **Target audience [Verified]:** Class 6–10, SSC, HSC and admission students.
- **Core product [Verified]:** Android app with about 7.1M installs and a 4.16 rating from about 38K ratings. Features: Shikho AI (answers in Bangla), live classes, animated videos, recorded classes, live exams, MCQ practice, notes, report cards. Premium features have a 3-day free trial.
- **Strategy shift [Verified]:** In November 2026 Shikho raised BDT 8.75 crore (about $702,000) to build an enterprise business selling to schools, colleges and training providers, after earlier seed rounds ($4M in 2022, more in 2025).
- **Strengths [Analysis]:** Polished animated content, big install base, AI positioning, a move into institutions.
- **Weaknesses [Analysis]:** A broad K-12 content company. The move toward institutions suggests its consumer focus may thin out. Board-question depth is not its headline.
- **Opportunity [Analysis]:** Its pivot leaves room for a focused, fast, consumer HSC practice product. Its institution push also signals that coaching centres and colleges will pay for assessment tools, which supports our Phase 3 teacher product.

#### Udvash-Unmesh (OnnoRokom Projukti)

- **Target audience [Verified]:** Students enrolled in Udvash (academic) and Unmesh (admission) coaching programmes. Its HSC 1st and 2nd year programmes publish detailed exam routines as PDFs.
- **Core product [Verified]:** The iOS app (4.1 from 391 ratings) offers live classes, recorded lessons, exams with performance analysis and a Q&A service.
- **Student frustrations [Verified]:** Reviews mention lag and bugs, loading screens that never finish, results wrongly showing "absent", a video player that can't be closed without quitting, and a back button that stops working after PDF downloads. Reviewers praise daily exams, Q&A and no ads.
- **Strengths [Analysis]:** Exam discipline and routine, a large offline network, strong trust with parents.
- **Weaknesses [Analysis]:** Access is tied to enrolment. App reliability complaints. Not an open question bank.
- **Opportunity [Analysis]:** Reliability is a real differentiator: an exam that never loses answers and never shows "absent" by mistake. Udvash students are also future users of a board-question bank between coaching exams.

#### Chorcha (Chorcha Tech Ltd)

- **Target audience [Verified]:** SSC, HSC, university admission, BCS, bank and primary-teacher job exams.
- **Core product [Verified]:** Free model tests before major exams with leaderboards, unlimited online exams for premium users, quick MCQ practice by chapter and topic, weekly leaderboard with rewards for the top 3, Chorcha AI (photo, type or speak a problem for an NCTB-based solution), and an archive of HSC board questions from the past 5–7 years plus admission question banks.
- **Scale [Verified, self-reported]:** 1.5M+ students, about 400,000 monthly active users, 1.5M Play downloads (sponsored TBS article, July 2025). Android listing claims about 2M questions and about 10M exams. The newer iOS app "Chorcha: Practice & Learn" has 4.4 from 218 ratings; the older iOS app shows 4.6 from 356 ratings.
- **Pricing [Check]:** Premium unlocks unlimited exams. Prices were not visible on the listings.
- **Strengths [Analysis]:** The closest direct competitor. Exam-first, gamified, large question count, strong admission coverage, free AI solver as a hook.
- **Weaknesses [Analysis]:** Breadth across many exam types (BCS, bank jobs) dilutes HSC focus. A board archive of 5–7 years without, as far as public listings show, cross-year appearance history or variation grouping. Large question counts can hide uneven explanation quality. AI solving costs money per use, which pushes toward ads or paywalls.
- **Opportunity [Analysis]:** Beat Chorcha on depth and trust for HSC Science: every board question, every board, explained option by option, with "appeared before in…" history and related variants. Compete on understanding, not on volume.

#### Nirbhul (MKR Labs)

- **Core product [Verified]:** Over 100,000 Bangla MCQs across HSC and admission subjects, past board and admission questions, timed model tests, explanations for wrong answers, weak-topic tracker, **question frequency across past exams**, daily targets with streaks, 10-minute quick practice, a report button. The Nov 30, 2026 update added daily exams with a calendar view and unseen-question prioritisation.
- **Traction [Verified]:** 1K+ downloads, 4.3 from about 80 reviews. Mentions of a 7-day free premium trial **[Check]**.
- **Analysis:** Small but feature-wise the closest to our concept (frequency plus explanations). It proves the idea is visible to others. Our edge must be execution: depth of verified board coverage, variations, speed and design.

#### Shomadhan — HSC Question Bank

- **Core product [Verified]:** Board questions 2017–2025 filterable by year, board and subject, college test papers, step-by-step CQ answers, MCQ explanations, chapter practice, custom mock tests, analytics. Fully Bangla. Science, Arts and Commerce.
- **Pricing [Verified]:** Free with in-app purchase "Vip 6 Month Package" at US$4.99 on iOS.
- **Analysis:** A useful **price anchor**: roughly BDT 600 for six months in the App Store. Tiny traction (2 ratings on iOS). Shows the content can be assembled by a small team.

#### Smart Sohay

- **Core product [Verified]:** AI-personalised practice, flashcards, AI doubt solver (photo, typed, Banglish), a 5 lakh+ past-question bank, model tests and analytics. Built by the teams behind Amar iSchool and Pioneer Alpha (July 2025 launch).
- **Pricing [Verified, iOS]:** Separate packs: Exam Analysis $6.49, AI pack $9.69, Suggestion pack $6.49, Question pack $13.00, Model Test pack $13.49, Live Exam pack $8.19.
- **Rating [Verified]:** 3.8 from 26 ratings on iOS.
- **Analysis:** Fragmented pack pricing is confusing. Students prefer one simple plan. This supports a single Premium plan.

#### eTestPaper (Science Platform)

- **Core product [Verified]:** Free, ad-free HSC app with chapter MCQ practice, model tests, previous-year questions, a routine and Bangla explanations. A reviewer asked for English-version questions.
- **Analysis:** Free apps keep appearing. **English-version (English medium of the national curriculum) students are underserved**, which is a later expansion option, not a launch target.

#### Informal channel: guide books, Facebook groups, YouTube

- **[Analysis]** Printed guide books (test papers and question banks from major publishers) remain the default board-question source. Facebook groups and YouTube channels give free solutions. Our product must be **faster than flipping a test paper book** and **more trustworthy than a random Facebook PDF**. Also note: PRD v2.0 section 5.7 advised not copying explanations from commercial guide books without permission; the founder's later decision removed source restrictions in the system, but legal exposure from copying third-party explanations remains a business risk (see PRD section O).

### 1.3 Feature comparison (public evidence)

| Capability | 10MS | Shikho | Udvash | Chorcha | Nirbhul | Shomadhan | Our target |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Board question archive | In courses | Not headline | Coaching exams | 5–7 years | Yes | 2017–2025 | All boards, all years in scope, one question many places |
| Option-by-option "why wrong" | Unclear | Unclear | Unclear | Unclear | Wrong-answer explanations | MCQ explanations | Every published MCQ |
| Appearance history / frequency | No evidence | No evidence | No evidence | No evidence | Frequency | No evidence | Per-question "Appeared in" plus chapter frequency |
| Variations grouped | No evidence | No evidence | No evidence | "Similar problems" via AI | No evidence | No evidence | Human-confirmed families |
| Offline-tolerant exam | Unknown | Unknown | Complaints of failures | Unknown | Unknown | Unknown | Specified and tested |
| Runtime AI | Planned | Shikho AI | No | Chorcha AI | No | No | None (cost and trust) |
| Teacher paper builder | No | Institution push | No | No | No | No | Phase 3 |
| Price transparency | Call | Trial | Enrolment | Unclear | Trial | $4.99/6 mo | One plan, price on page |

"No evidence" means the public listing did not mention it, not that the feature is absent.

### 1.4 Underserved student needs

1. **"Is this question important?"** Students want to know what repeats. Only Nirbhul advertises frequency. **[Analysis]**
2. **"Why is my answer wrong?"** Most apps show the right answer. Explaining the wrong options is where understanding happens.
3. **"Show me this concept asked other ways."** Board questions repeat ideas with changed numbers and wording. No one groups them with human confirmation.
4. **"Don't waste my data."** Heavy apps with video and big bundles hurt on prepaid data. A fast web app with server-rendered math loads in a fraction of the size.
5. **"Don't lose my exam."** Reliability complaints appear in competitor reviews.
6. **"One simple price."** Pack pricing (Smart Sohay) and "call us" pricing (10MS) add friction.
7. **Teachers and coaching centres** need Bengali-correct, formula-correct printable papers with answer keys and sets. This is laborious today. **[Analysis]**

### 1.5 Hands-on teardown checklist for the founder [Check]

Public pages can't show in-app pricing or real UX. Spend two hours installing Chorcha, Nirbhul, Shikho and 10MS on a budget Android phone and record:

- Price of every plan and what is locked.
- Time to first answered question from install.
- Data used in a 15-minute practice session (Android data usage screen).
- How a board paper is found (taps from home).
- Whether wrong options are explained.
- What happens if you switch to airplane mode mid-exam, then back.
- How errors are reported and whether they get fixed.

---

## Part 2. Product Opportunity & Differentiation

### 2.1 Product identity

**Working positioning:** *"Every HSC board question, explained properly, and where it has come before."*

Bengali line for the landing page (draft for copy review): *"বোর্ড প্রশ্ন, পরিষ্কার ব্যাখ্যা — কোন প্রশ্ন কতবার এসেছে, এক জায়গায়।"*

The product is a **study companion for board exam practice**, not a course platform. It is the place a student opens for 15 minutes a day and before every school or coaching test.

### 2.2 The competitive advantage (moat)

| Advantage | Why it is hard to copy | Phase |
| --- | --- | --- |
| Clean canonical bank with appearance history | Requires disciplined data modelling and months of content mapping. Competitors with millions of loose questions can't retrofit it quickly. | 1–2 |
| Human-confirmed variation families | Requires editorial work, not just similarity search | 2 |
| Option-level explanations, AI-drafted offline and human-checked | Offline batch AI makes this affordable; human checks make it trustworthy | 1–2 |
| Speed on budget phones | Architecture choice (server-rendered math, no heavy bundles) | 2 |
| Teacher paper builder fed by the same bank | Network effect: teachers bring students; students bring teachers | 3 |

### 2.3 Differentiation strategy by requirement

- **More student-friendly:** Bengali-first copy, one primary action per screen, no forced login to read questions, a simple plan.
- **Faster:** Pre-rendered math HTML, cursor-paginated lists, aggressive caching of public pages at Cloudflare, under 150 KB of JavaScript on question pages (target in PRD section K).
- **Engaging without distraction:** Daily goal and streak, honest progress ("you've finished 62% of Physics 1st Paper board MCQs from 2024"), weekly summary. No leaderboards with personal data, no confetti during exams, no ads in exams.
- **Better explanations:** Every MCQ explains the correct answer and, for calculation and concept questions, why each wrong option is wrong and the common mistake.
- **Daily practice and board preparation:** Three entry points: Board Questions, Chapter Practice, and My Mistakes.
- **Modern and visually appealing:** A distinctive but calm visual identity (Part 3).
- **Easy navigation:** Board → Year → Subject → Paper in at most four taps from home.

### 2.4 What not to copy

- **Runtime AI solvers.** They cost per use, can be wrong with confidence, and conflict with the locked no-runtime-AI rule. Our answer to "AI solver" is better: a checked explanation already waiting.
- **Video lessons.** Expensive to make and host; the 60GB disk and R2 costs would explode. Link to free external videos later if needed.
- **Public leaderboards with names.** Minors' privacy risk and they mostly motivate the top 1%.
- **Many exam categories at once (BCS, bank jobs).** Dilutes focus.

### 2.5 Business model

- **Freemium.** Free covers enough to be genuinely useful and to rank in search (board questions with answers, basic explanations, limited exams). Premium covers practice volume and depth (unlimited exams, full analytics, mistake-practice sessions, frequency tables). Correctness is never paywalled.
- **Price hypothesis [Analysis, test it]:** Shomadhan charges about BDT 600 for six months on iOS. Suggested launch prices: BDT 149 per month, BDT 499 for 6 months, BDT 799 until the HSC 2027 exam. Long plans reduce manual bKash approvals per rupee earned. All prices are admin-configurable.
- **Teacher Premium (Phase 3):** Coaching centres pay for paper generation quotas. Per-paper value is high (hours saved), so this can out-earn students per account.
- **SEO as the main acquisition channel:** Board-paper pages ("HSC Physics 1st Paper MCQ Dhaka Board 2025 solution") have strong search intent and are naturally unique content.
- **Referral (Phase 4):** Only after abuse controls exist.
- **Costs [Analysis]:** The VPS is shared and already paid for. R2 has no egress fees and a free tier; at launch storage needs are small. The main variable cost is the offline AI pipeline (a one-time cost per question, cheaper with batch APIs) and staff time for bKash approvals.

---

## Part 3. UX & Design Direction

### 3.1 Design principles

1. **Bengali-first, English-friendly.** Interface default is Bengali; a language toggle switches UI labels. Question content stays in the language it was written in.
2. **Calm focus.** The question is the hero. Chrome around it is minimal.
3. **Fast is a feature.** No skeleton that lasts longer than the content would.
4. **Honest.** Empty chapters look empty. Counts are real. No fake urgency, fake users online or dark patterns in the payment flow.
5. **Thumb-first.** Primary actions sit in the bottom third of a 360 px screen.

### 3.2 Visual identity

- **Avoid:** card grids for everything, purple-gradient SaaS templates, stock 3D illustrations, glassmorphism, emoji overload.
- **Direction:** "Notebook meets modern app". A warm off-white paper background (#FAF8F3), ink-dark text (#1C1B22), one confident primary colour (deep indigo #3730A3) and one accent used only for progress and success (mint #10B981). Wrong answers use a muted red (#DC2626) with an icon, never colour alone.
- **Shape:** Lists and dividers instead of cards where possible. 12 px radius on interactive elements only.
- **Typography:** Bengali UI and content in **Hind Siliguri** (UI) and **Noto Serif Bengali** or **Noto Sans Bengali** (long content). English in **Inter**. Base size 17 px for question text, line height 1.7 for Bengali (conjuncts need room). Self-host font subsets; `font-display: swap`.
- **Math:** KaTeX pre-rendered server-side; only KaTeX CSS and fonts load on question pages.
- **Motion:** 150–200 ms transitions for option selection and page change. Respect `prefers-reduced-motion`. No motion in exam mode beyond the timer.

### 3.3 Key screens

- **Home (logged in):** "Continue where you left off" (one item), Today's goal ring (answered / target), three entry rows: Board Questions, Chapter Practice, My Mistakes. Notices as a single dismissible line.
- **Board Questions:** Board chips (horizontal scroll) → year list → subject → paper. A paper page lists questions in printed order with the student's own status dot (unseen / correct / wrong).
- **Question view (practice):** Stem, options as large tap targets (min 48 px), "Check" button. After checking: correct option highlighted, explanation expands below, then tabs: **Why others are wrong**, **Appeared in**, **Variations**. A "Report a mistake" link sits at the end.
- **Exam:** Top bar with timer and progress (12/25); question; options; bottom bar with Previous, Mark for review, Next. A question grid sheet. A persistent, small sync indicator ("Saved" / "Saving…" / "Offline: saved on this phone"). Submit confirmation shows unanswered count.
- **Result:** Score, time, accuracy by chapter, and "Review mistakes" as the primary action.

### 3.4 Microcopy examples (Bengali drafts for review)

| Situation | Copy |
| --- | --- |
| Correct | "ঠিক হয়েছে! ব্যাখ্যাটা একবার দেখে নাও।" |
| Wrong | "এবার হয়নি। কেন — নিচে দেখো।" |
| Offline in exam | "নেট নেই, চিন্তা নেই — উত্তর ফোনে সেভ হচ্ছে।" |
| Empty chapter | "এই অধ্যায়ে এখনো প্রশ্ন যোগ হয়নি। শীঘ্রই আসছে।" |
| Guest limit | "আরও ব্যাখ্যা দেখতে ফ্রি অ্যাকাউন্ট খোলো — ১০ সেকেন্ড লাগবে।" |
| Payment pending | "পেমেন্ট যাচাই হচ্ছে। সাধারণত কয়েক ঘণ্টার মধ্যে প্রিমিয়াম চালু হয়।" |

Tone: friendly older sibling ("তুমি" form), short sentences, no forced slang. Content team should review all copy with three real HSC students.

### 3.5 Accessibility and budget Android

- Contrast at least 4.5:1 for text. Tap targets at least 48×48 px.
- Test on a real 2–3 GB RAM Android with Chrome, on throttled 3G.
- Lazy-load images below the fold; serve diagrams as WebP with width hints; SVG for line diagrams where possible.
- Data saver mode: hides images until tapped (user setting).

---

## Part 4. Admin Usability & Automation Strategy

### 4.1 Who uses the admin panel

Five content-team members (non-technical), the founder, and later a payment approver. They should never see database IDs or JSON.

### 4.2 Core workflow: spreadsheet → CLI → import wizard

**[Analysis]** The fastest, least error-prone flow for a non-technical team:

1. Content members enter questions in a **shared Google Sheets template** (one row per MCQ; a CQ template with one row per sub-question). Dropdowns for board, year, subject, paper, chapter.
2. The operator runs the **offline content CLI**, which converts sheets to the import JSON, normalizes Bengali text, validates formulas, runs AI triage and writes a triage report back as a coloured sheet (Green / Yellow / Red).
3. Content members fix Red rows in the sheet and confirm Yellow rows.
4. A Content Admin uploads the final JSON in the **Import Wizard**, sees a plain-language preview and confirms.

Editors still have a direct question editor in the admin panel for corrections and small additions.

### 4.3 Admin features that cut manual work

| Feature | How it saves time |
| --- | --- |
| Import Wizard with dry run | Errors in plain language: "Row 14: option গ is empty". Download failed rows as a sheet. |
| Live student preview | Editor shows exactly the student renderer beside the form. Formula errors highlight inline. |
| Keyboard shortcuts | `J`/`K` next/previous, `E` edit, `Ctrl+S` save draft, `Ctrl+Enter` publish, `/` search. |
| Bulk actions | Select many → set chapter/topic, publish, archive, add to family. Each bulk action is logged and can be undone for 24 hours. |
| "Needs chapter" queue | Board questions imported without chapter mapping appear in one queue with a fast chapter picker. |
| Duplicate review | Side-by-side compare with differences highlighted; actions: "Same question" (link as appearance), "Variant" (add to family), "Different". |
| Version history with diff | Every change shows what changed; restore an older version by creating a new version from it. |
| Report queue | Student reports grouped by question; "Fix" opens the editor; saving a fix closes linked reports. |
| Content progress dashboard | Per subject, paper, board, year: questions imported, published, with explanation, mapped to chapter. Shows gaps against targets. |
| Saved filters | "My drafts", "Physics 1st Paper unmapped", etc. |

### 4.4 Automation opportunities

- **Offline, before import (AI allowed):** drafting explanations, independent solving and key comparison, chapter/topic classification suggestions, duplicate and variant suggestions (embedding similarity computed offline), explanation quality lint (length, filler phrases, missing why-wrong notes), Bijoy detection, formula validation.
- **In-app, deterministic (no AI):** exact duplicate hashing, trigram near-duplicate suggestions, KaTeX/mhchem parse checks on save, image presence checks, content progress counts, stale-report reminders.
- **Development:** Claude Code with the CLAUDE.md rules, Playwright end-to-end tests, GitHub Actions for type check, lint, tests, image build and deploy.

### 4.5 Human review checkpoints (high-risk content)

| Checkpoint | Who | When |
| --- | --- | --- |
| Red triage items | Content member who owns the subject | Before import, 100% |
| NO_REFERENCE_KEY items | Subject owner confirms the AI answer or finds a key | Before publish, 100% |
| Calculation and chemistry items | Subject owner | Yellow and Red 100%; Green sample 10% per batch |
| First two batches of every subject | Subject owner | 100% |
| Student reports | Content Editor | Within 48 hours target |

These checks happen in the sheet and the CLI report. That respects the locked decision that there is no verification workflow UI at launch, while still keeping a human between AI output and students.

---

## Part 5. Fastest Practical Launch Roadmap

### 5.1 Smallest commercially valuable launch

**Board Questions + Chapter Practice + Exams + My Mistakes + bKash Premium**, for HSC Science MCQ in 9 papers (Physics 1 & 2, Chemistry 1 & 2, Higher Math 1 & 2, Biology 1 & 2, ICT), covering all 9 general education boards for the three most recent exam years, with explanations.

**Content volume estimate [Analysis]:** 9 boards × 3 years × 9 papers × 25 MCQs ≈ **6,075 MCQs**. At about 60 checked questions per person per day across 5 people, that is about 20 working days of checking after AI triage, which fits in parallel with Phase 1–2 development. CQ board questions (8 per paper, about 1,944 for the same scope) follow as browse-only content with answers for logged-in students.

**Timing [Analysis, Check exam date]:** HSC 2027 candidates enter final revision in the months before their exam. Launching Phase 2 by about March 2027 targets the period of highest board-question demand. Confirm the HSC 2027 schedule when the education boards publish it.

### 5.2 Feature triage

| Category | Features |
| --- | --- |
| **Must exist on Day 1 (Phase 2 launch)** | Guest browsing, Board Questions, chapter practice, explanations, Appeared-in list, search, bookmarks, My Mistakes, report a mistake, timed exams with offline-tolerant saving, results, student dashboard (simple), bKash manual Premium, admin panel with import and payment approval |
| **Safe to postpone** | Teacher portal and PDFs (Phase 3), referral, notifications beyond in-app notices, phone OTP, university admission, rescoring tool, verification UI, organizations |
| **Expensive but low value now** | Video, live classes, runtime AI chat, OMR, native apps, public leaderboards, multi-language UI beyond Bengali/English labels |
| **High retention value** | My Mistakes practice, daily goal and streak, "continue where you left off", chapter completion progress, weekly summary |
| **Strong competitive advantage** | Appearance history, variation families, option-level explanations, exam reliability, speed |

### 5.3 Workflow to launch fast

- **Two parallel tracks from week 1:** Development (Phase 1 → 2) and Content (template → CLI → triage → import).
- **Golden Dataset first:** 50 hand-checked questions covering every hard case (Bengali conjuncts, formulas, chemistry, diagrams, CQ, variants, repeated appearances) drive all tests, previews and PDF checks.
- **Vertical slices:** each slice ships schema, API, UI, tests together (PRD section B lists them).
- **Weekly demo on a real budget phone.**

### 5.4 Indicative timeline [Analysis]

| Phase | Duration (AI-assisted, 1 developer) | Ends with |
| --- | --- | --- |
| Phase 1 Foundation & Data Proof | 3–4 weeks | Golden Dataset imported, versions, mappings, appearances working; CLI producing valid JSON |
| Phase 2 Student MVP | 6–8 weeks | Public launch |
| Phase 3 Teacher Portal & PDF | 5–6 weeks | Teachers generating PDFs under quota |
| Phase 4 Growth | Ongoing | Driven by usage data |

---

## Part 6. Technical Architecture Recommendations

### 6.1 Keep

Next.js App Router, strict TypeScript, Tailwind + shadcn/ui, PostgreSQL, Prisma, pg-boss, Playwright Chromium for PDFs, Docker Compose, Nginx, Cloudflare free DNS/WAF, Cloudflare R2. One modular monolith plus workers. No Redis, no Kubernetes, no microservices.

### 6.2 Decide

- **Authentication: Better Auth with its Prisma adapter.** The Auth.js project is now maintained by the Better Auth team, which recommends Better Auth for new projects (announcement, September 2025). Database sessions suit our need to revoke sessions and see devices. Email + password and Google sign-in at launch; phone OTP later (SMS cost).
- **Math rendering: server-side KaTeX + mhchem at version creation.** Store rendered HTML per immutable QuestionVersion. Clients load no math JavaScript. This also lets the PDF worker reuse the same HTML.
- **Search: PostgreSQL `pg_trgm`** on a normalized search text column. No external search engine.
- **Rate limiting:** in-process token buckets (single app instance) plus Cloudflare rules. Move counters to PostgreSQL only if a second app instance is added.
- **Backups: WAL-G (or pgBackRest) to R2** for point-in-time recovery, plus a nightly logical dump. Restore tests run off the VPS (GitHub Actions) so they don't consume the 4GB allocation.
- **Builds off the VPS:** GitHub Actions builds images and pushes to GitHub Container Registry. The VPS only pulls. Building Next.js on the VPS would spike memory past the allocation and fill disk with build cache.

### 6.3 Fit to the 4GB / 60GB allocation

Enforce the allocation twice: per-container memory and CPU limits in Compose, and an aggregate cap by placing every project container in a dedicated systemd slice (`MemoryMax=4G`). Playwright runs in its own container with concurrency 1 and starts only from Phase 3. pg-boss queue options (`retentionSeconds`, `deleteAfterSeconds`, `expireInSeconds`, `warningQueueSize`) bound job tables; the application also refuses new PDF jobs when a user or the system queue is above a cap, because pg-boss only warns. Full numbers are in PRD section M and DEPLOYMENT.md.

### 6.4 Design for gradual scaling

| Trigger (measured) | Step |
| --- | --- |
| App p95 latency over target with CPU-bound web | Raise web container CPU/memory within the allocation; then request a larger allocation |
| PostgreSQL cache hit ratio under 99% or memory pressure | Raise `shared_buffers` with the allocation |
| PDF queue wait over 2 minutes at peak for 2 weeks | Second PDF worker container (concurrency stays 1 each) |
| Manual bKash approvals over 40 per day for 2 weeks | Integrate official payment gateway |
| Need for a second app instance | Move rate-limit counters to PostgreSQL; sticky nothing else is needed because sessions are in the database |
| VPS contention with other sites | Move the project to its own VPS; Compose file moves unchanged |

---

## Sources

- 10 Minute School HSC 26 Online Batch page: https://10minuteschool.com/en/product/hsc-2026-online-batch
- TechCrunch on 10 Minute School funding (Oct 2023): https://techcrunch.com/?p=2612292
- Trustpilot, 10 Minute School: https://www.trustpilot.com/review/10minuteschool.com
- Shikho Android app data (AppGoblin): https://appgoblin.info/apps/tech.shikho.android
- Shikho raises $702,000 for institutions (MarketScale, Nov 2026): https://www.marketscale.com/industries/education-technology/bangladeshs-shikho-raises-702000-from-school-linked-backers-to-sell-to-institutions
- Udvash Unmesh App, App Store: https://apps.apple.com/app/id6740240493
- Udvash-Unmesh HSC routines (example): https://udvash-unmesh.com/media/Files/Routine/2026/HSC1stYear/Progressive/EV1stYearProgressivePart-02.pdf
- Chorcha, App Store: https://apps.apple.com/app/chorcha/id6450657679
- Chorcha: Practice & Learn, App Store: https://apps.apple.com/us/app/chorcha-practice-learn/id6757952628
- Chorcha Android data (AppGoblin): https://appgoblin.info/apps/com.chorcha.main
- Chorcha AI sponsored article (TBS, July 2025): https://www.tbsnews.net/node/1199821
- Nirbhul, Google Play: https://play.google.com/store/apps/details?id=com.nirbhul.app
- Shomadhan, App Store: https://apps.apple.com/us/app/id6771852515
- Smart Sohay, App Store: https://apps.apple.com/us/app/id6759290319
- Smart Sohay launch (TBS Graduates, July 2025): https://tbsgraduates.net/?p=16740
- eTestPaper, App Store: https://apps.apple.com/us/app/id6749287735
- bKash Send Money limits: https://www.bkash.com/en/help/limits
- bKash Personal Retail Account: https://www.bkash.com/en/page/personal-retail-account
- Auth.js joins Better Auth (Sept 2025): https://better-auth.com/blog/authjs-joins-better-auth
- pg-boss queue options: https://pgboss.io/api/queues

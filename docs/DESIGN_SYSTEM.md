# DESIGN_SYSTEM.md — HSC Question Bank & Exam Practice Platform

Version 1.0 (draft for founder review) · 19 December 2026 · Derived from PRD v1.0.1 (sections A.5, C, G, H, I, J, K, L) and Research & Strategy Report Part 3. The PRD is authoritative. If this file disagrees with the PRD, DATABASE_SCHEMA.md or CLAUDE.md, those win and this file is corrected.

**Status:** design-stage specification. No component, CSS or page exists yet. Every performance number below is a **target** or a **design-stage estimate**. Nothing here counts as achieved until it is measured on real build output and on a real budget Android device (PRD K.2, N.8).

**Timing note:** PRD K.1 says DESIGN_SYSTEM.md is produced in P2-S1. This draft is written earlier, at the founder's request, so Phase 1 admin screens (P1-S2, P1-S3, P1-S6, P1-S8) can use the same tokens and primitives. No slice moves. Student-facing components are specified now and built in Phase 2 (see UI_PAGE_INVENTORY.md §C).

**Tags used:** `[LD-PENDING]` = depends on the unreceived Locked Decisions document or an open decision (PRD Q1–Q15). Where a tag appears, the PRD default is used for previews. `[PROPOSED — FOUNDER APPROVAL REQUIRED]` = a design idea that the PRD does not specify.

---

## 1. Design philosophy

### 1.1 Identity: "Clean exam notebook meets modern Gen-Z app"

The product is a study companion for 16–19-year-old HSC Science students on budget Android phones. The question is the hero. The interface around it is calm, warm and quick. Two moods:

| Mood | Where | Feel | Rules |
| --- | --- | --- | --- |
| **Study** | Home, Board Questions, Practice, Review, Mistakes, Dashboard | Warm, encouraging, tactile | Tap feedback, 150–200 ms transitions, goal ring and streak, friendly microcopy, bottom nav visible |
| **Live Exam** | Exam attempt route only (`app/(exam)/**`) | Focused, quiet, distraction-free | No celebration, no feedback, no explanations, no bottom nav. Timer, progress, sync pill and exam bottom bar only. No motion except the timer |

### 1.2 UX principles (each traced to the PRD)

| # | Principle | Rule | Source |
| --- | --- | --- | --- |
| 1 | Bengali-first, English-friendly | UI defaults to Bengali; `বাংলা / EN` toggle changes UI labels only; question content stays in its own language (`QuestionVersion.language`) | C.14, Research 3.1 |
| 2 | Value in 4 taps or fewer | Home → Board → Year → Subject → Paper ≤ 4 taps. Recent boards/years are remembered on the device so a repeat visit is 1 tap | B.2 criterion 1, K.5 |
| 3 | One primary action per screen | The primary action sits in the bottom third (thumb zone) at 360 px. Secondary filters go in bottom sheets | K.1 |
| 4 | Never block reading | Login prompts are dismissible bottom sheets, shown only at: guest limit reached, bookmark, exam start, report history, payment | K.4 |
| 5 | Honest | Empty areas look empty; counts are real ("২৫টির মধ্যে ২৩টি প্রশ্ন আছে"); no fake users, fake urgency or fake testimonials | A.5.7, C.3 |
| 6 | Fast is a feature | Skeleton only after 300 ms; pre-rendered KaTeX; no KaTeX JS on student pages | K.2, K.8 |
| 7 | The server protects answers | No answer data in public HTML; answers load on tap through the reveal/check APIs | K.7, L.2, G.9 |
| 8 | Not by colour alone | Every correct/wrong/warning/triage state has an icon **and** a text label | K.9 |
| 9 | Accessible to everyone | WCAG 2.1 AA contrast (numerically verified, §2.4), real radio inputs, visible focus, MathML, reduced motion | K.9 |

### 1.3 The YES list

- Warm paper canvas, crisp ink, one confident indigo, emerald only for success and progress.
- Generous whitespace; hairline dividers between list rows instead of cards.
- 12 px radius only on interactive controls and on distinct question/stimulus blocks.
- Pill-shaped filter chips and metadata badges backed by real data (§4.3).
- Tactile tap feedback: `active:scale-[0.98]`, 150 ms.
- Habit widgets grounded in data: goal ring (`DailyActivity`), streak (`DailyActivity.goalMet`), "যেখান থেকে থেমেছিলে" resume card (`UserQuestionState.lastAnsweredAt`), chapter bars.
- Explicit Previous/Next in Practice and Exam, always visible.
- Expressive touches (a small check animation, a one-line "আজকের লক্ষ্য পূরণ!") only at milestones: daily goal met, streak day added. Never in Live Exam.

### 1.4 The NO list (forbidden; reviewers reject PRs that add these)

| Forbidden | Why |
| --- | --- |
| Purple/pink/cyan neon gradients, glowing orbs, mesh backgrounds, neon/cyber dark themes | Generic AI-template look; hurts reading |
| Glassmorphism (`backdrop-blur` frosted cards), heavy drop shadows | GPU cost on budget phones; low contrast |
| SaaS landing clichés: oversized hero pushing content below the fold, 3-column feature-icon grids, fake testimonials, fake live-user counters, stock 3D illustrations | Dishonest or slow; the first screen must show real content |
| Card-inside-card nesting | Visual noise; use dividers and spacing |
| Emoji in headings, buttons or alerts | Use stroke icons. Emoji allowed only in the milestone moments listed in §1.3, if at all |
| Confetti or bouncy animation; any animation during a live exam | Distraction; `prefers-reduced-motion` |
| Colour-only status | Fails K.9 |
| Full-page login walls in front of a question | Breaks K.4 |
| Modals stacked on modals | One overlay at a time |

---

## 2. Design tokens

All tokens are CSS custom properties on `:root`, mapped to Tailwind theme keys and to shadcn/ui slots. Components use **semantic tokens only**, never raw hex values. Phase 4 dark mode (PRD O.2) adds a `[data-theme="dark"]` block that redefines the same names; no component changes.

### 2.1 Colour tokens

Mint `#10B981` and Amber `#D97706` from the brand palette fail WCAG on paper surfaces (§2.4 rows 55–66), so they are kept **only** as decorative accents. Darker tokens carry meaning.

| Token | Hex | Role | Allowed uses |
| --- | --- | --- | --- |
| `--color-paper` | #FAF8F3 | App canvas | Page background (student and teacher) |
| `--color-surface` | #FFFFFF | Elevated surface | Question blocks, sheets, inputs, diagram frames, admin tables |
| `--color-tint` | #F3EFE6 | Warm tinted surface | Stimulus (উদ্দীপক) background, section bands, selected list row, skeletons |
| `--color-ink` | #1C1B22 | Primary text | Body text, stems, headings |
| `--color-ink-muted` | #4A4855 | Secondary text | Metadata, helper text, breadcrumbs |
| `--color-ink-subtle` | #6B6875 | Tertiary text | Captions, timestamps, placeholders (passes 4.5:1 on all three surfaces) |
| `--color-brand` | #3730A3 | Deep Indigo | Primary buttons, links, selected option border, focus ring, active nav item |
| `--color-on-brand` | #FFFFFF | Text on brand | Primary button label |
| `--color-brand-tint` | #EEF0FB | Indigo wash | Selected option background, active chip background |
| `--color-success-text` | #065F46 | Success text | "সঠিক উত্তর" labels, success messages |
| `--color-success-ui` | #047857 | Success graphics | Correct-option border and icon, goal ring fill, chapter progress bar fill, filled success button |
| `--color-success-tint` | #E7F6EF | Success wash | Correct-option background, success banner |
| `--color-mint-deco` | #10B981 | Decorative only | Illustrative accents with no meaning (e.g. a small dot in the logo); never text, icon, border or progress |
| `--color-warning-text` | #92400E | Warning text | Exam timer under 5 minutes, "সাবমিট বাকি" text, YELLOW triage label |
| `--color-warning-ui` | #B45309 | Warning graphics | Warning icons, sync pill offline border |
| `--color-warning-tint` | #FBF1E3 | Warning wash | Offline banner, submit-pending banner |
| `--color-amber-deco` | #D97706 | Decorative only | No meaningful use |
| `--color-danger-text` | #B91C1C | Error text | Wrong-answer label, field errors, destructive button background |
| `--color-danger-ui` | #DC2626 | Error graphics | Wrong-option border and icon on paper/surface/tint (UI ≥ 3:1) |
| `--color-danger-tint` | #FCEDED | Error wash | Wrong-option background, error banner |
| `--color-border-control` | #857F73 | Control boundary | Input, select, radio and checkbox borders; unselected option outline (≥ 3:1) |
| `--color-border-hairline` | #E4DED2 | Divider | List dividers, table row lines (decorative; never a control's only boundary) |
| `--color-track` | #D9D2C3 | Progress track | Unfilled part of goal ring and bars (fill colours pass 3:1 against it) |
| `--color-focus` | #3730A3 | Focus ring | 2 px ring + 2 px `paper` offset |
| `--color-diagram-frame` | #FFFFFF | Diagram background | All diagrams sit on white, in every theme (Phase 4 safe) |

**Triage badges (admin):** GREEN = `success-tint` bg + `success-text` label + check-circle icon + text "GREEN · ঠিক আছে"; YELLOW = `warning-tint` + `warning-text` + alert-triangle + "YELLOW · দেখে নাও"; RED = `danger-tint` + `danger-text` + x-octagon + "RED · ঠিক করতে হবে". Rows 44, 47, 50 in §2.4.

### 2.2 Tailwind and shadcn/ui mapping

| shadcn/ui slot | Token | Tailwind key |
| --- | --- | --- |
| `--background` | `paper` | `bg-paper` |
| `--foreground` | `ink` | `text-ink` |
| `--card` / `--popover` | `surface` | `bg-surface` |
| `--card-foreground` / `--popover-foreground` | `ink` | `text-ink` |
| `--primary` | `brand` | `bg-brand` |
| `--primary-foreground` | `on-brand` | `text-on-brand` |
| `--secondary` | `tint` | `bg-tint` |
| `--secondary-foreground` | `ink` | — |
| `--muted` | `tint` | `bg-tint` |
| `--muted-foreground` | `ink-muted` | `text-ink-muted` |
| `--accent` | `brand-tint` | `bg-brand-tint` |
| `--accent-foreground` | `brand` | `text-brand` |
| `--destructive` | `danger-text` | `bg-danger` |
| `--destructive-foreground` | `on-brand` | — |
| `--border` | `border-hairline` | `border-hairline` |
| `--input` | `border-control` | `border-control` |
| `--ring` | `focus` | `ring-focus` |
| `--radius` | 12px | `rounded-control` |

Extra Tailwind keys (not shadcn): `success-text`, `success-ui`, `success-tint`, `warning-text`, `warning-ui`, `warning-tint`, `danger-ui`, `danger-tint`, `track`, `ink-subtle`.

### 2.3 Rules for colour use

1. Text uses only `ink`, `ink-muted`, `ink-subtle`, `brand`, `success-text`, `warning-text`, `danger-text` (or `on-brand` on brand/success-ui/danger-text fills).
2. Icons, borders, rings and bars that carry meaning use `*-ui` tokens or `brand`.
3. Every status pairs colour with an icon and a word (e.g. ✓ icon + "সঠিক উত্তর").
4. Mint and amber decorative tokens never carry meaning.

### 2.4 WCAG 2.1 AA contrast verification table

Computed with the WCAG 2.1 relative-luminance formula (sRGB, `(L1 + 0.05) / (L2 + 0.05)`), rounded to two decimals. Required: normal text ≥ 4.5:1; large text (≥ 18 pt or ≥ 14 pt bold) ≥ 3:1; UI controls, focus rings and meaningful graphics ≥ 3:1. Rows marked Fail are the reason a token is decorative-only or restricted. The table is regenerated by a CI script (P2-S1) from the token file so it cannot drift.

| # | Foreground token | Background token | Use | Ratio | Required | Result |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | `ink` #1C1B22 | `paper` #FAF8F3 | Normal text | 16.10:1 | ≥ 4.5:1 | Pass |
| 2 | `ink-muted` #4A4855 | `paper` #FAF8F3 | Normal text | 8.42:1 | ≥ 4.5:1 | Pass |
| 3 | `ink-subtle` #6B6875 | `paper` #FAF8F3 | Normal text | 5.12:1 | ≥ 4.5:1 | Pass |
| 4 | `brand` #3730A3 | `paper` #FAF8F3 | Normal text | 9.36:1 | ≥ 4.5:1 | Pass |
| 5 | `success-text` #065F46 | `paper` #FAF8F3 | Normal text | 7.24:1 | ≥ 4.5:1 | Pass |
| 6 | `warning-text` #92400E | `paper` #FAF8F3 | Normal text | 6.68:1 | ≥ 4.5:1 | Pass |
| 7 | `danger-text` #B91C1C | `paper` #FAF8F3 | Normal text | 6.10:1 | ≥ 4.5:1 | Pass |
| 8 | `ink` #1C1B22 | `surface` #FFFFFF | Normal text | 17.08:1 | ≥ 4.5:1 | Pass |
| 9 | `ink-muted` #4A4855 | `surface` #FFFFFF | Normal text | 8.94:1 | ≥ 4.5:1 | Pass |
| 10 | `ink-subtle` #6B6875 | `surface` #FFFFFF | Normal text | 5.44:1 | ≥ 4.5:1 | Pass |
| 11 | `brand` #3730A3 | `surface` #FFFFFF | Normal text | 9.93:1 | ≥ 4.5:1 | Pass |
| 12 | `success-text` #065F46 | `surface` #FFFFFF | Normal text | 7.68:1 | ≥ 4.5:1 | Pass |
| 13 | `warning-text` #92400E | `surface` #FFFFFF | Normal text | 7.09:1 | ≥ 4.5:1 | Pass |
| 14 | `danger-text` #B91C1C | `surface` #FFFFFF | Normal text | 6.47:1 | ≥ 4.5:1 | Pass |
| 15 | `ink` #1C1B22 | `tint` #F3EFE6 | Normal text | 14.89:1 | ≥ 4.5:1 | Pass |
| 16 | `ink-muted` #4A4855 | `tint` #F3EFE6 | Normal text | 7.79:1 | ≥ 4.5:1 | Pass |
| 17 | `ink-subtle` #6B6875 | `tint` #F3EFE6 | Normal text | 4.74:1 | ≥ 4.5:1 | Pass |
| 18 | `brand` #3730A3 | `tint` #F3EFE6 | Normal text | 8.66:1 | ≥ 4.5:1 | Pass |
| 19 | `success-text` #065F46 | `tint` #F3EFE6 | Normal text | 6.70:1 | ≥ 4.5:1 | Pass |
| 20 | `warning-text` #92400E | `tint` #F3EFE6 | Normal text | 6.18:1 | ≥ 4.5:1 | Pass |
| 21 | `danger-text` #B91C1C | `tint` #F3EFE6 | Normal text | 5.64:1 | ≥ 4.5:1 | Pass |
| 22 | `success-ui` #047857 | `paper` #FAF8F3 | UI / graphic | 5.17:1 | ≥ 3.0:1 | Pass |
| 23 | `warning-ui` #B45309 | `paper` #FAF8F3 | UI / graphic | 4.73:1 | ≥ 3.0:1 | Pass |
| 24 | `danger-ui` #DC2626 | `paper` #FAF8F3 | UI / graphic | 4.55:1 | ≥ 3.0:1 | Pass |
| 25 | `border-control` #857F73 | `paper` #FAF8F3 | UI / graphic | 3.75:1 | ≥ 3.0:1 | Pass |
| 26 | `brand` #3730A3 | `paper` #FAF8F3 | UI / graphic | 9.36:1 | ≥ 3.0:1 | Pass |
| 27 | `success-ui` #047857 | `surface` #FFFFFF | UI / graphic | 5.48:1 | ≥ 3.0:1 | Pass |
| 28 | `warning-ui` #B45309 | `surface` #FFFFFF | UI / graphic | 5.02:1 | ≥ 3.0:1 | Pass |
| 29 | `danger-ui` #DC2626 | `surface` #FFFFFF | UI / graphic | 4.83:1 | ≥ 3.0:1 | Pass |
| 30 | `border-control` #857F73 | `surface` #FFFFFF | UI / graphic | 3.98:1 | ≥ 3.0:1 | Pass |
| 31 | `brand` #3730A3 | `surface` #FFFFFF | UI / graphic | 9.93:1 | ≥ 3.0:1 | Pass |
| 32 | `success-ui` #047857 | `tint` #F3EFE6 | UI / graphic | 4.78:1 | ≥ 3.0:1 | Pass |
| 33 | `warning-ui` #B45309 | `tint` #F3EFE6 | UI / graphic | 4.38:1 | ≥ 3.0:1 | Pass |
| 34 | `danger-ui` #DC2626 | `tint` #F3EFE6 | UI / graphic | 4.21:1 | ≥ 3.0:1 | Pass |
| 35 | `border-control` #857F73 | `tint` #F3EFE6 | UI / graphic | 3.47:1 | ≥ 3.0:1 | Pass |
| 36 | `brand` #3730A3 | `tint` #F3EFE6 | UI / graphic | 8.66:1 | ≥ 3.0:1 | Pass |
| 37 | `on-brand` #FFFFFF | `brand` #3730A3 | Normal text | 9.93:1 | ≥ 4.5:1 | Pass |
| 38 | `on-brand` #FFFFFF | `success-ui` #047857 | Normal text | 5.48:1 | ≥ 4.5:1 | Pass |
| 39 | `on-brand` #FFFFFF | `danger-text` #B91C1C | Normal text | 6.47:1 | ≥ 4.5:1 | Pass |
| 40 | `ink` #1C1B22 | `brand-tint` #EEF0FB | Normal text | 15.04:1 | ≥ 4.5:1 | Pass |
| 41 | `ink-muted` #4A4855 | `brand-tint` #EEF0FB | Normal text | 7.87:1 | ≥ 4.5:1 | Pass |
| 42 | `brand` #3730A3 | `brand-tint` #EEF0FB | Normal text | 8.75:1 | ≥ 4.5:1 | Pass |
| 43 | `ink` #1C1B22 | `success-tint` #E7F6EF | Normal text | 15.32:1 | ≥ 4.5:1 | Pass |
| 44 | `success-text` #065F46 | `success-tint` #E7F6EF | Normal text | 6.89:1 | ≥ 4.5:1 | Pass |
| 45 | `success-ui` #047857 | `success-tint` #E7F6EF | UI / graphic | 4.92:1 | ≥ 3.0:1 | Pass |
| 46 | `ink` #1C1B22 | `warning-tint` #FBF1E3 | Normal text | 15.29:1 | ≥ 4.5:1 | Pass |
| 47 | `warning-text` #92400E | `warning-tint` #FBF1E3 | Normal text | 6.34:1 | ≥ 4.5:1 | Pass |
| 48 | `warning-ui` #B45309 | `warning-tint` #FBF1E3 | UI / graphic | 4.49:1 | ≥ 3.0:1 | Pass |
| 49 | `ink` #1C1B22 | `danger-tint` #FCEDED | Normal text | 15.03:1 | ≥ 4.5:1 | Pass |
| 50 | `danger-text` #B91C1C | `danger-tint` #FCEDED | Normal text | 5.69:1 | ≥ 4.5:1 | Pass |
| 51 | `danger-ui` #DC2626 | `danger-tint` #FCEDED | UI / graphic | 4.25:1 | ≥ 3.0:1 | Pass |
| 52 | `brand` #3730A3 | `brand-tint` #EEF0FB | UI / graphic | 8.75:1 | ≥ 3.0:1 | Pass |
| 53 | `success-ui` #047857 | `track` #D9D2C3 | UI / graphic | 3.64:1 | ≥ 3.0:1 | Pass |
| 54 | `brand` #3730A3 | `track` #D9D2C3 | UI / graphic | 6.60:1 | ≥ 3.0:1 | Pass |
| 55 | `mint-deco` #10B981 | `paper` #FAF8F3 | Normal text | 2.39:1 | ≥ 4.5:1 | Fail |
| 56 | `mint-deco` #10B981 | `paper` #FAF8F3 | UI / graphic | 2.39:1 | ≥ 3.0:1 | Fail |
| 57 | `mint-deco` #10B981 | `surface` #FFFFFF | Normal text | 2.54:1 | ≥ 4.5:1 | Fail |
| 58 | `mint-deco` #10B981 | `surface` #FFFFFF | UI / graphic | 2.54:1 | ≥ 3.0:1 | Fail |
| 59 | `mint-deco` #10B981 | `tint` #F3EFE6 | Normal text | 2.21:1 | ≥ 4.5:1 | Fail |
| 60 | `mint-deco` #10B981 | `tint` #F3EFE6 | UI / graphic | 2.21:1 | ≥ 3.0:1 | Fail |
| 61 | `amber-deco` #D97706 | `paper` #FAF8F3 | Normal text | 3.00:1 | ≥ 4.5:1 | Fail |
| 62 | `amber-deco` #D97706 | `paper` #FAF8F3 | UI / graphic | 3.00:1 (3.0016) | ≥ 3.0:1 | Pass, marginal: not used for meaningful UI (use `warning-ui`) |
| 63 | `amber-deco` #D97706 | `surface` #FFFFFF | Normal text | 3.19:1 | ≥ 4.5:1 | Fail |
| 64 | `amber-deco` #D97706 | `surface` #FFFFFF | UI / graphic | 3.19:1 | ≥ 3.0:1 | Pass, but not used for meaningful UI (one token per role: `warning-ui`) |
| 65 | `amber-deco` #D97706 | `tint` #F3EFE6 | Normal text | 2.78:1 | ≥ 4.5:1 | Fail |
| 66 | `amber-deco` #D97706 | `tint` #F3EFE6 | UI / graphic | 2.78:1 | ≥ 3.0:1 | Fail |
| 67 | `danger-ui` #DC2626 | `paper` #FAF8F3 | Normal text | 4.55:1 | ≥ 4.5:1 | Pass, marginal: text always uses `danger-text` |
| 68 | `danger-ui` #DC2626 | `surface` #FFFFFF | Normal text | 4.83:1 | ≥ 4.5:1 | Pass, but text always uses `danger-text` |
| 69 | `danger-ui` #DC2626 | `tint` #F3EFE6 | Normal text | 4.21:1 | ≥ 4.5:1 | Fail |
| 70 | `on-brand` #FFFFFF | `mint-deco` #10B981 | Normal text | 2.54:1 | ≥ 4.5:1 | Fail |
| 71 | `border-hairline` #E4DED2 | `paper` #FAF8F3 | UI / graphic | 1.26:1 | ≥ 3.0:1 | Fail → decorative dividers only; never the only boundary of a control (controls use `border-control`) |

**Result:** every pair used for text passes ≥ 4.5:1, and every pair used for meaningful UI passes ≥ 3:1. The 13 Fail rows (mint and amber on all surfaces, white on mint, `danger-ui` as text on `tint`, hairline as a control border) are banned uses, and each one names the token that replaces it. Focus ring: `brand` on `paper`/`surface`/`tint` is ≥ 8.66:1 (rows 26, 31, 36). On a `brand` button the ring is drawn outside a 2 px `paper` gap, so it sits against `paper` (9.36:1).

### 2.5 Typography

| Role | Family | Size / line height | Weight | Notes |
| --- | --- | --- | --- | --- |
| Question stem, options, explanation (Bengali) | Hind Siliguri | 17 px / 1.7 | 400 | Conjuncts (যুক্তবর্ণ) and KaTeX fractions never clip at 1.7 |
| Question text (English-language questions) | Inter | 17 px / 1.6 | 400 | `lang="en"` on the block |
| Stimulus (উদ্দীপক) | Hind Siliguri | 17 px / 1.7 | 400 | On `tint` |
| Display / page title (Bengali) | Hind Siliguri | 24 px / 1.35 (mobile), 30 px (desktop) | 400 (see font plan) | Hierarchy from size, spacing and ink, not weight |
| Section heading | Hind Siliguri | 20 px / 1.4 | 400 | |
| UI label, button | Hind Siliguri | 16 px / 1.4 | 400 | |
| Metadata, badge, caption | Hind Siliguri | 14 px / 1.5 | 400 | Never below 14 px for Bengali |
| English UI, codes, public codes (`Q7K2M9P`), trxId | Inter | 14–16 px | 400 / 600 | `font-feature-settings: "tnum"` |
| Timer, marks, counts, prices (Latin digits) | Inter | 16–20 px | 600 | `tabular-nums` so the timer never jitters |
| Bengali digits (০–৯) in Bengali UI | Hind Siliguri | — | 400 | Hind Siliguri digits are not tabular; the exam timer therefore shows **Latin digits in Inter** for stability, a deliberate exception `[PROPOSED — FOUNDER APPROVAL REQUIRED]` |

Type scale (px): 12 (admin dense tables only, Latin), 14, 16, 17, 20, 24, 30.

#### 2.5.1 Font-budget plan (target ≤ 120 KB first load, PRD K.2)

**Measured inputs (19 Dec 2026):** current WOFF2 files served by Google Fonts for Chrome. These are design-stage measurements of source files, not of our build output.

| File | Subset | Size |
| --- | --- | --- |
| Hind Siliguri 400 | Bengali | 69.4 KB |
| Hind Siliguri 600 | Bengali | 73.0 KB |
| Hind Siliguri 400 / 600 | Latin | 14.1 / 14.4 KB |
| Noto Sans Bengali (variable 400–700) | Bengali | 105.2 KB |
| Noto Serif Bengali (variable) | Bengali | 186.8 KB |
| Inter (variable 400–700) | Latin | 47.2 KB |

**Options:**

| Option | Files on first load | Total | Fits 120 KB? |
| --- | --- | --- | --- |
| A (brief as written): Hind Siliguri 400+600 + Noto Sans/Serif Bengali + Inter | 69.4 + 73.0 + 105.2 (or 186.8) + 47.2 | 294.8 KB or more | No |
| B: Hind Siliguri 400+600 + Inter | 69.4 + 73.0 + 47.2 | 189.6 KB | No |
| **C (recommended): one Bengali family, one weight. Hind Siliguri 400 (Bengali) + Inter variable (Latin)** | 69.4 + 47.2 | **116.6 KB** | Yes, 3.4 KB margin |
| D: Noto Sans Bengali variable (all weights) + system Latin (Roboto on Android) | 105.2 | 105.2 KB | Yes, but drops Inter and changes the brand UI face |

**Recommendation (Option C):**

- **One Bengali family:** Hind Siliguri for UI **and** long-form question text. The separate long-form family (Noto Sans/Serif Bengali) is dropped from the web app because either one alone breaks the budget. The PDF worker still bundles Noto Sans/Serif Bengali (PRD H.5); that has no web budget.
- **Weights:** Hind Siliguri **400 only** for Bengali. Inter variable covers Latin 400–700. Bengali hierarchy comes from size, spacing and ink. Rich-text `**bold**` inside Bengali content uses the browser's synthetic bold as a fallback (acceptable for occasional emphasis). If the founder wants a true Bengali 600, that is Option B (189.6 KB), which needs a PRD K.2 budget change `[PROPOSED — FOUNDER APPROVAL REQUIRED]`.
- **Loading:** self-hosted with `next/font/local` (no runtime request to Google); `font-display: swap`; `unicode-range` split so the Bengali file (U+0980–09FF, U+200C–200D, U+25CC) downloads only on pages with Bengali text and Inter (U+0000–00FF, U+2000–206F, math symbols) only where Latin glyphs render; preload only the Bengali 400 file on Bengali pages; fallback stacks `"Hind Siliguri", "Noto Sans Bengali", system-ui, sans-serif` and `Inter, system-ui, Roboto, sans-serif` with `size-adjust` metrics to limit layout shift.
- **KaTeX fonts (risk):** pages with math also need KaTeX CSS and the KaTeX font files actually used (browsers fetch only families whose glyphs render). Estimated +20–60 KB on math-heavy pages, which could push those pages over 120 KB. PRD K.2 does not say whether KaTeX fonts count toward the font budget. Flagged in UI_PAGE_INVENTORY.md §D.2; measure in P1-S8 (admin preview) and P2-S1.
- **Verification (implementation stage):** measure the WOFF2 bytes in the built `.next/static/media`, plus the per-page transfer in Lighthouse on the Golden Dataset pages, at P1-S8 and P2-S1. Until then, 116.6 KB is an estimate.
- **Measured at P1-S8 (admin preview, sample Golden Dataset, KaTeX 0.19.1):** the app fonts are **71,076 B** (Hind Siliguri 400 Bengali) + **48,368 B** (Inter latin) = 119,444 B = **116.6 KiB**, so the §2.5.1 estimate holds. A math-heavy question page (display math, a matrix, mhchem, a CQ) additionally fetches `katex-swap.min.css` (**3,520 B** gzipped) and four KaTeX fonts: Main-Regular 26,272 B + Math-Italic 16,440 B + Size2-Regular 5,208 B + Size3-Regular 3,624 B = 51,544 B. KaTeX total **≈ 53.8 KiB**, giving **≈ 170 KiB of fonts and CSS** on such a page, about **51 KiB over** the 120 KB first-load target before any JavaScript. Browsers fetch only the KaTeX families whose glyphs are drawn, so a page with only simple inline math fetches less (Main + Math-Italic fonts ≈ 42 KiB, plus the 3.4 KiB stylesheet); a page using every family would fetch up to ~254 KiB of fonts. Sizes are the shipped files (woff2 is already compressed; the stylesheet is gzipped), recorded by the E2E `KaTeX cost` test, not Lighthouse on a production build, which is still to do at P2-S1. **Founder decision (P1-S8):** the 120 KB font budget covers app UI and body fonts only (Hind Siliguri + Inter, 116.6 KiB). KaTeX CSS and math fonts are tracked separately, capped at **60 KiB** on a math-heavy page (raised to 80 KiB, see next item), with no KaTeX JS on student pages. Verify the transferred bytes with Lighthouse on a production build at P2-S1.
- **Re-measured at P1-S8 on the real 50 HSC set (`isSample` false):** the heaviest single math-heavy question page fetches **74,308 B (about 72.6 KiB)** of KaTeX CSS and fonts, over the 60 KiB cap. **Founder decision:** the single-page math-heavy KaTeX ceiling is raised from 60 KiB to **80 KiB (81,920 B)**, and the E2E `KaTeX cost` test asserts it. The 120 KB app-font budget is unchanged.

### 2.6 Math, chemistry, tables and long content

- KaTeX HTML is pre-rendered on the server (`throwOnError: true` in pipeline, `strict: "warn"`), with MathML output for screen readers (K.9). No KaTeX JS on student pages.
- **Overflow:** display math (`.katex-display`) and wide tables sit in a horizontal scroll container: `overflow-x: auto`, `overscroll-behavior-x: contain`, a 16 px right fade mask when content overflows, and `tabindex="0"` with `role="region"` + `aria-label="গণিতের সূত্র, পাশে স্ক্রল করো"` so keyboard users can scroll. Inline math never wraps mid-expression; the line breaks around it.
- mhchem (`\ce{}`) renders through KaTeX; arrows and state symbols follow the same overflow rule.
- **Diagrams:** WebP derivative (≤ 800 px, alpha preserved) or sanitized SVG (QUESTION_DATA_FORMAT §6), inside a white `diagram-frame` with 1 px `border-hairline` and 8 px padding so transparent diagrams stay readable in any theme. Explicit `width`/`height` attributes (no layout shift). `loading="lazy"` below the fold. Bengali alt text is required (F.7).
- **Data saver** (C.14, setting): images are replaced by a 48 px-tall placeholder row "ছবি দেখতে ট্যাপ করো · 34 KB" (size from the asset record) with an image icon; tap loads it. Default **off**; the setting lives in Settings and in the Data-saver toggle in the account menu.
- **Long stems / stimuli:** no truncation on question pages. In lists, stems clamp to 3 lines with "পুরোটা দেখো". Stimulus blocks longer than 12 lines on mobile collapse to 8 lines with "উদ্দীপক পুরোটা দেখো" in practice and review; **never collapsed in a live exam**.
- Bengali text uses `word-break: normal; overflow-wrap: anywhere` only inside code/IDs; normal text never breaks inside a word.

### 2.7 Spacing, radii, borders, elevation

- **Spacing scale (4 px base):** 4, 8, 12, 16, 20, 24, 32, 40, 48, 64. Page gutter 16 px at 360–430 px, 24 px at tablet, 32 px desktop. Vertical rhythm between question blocks 24 px.
- **Radii:** `--radius-control` 12 px (buttons, inputs, chips use full pill `9999px`, options, question and stimulus blocks); `--radius-sheet` 16 px top corners for bottom sheets; 0 for list rows and tables.
- **Borders:** 1 px `border-hairline` dividers; 1.5 px `border-control` on inputs and unselected options; 2 px `brand` for selected; 2 px `success-ui` / `danger-ui` for correct / wrong.
- **Elevation:** only two levels. `--shadow-sheet: 0 -2px 12px rgba(28,27,34,0.10)` for bottom sheets and dialogs; `--shadow-sticky: 0 1px 0 var(--color-border-hairline)` for sticky bars. No other shadows.

### 2.8 Motion tokens

| Token | Value | Use |
| --- | --- | --- |
| `--motion-tap` | 150 ms ease-out, `scale(0.98)` | Buttons, options, chips on press |
| `--motion-fast` | 150 ms ease-out | Option select state, chip toggle |
| `--motion-base` | 200 ms ease-out | Explanation expand, sheet open, page transition (opacity only) |
| `--motion-ring` | 600 ms ease-out | Goal ring fill on dashboard load (once) |
| `--motion-none` | 0 ms | All of the above under `prefers-reduced-motion: reduce`, and **everything in Live Exam** except the timer digits |

---

## 3. Layout, navigation and interaction accessibility

### 3.1 Breakpoints

| Name | Width | Notes |
| --- | --- | --- |
| `xs` (design base) | 360 px | Every screen designed here first |
| `sm` | 390 px | Common mid-range Android/iPhone |
| `md` | 430 px | Large phones |
| `tablet` | 768 px | Two-column admin forms begin |
| `desktop` | 1280 px | Left rail; reading measure capped |

PRD K.1 also tests 375 px; it falls between `xs` and `sm` with no layout change.

### 3.2 Mobile shell (student, 360–430 px)

- **Top bar (56 px, sticky):** back or logo (left), page title (Bengali, 1 line, ellipsis), search icon button (opens full-screen search), `বাংলা / EN` text toggle. Signed-in avatar lives in the "আমি" tab, not the top bar.
- **Breadcrumbs** under the top bar on browse pages (K.5): `হোম › বোর্ড প্রশ্ন › ঢাকা › ২০২৫ › পদার্থবিজ্ঞান ১ম পত্র`; horizontally scrollable, last item not a link; `BreadcrumbList` JSON-LD (K.7).
- **Bottom navigation (64 px + safe area):** exactly five items (K.1): হোম, বোর্ড প্রশ্ন, অনুশীলন, পরীক্ষা, আমি. Stroke icon + label always shown; active item uses `brand` icon and label + 3 px top indicator bar (not colour alone).
- **Primary action bar:** when a page has one primary action (e.g. "এই পেপার অনুশীলন করো"), it sits in a sticky bar above the bottom nav, full width, 48 px.
- **Full-screen search overlay (K.6):** opens from the top bar; input auto-focused; device-local recent searches (max 10, stored in localStorage, "সব মুছে ফেলো" link); results stream below. Back closes it.
- **Bottom sheets** for: filters, login prompts, guest limit, report a mistake, exam question grid, device switch, plan-limit prompts. One sheet at a time; drag handle; closes on swipe down, backdrop tap or Back, except the device-switch sheet, which needs an explicit choice.
- **PWA install cue (Phase 2+):** a one-line dismissible banner above the bottom nav after the second visit with ≥ 5 questions viewed: "হোম স্ক্রিনে রাখো — এক ট্যাপে খুলবে" [ইনস্টল] [×]. Dismissal is remembered for 30 days. The trigger rule is `[PROPOSED — FOUNDER APPROVAL REQUIRED]`; the PRD only says the app is installable as a PWA in Phase 2+ (A.7).

### 3.3 Live Exam navigation lock

On the exam attempt route the student bottom navigation, top bar search and language toggle are **hidden**. Exam Chrome (§4.4.5) is the only navigation. The browser Back gesture opens a confirm sheet ("পরীক্ষা চলছে। বের হলেও সময় চলতে থাকবে।" [পরীক্ষায় থাকো] [বের হও]) instead of leaving silently. Timer and answers are server-held, so leaving never loses answers.

### 3.4 Practice navigation

- Explicit **Previous / Next** buttons are always visible in the practice bottom bar.
- **Optional swipe** left/right between questions in a practice session `[PROPOSED — FOUNDER APPROVAL REQUIRED]` (the PRD does not mention swipe). Swipe is off when a horizontal math scroller or a diagram has focus, never triggers Check, and is disabled under `prefers-reduced-motion`.

### 3.5 Desktop (1280 px)

- **Student:** left rail (240 px) with the same five destinations; content column capped at **68ch** (about 720 px) for Bengali stems; a right column (280 px) on question pages for "কোথায় এসেছে" and "ভ্যারিয়েশন" when there is room.
- **Admin (`/admin`, desktop-first, usable at 360 px per J):** left rail grouped by job (কনটেন্ট, ইমপোর্ট, রিপোর্ট, পেমেন্ট, ব্যবহারকারী, সেটিংস), dense tables, editor split view (form left, live student preview right).
- **Teacher (Phase 3):** left rail (পেপার, অনলাইন পরীক্ষা, আমার প্রশ্ন, কোটা); Paper Builder three-pane layout (§4.4.10).

### 3.6 Keyboard shortcuts

| Area | Shortcuts | Source |
| --- | --- | --- |
| Admin question list | `J`/`K` move, `Enter` open, `X` select, `/` search | PRD J.3 |
| Practice | `1`–`6` choose option, `Enter` check, `←`/`→` previous/next | `[PROPOSED — FOUNDER APPROVAL REQUIRED]` |
| Exam | `1`–`6` choose option, `←`/`→` previous/next, `M` mark for review, `G` question grid | `[PROPOSED — FOUNDER APPROVAL REQUIRED]` |

Rules: every shortcut duplicates a visible control; shortcuts never submit an exam, delete, publish, approve, reject or roll back without the same confirmation as the mouse path; shortcuts are inactive while focus is in a text field; `?` opens a shortcut help dialog.

---

## 4. Component specifications

### 4.1 Standard states (all interactive components)

| State | Visual rule |
| --- | --- |
| Default | Tokens as specified per component |
| Hover (pointer devices only) | Background shifts one step (e.g. `surface` → `tint`); no colour-only meaning |
| Active / pressed | `--motion-tap` scale 0.98 |
| Focus-visible | 2 px `focus` ring, 2 px `paper` offset; never removed |
| Disabled | 50% opacity on label and icon, `cursor: not-allowed`, `aria-disabled="true"`; a reason is shown as helper text when the user could not guess it (e.g. "আগে একটি অপশন বেছে নাও") |
| Loading | Label replaced by 16 px spinner + "হচ্ছে…" text; width fixed to avoid layout shift; button disabled while its own request runs |
| Error | `danger-text` helper text + alert icon below the control; `aria-invalid="true"`; `aria-describedby` points at the message |

### 4.2 Primitives

| Component | Spec |
| --- | --- |
| **Button – Primary** | `brand` bg, `on-brand` label (9.93:1), 48 px min height, pill radius, 16 px label. One per screen |
| **Button – Secondary** | `surface` bg, 1.5 px `border-control`, `ink` label |
| **Button – Ghost** | Transparent, `brand` label; for low-priority actions ("পরে করব") |
| **Button – Destructive** | `danger-text` bg (#B91C1C), `on-brand` label (6.47:1); always behind a confirmation |
| **Tap targets** | ≥ 48 × 48 px for every interactive element, including icon buttons and chips (visual 36 px chip + invisible padding) |
| **Text input / textarea** | `surface` bg, 1.5 px `border-control`, 12 px radius, 48 px height, label above (never placeholder-only), helper/error below. Bengali digit input accepted and normalized for phone and trxId (I.3) |
| **Select** | Native `<select>` on mobile (lighter, accessible); shadcn Select on desktop admin |
| **Search bar** | 48 px, magnifier icon, clear button, `enterkeyhint="search"`; normalizes query client-side only for display; server normalizes (E.9) |
| **Filter chip** | Pill, `surface` + `border-control`; selected = `brand-tint` bg + `brand` text + check icon |
| **Active-filter pill** | Shows the applied value with a × button ("ঢাকা ×"); a "সব মুছে ফেলো" text button resets (C.5) |
| **Tabs** | Underline style: active = `brand` 2 px underline + `ink` label; inactive `ink-muted`. Scrollable on mobile |
| **Toast** | Bottom, above bottom nav, 4 s, one at a time; Undo action where applicable (J.5) |
| **Banner** | Full-width strip under the top bar, icon + one sentence + optional action; tones: info (`brand-tint`), success, warning, error |
| **Skeleton** | `tint` blocks matching final layout; appears only after 300 ms (K.8); no shimmer under reduced motion |
| **Empty state** | One line of text + one action button, no illustration (keeps bundle small) |
| **Error state** | Plain Bengali sentence + "আবার চেষ্টা করো" + small `ink-subtle` reference id ("রেফারেন্স: 7F3K-21") (K.8) |

### 4.3 High-signal metadata badges (schema-backed only)

| Badge | Example | Data source | Shown where |
| --- | --- | --- | --- |
| Board–year | `ঢাকা ’২৫` | `QuestionAppearance` → `ExamSource` (body, year) | Question lists, question page, search results |
| Board count | `৬ বার বোর্ডে এসেছে` | Count of `QuestionAppearance` rows of a published question (PRD D.4.3) | Same; only when count ≥ 2 |
| Variation | `ভ্যারিয়েশন আছে` | `FamilyMember` (family has ≥ 2 published members, C.4) | Same |
| Short syllabus | `সংক্ষিপ্ত সিলেবাস` | `ExamSource.syllabusVariantId` (D.2) | Year list, paper page |
| All-board paper | `সকল বোর্ড` | `ExamBody = ALL_BOARDS` | Board chips, paper page |
| Edited after exam | `পরীক্ষার পরে সংশোধিত` + "ছাপা অবস্থায় দেখো" toggle | `QuestionAppearance.printedVersionId` ≠ current (C.3) | Paper page, question page |
| Personal status dot | ○ না দেখা / ✓ ঠিক / ✗ ভুল | `UserQuestionState.lastWasCorrect` (loaded after hydration, K.7) | Paper page, lists (signed-in only) |
| Difficulty | `সহজ / মাঝারি / কঠিন` | `QuestionVersion.difficulty` (nullable) | `[PROPOSED — FOUNDER APPROVAL REQUIRED]`: the PRD stores difficulty but does not say students see it. Admin lists show it |
| Triage (admin) | GREEN / YELLOW / RED | `QuestionVersion.aiTriage` | Admin only |

Badges are 14 px text on `tint`, pill, with no colour-only meaning. A badge with no data is not shown (no "০ বার").

### 4.4 Signature domain components

#### 4.4.1 MCQ Question Block

**Anatomy:** question number (as printed on paper pages, sequential elsewhere) · metadata badges · stem (rich text, KaTeX, diagrams in `diagram-frame`, data-saver placeholder) · options as real radio inputs labelled ক খ গ ঘ (Bengali content) or A B C D (English content), plus ঙ চ / E F for 5–6 options · action row · post-answer area.

**Option row:** full-width 12 px-radius row, ≥ 56 px tall, label circle + option text; states:

| State | Visual (never colour alone) |
| --- | --- |
| Unselected | `surface`, 1.5 px `border-control` |
| Selected (before check / in exam) | `brand-tint` bg, 2 px `brand` border, filled radio dot |
| Correct (after check / review) | `success-tint` bg, 2 px `success-ui` border, check-circle icon, trailing text "সঠিক উত্তর" (`success-text`) |
| Selected and wrong | `danger-tint` bg, 2 px `danger-ui` border, x-circle icon, trailing text "তোমার উত্তর" (`danger-text`) |
| Correct but not selected | Correct style + "সঠিক উত্তর" |
| Disabled (after check) | Unchanged colours, `aria-disabled`; no further selection in that attempt |

**Behaviour across the 5 modes:**

| Mode | Where | Answer data present? | Actions | Post-answer |
| --- | --- | --- | --- | --- |
| **Public / SEO** | `/q/[publicCode]`, board paper page (SSR/ISR) | **No.** HTML holds stem, options, "Appeared in" only (K.7) | "উত্তর দেখো" (calls reveal API on tap; counted against guest limit) | Correct option + explanation tabs animate in place. On `409 IN_EXAM`: inline lock notice (below). On guest limit: guest-limit bottom sheet |
| **Practice** | Practice session | No until checked | Select option → "চেক করো" (primary, sticky) → `POST /api/practice/check` | Feedback line ("ঠিক হয়েছে! ব্যাখ্যাটা একবার দেখে নাও।" / "এবার হয়নি। কেন — নিচে দেখো।") + explanation tabs + Bookmark + "ভুল জানাও" |
| **Exam** | Live attempt | **Never** (G.9) | Select option (saved to queue), Mark for review | None. No check, no reveal, no explanation, no colour feedback |
| **Review** | After submission (`SUBMITTED`/`AUTO_SUBMITTED`; model tests after `resultReleaseAt`) | Yes | Bookmark, "ভুল জানাও" | Student answer vs correct answer, explanation tabs, correction notice banner if `AttemptCorrectionNotice` exists |
| **Admin Preview** | P1-S8 preview, P2-S9 editor right pane | Yes (admin DTO) | Mobile-width toggle (360/390), "ছাপা সংস্করণ" toggle | All tabs expanded; triage badge; version number |

**Explanation tabs** (after check/reveal/review): `ব্যাখ্যা` (concept, reasoning, misconception fields) · `অন্যগুলো কেন ভুল` (per-option notes; hidden if none) · `কোথায় এসেছে` (body, year, paper, question number list; public pages also show this list in HTML because it carries no answer) · `ভ্যারিয়েশন` (family members with difference label; hidden when the family has one member, C.4). Missing explanation → "ব্যাখ্যা শীঘ্রই আসছে" (C.4).

**`409 IN_EXAM` lock notice** (inline, replaces the reveal area, no modal): lock icon + "এই প্রশ্নটা তোমার চলমান পরীক্ষায় আছে। আগে পরীক্ষাটা শেষ করো।" + ghost button "পরীক্ষায় ফিরে যাও".

**Archived while open** (C.4): banner "এই প্রশ্নটা সরিয়ে নেওয়া হয়েছে" after the 24-hour grace.

#### 4.4.2 Passage / Stimulus MCQ Block (`StimulusGroup`)

- A `tint` block with 12 px radius and the label "উদ্দীপকটি পড়ে প্রশ্নগুলোর উত্তর দাও (প্রশ্ন ১২–১৪)" holds the stimulus (rich text, math, diagram).
- Child MCQ blocks follow directly, numbered in `stimulusOrder`, joined by a 2 px `brand-tint` left rule so they read as one group; no card inside card.
- **Mobile exam/practice:** the stimulus stays above the first child; on later children a sticky collapsed bar "উদ্দীপক দেখো ▾" (48 px) expands the stimulus in place. Desktop ≥ 1024 px: two columns, stimulus sticky on the left, questions on the right.
- The block always moves as a unit (G.2, H.4); the component receives the block, never a single orphan member.
- In Public/SEO mode the stimulus and stems are in HTML; answers follow the MCQ rule.

#### 4.4.3 Multiple-Completion MCQ Block (বহুপদী সমাপ্তিসূচক, `mcqFormat = MULTIPLE_COMPLETION`)

- Stem lead-in, then statements rendered as a list with hanging Roman numerals `i.`, `ii.`, `iii.` (Inter numerals, 24 px indent), then the question line ("নিচের কোনটি সঠিক?") with 12 px space above.
- Options show combinations ("i ও ii") exactly as authored; the numerals inside options use the same Inter style for scanning.
- Otherwise identical to the MCQ block in all 5 modes.

#### 4.4.4 CQ Question Block

- Stimulus (উদ্দীপক) on `tint` + sub-questions labelled ক, খ, গ, ঘ, each with a marks badge (`১`, `২`, `৩`, `৪` marks per data) and cognitive level only in admin.
- Each sub-question has its own collapsed "উত্তর দেখো" disclosure.
- **Visibility `[LD-PENDING]` (Q5):** PRD default: logged-in students reveal sub-question answers on tap (reveal API, signed-in only); guests see questions only, and tapping "উত্তর দেখো" opens the login prompt sheet. Plan-based variants wait for Q5.
- CQ never appears in exams in Phase 2 (D.6). In teacher papers CQ prints question-only (H.3).

#### 4.4.5 Exam Chrome

| Element | Spec |
| --- | --- |
| Sticky top bar (56 px) | Exam title (1 line) · progress `১২/২৫` · **timer** (Inter 600, tabular, Latin digits `24:13`) computed from server `deadlineAt` + saved offset (G.4) · sync status pill |
| Timer states | Normal `ink`; ≤ 5 min `warning-text` + clock icon + `aria-live="polite"` announcement once at 5 and 1 minute; 0 → "সময় শেষ — জমা হচ্ছে…" |
| Sync status pill | See table below; always visible; `role="status"` |
| Question area | One MCQ or one stimulus block per screen; Mark-for-review toggle (flag icon + "পরে দেখব") |
| Bottom bar (64 px) | [‹ আগের] [প্রশ্ন তালিকা (grid icon + "১২/২৫")] [পরের ›]; on the last question "পরের" becomes "জমা দাও" (secondary style; confirmation required) |
| Question grid sheet | Numbered cells: answered (filled `brand-tint` + dot), unanswered (outline), marked (flag icon); legend with text; jump on tap; "জমা দাও" at the bottom |
| Submit confirmation | Bottom sheet: "উত্তর দিয়েছ ২১ · বাকি ৪ · পরে দেখবে ২" [ফিরে যাও] [জমা দাও] (G.11) |
| Device switch sheet | §4.4.6 |
| `DEVICE_SUPERSEDED` screen | §4.4.6 |
| Ranked pre-start notice | Shown on the exam intro: "সময় শেষ হলে নেট না থাকলে শেষ সেভ হওয়া উত্তর গণনা হবে" (G.8) |

**Sync status pill states (G.5, G.7):**

| State | Icon | Text | Tokens |
| --- | --- | --- | --- |
| Saved | check | `সেভ হয়েছে` | `success-text` on `surface` |
| Saving | spinner (static dot under reduced motion) | `সেভ হচ্ছে…` | `ink-muted` |
| Offline, queued on phone | cloud-off | `অফলাইন — ফোনে সেভ হচ্ছে` | `warning-text` on `warning-tint`, `warning-ui` border |
| Submit pending | clock | `সাবমিট হবে নেট এলে — উত্তর ফোনে সেভ আছে` (full banner under the top bar; pill shows `সাবমিট বাকি`) | `warning-text` on `warning-tint` |
| IndexedDB unavailable | alert-triangle | Banner: `এই ব্রাউজারে অফলাইন সেভ চলবে না — নেট চালু রাখো` (pill keeps showing Saved/Saving) | `warning-text` on `warning-tint` |
| Superseded | lock | `অন্য ডিভাইসে চলছে` | `danger-text` |

#### 4.4.6 Device switch (Single Active Device Lease, G.7.1)

- **Switch sheet** (when `deviceStatus = OTHER_DEVICE_ACTIVE`): bottom sheet on mobile, centred dialog (max 480 px) on desktop; cannot be dismissed by backdrop or swipe. Text (PRD wording): "পরীক্ষাটা অন্য একটা ডিভাইসে/ট্যাবে খোলা আছে। এখানে চালালে আগেরটা বন্ধ হয়ে যাবে, আর ওই ডিভাইসে নেট ছাড়া দেওয়া কিছু উত্তর থাকলে সেগুলো এখানে আসবে না।" Buttons: **এই ডিভাইসে পরীক্ষা চালিয়ে যাও** (primary) · বাতিল (ghost). Loading state on confirm; error "সংযোগ হয়নি — আবার চেষ্টা করো". (The prompt for this task calls it a modal; the PRD says bottom sheet. This spec follows the PRD on mobile.)
- **`DEVICE_SUPERSEDED` screen** (full-screen state inside the exam route, not a route): lock icon, "পরীক্ষাটা এখন অন্য ডিভাইসে চলছে।", "এই ফোনে ৩টি উত্তর সেভ ছিল যা ওখানে যায়নি।" (count from local queue; line hidden when 0), primary "এখানে আবার চালাও" (repeats the claim flow), ghost "হোমে যাও". Exam UI frozen, local queue read-only.

#### 4.4.7 Board Selector

- Step 1 **Board:** horizontal scrollable chips: recent boards first (device-local, max 3, marked with a clock icon), then the nine boards, "সকল বোর্ড", and "সব" (lists every board's papers, C.3).
- Step 2 **Year:** descending list rows with paper counts; short-syllabus tag.
- Step 3 **Subject**, Step 4 **Paper:** list rows; MCQ/CQ section chosen on the paper page (route segment).
- Recent board+year combos appear on Home as one-tap chips ("ঢাকা ২০২৫ · পদার্থ ১ম"), giving the 1-tap repeat path (K.5). Stored in localStorage only.

#### 4.4.8 Progress and habit widgets

| Widget | Data | Spec |
| --- | --- | --- |
| Resume card "যেখান থেকে থেমেছিলে" | Most recent `UserQuestionState` / open practice session / `IN_PROGRESS` attempt | One item; title + context ("পদার্থ ১ম · অধ্যায় ৩ · ১২/২০"); primary "চালিয়ে যাও". An open exam always wins |
| Today's goal ring | `DailyActivity.answered` vs daily goal (default 30, 10–200, C.10) | 88 px ring, `success-ui` fill on `track`, centre text "১৮/৩০" + label "আজকের লক্ষ্য"; ring has `role="img"` + `aria-label` |
| Streak pill | Consecutive `DailyActivity.goalMet` days (Asia/Dhaka), freeze rule [LD-PENDING] | Flame-outline icon + "৫ দিনের ধারা"; freeze day shown as "১ দিন ছাড় ব্যবহার হয়েছে" |
| Subject / chapter bars | Share of published questions answered at least once; accuracy for weak chapters (< 60%, ≥ 10 answers) | 8 px bar, `success-ui` on `track`, value as text ("৪২%"); weak chapters list with "অনুশীলন করো" |

#### 4.4.9 bKash manual payment box (I.3)

- Plan summary line (name, price from `Plan`, duration).
- **Receiving account:** `PaymentReceivingAccount.msisdn` in Inter 20 px tabular with a copy button ("কপি হয়েছে" toast); `PaymentReceivingAccount.label` shown as a small badge exactly as the admin typed it. The label's content (Personal / PRA / Merchant) is the founder's decision `[LD-PENDING]` (Q7); the UI shows whatever text is configured and adds no account-type logic.
- **Exact amount:** "ঠিক ৳৪৯৯ পাঠাও" (amount = current `Plan.priceBdt`, stored as `Payment.priceBdtSnapshot` at submission).
- **Reference code pill:** `User.referenceCode` (6 chars, e.g. `HK7Q2M`, stored as `Payment.userReferenceCode`), copy button, line "bKash-এর রেফারেন্স ঘরে এটা লিখো".
- Numbered Send Money steps (text, optional small illustrations as static SVG).
- Form: sender bKash number, transaction ID, amount sent (pre-filled). Inline validation messages in Bengali; Bengali digits accepted.
- States: unverified email → verify prompt sheet; submitting; success ("যাচাই চলছে · সাধারণত ৬ ঘণ্টার মধ্যে", text from setting); duplicate trxId error ("এই ট্রানজেকশন আইডি আগে ব্যবহার হয়েছে"); too many pending.

#### 4.4.10 Admin and teacher components

| Component | Spec |
| --- | --- |
| **Admin data table** | Dense rows (44 px), sticky header, column chooser, saved filters, cursor "আরও দেখাও" pagination (no page numbers, L.3), row checkbox, keyboard J/K/X/Enter. Mobile: rows collapse to two-line list items |
| **Bulk action bar** | Appears at the bottom when ≥ 1 row selected: "৩২টি নির্বাচিত" + actions (অধ্যায় দাও, প্রকাশ করো, আর্কাইভ…); after an action, a toast with **Undo** (24 h, also in "সাম্প্রতিক বাল্ক কাজ") (J.5) |
| **Import wizard** | Stepper: আপলোড → যাচাই → প্রিভিউ → কমিট → রিপোর্ট (J.6). Progress bars with counts; preview shows counts by action (CREATE, NEW_VERSION, SKIP_IDENTICAL, METADATA_ONLY, ERROR, HELD_DUPLICATE) as text chips |
| **Dry-run error table** | Grouped by error code with plain-language message (E.11), row number, field, value excerpt; filter by code; "ভুল সারিগুলো ডাউনলোড করো" (CSV) |
| **Triage badge** | §2.1 |
| **Version diff viewer** | Two version pickers; Rendered view (side by side, changed blocks outlined, inserted text underlined + `success-tint`, deleted struck + `danger-tint`, each with a "+"/"−" marker for non-colour cue) and Source view (unified diff, monospace) (J.4) |
| **Academic tree** | Indented tree with drag handle (desktop) / up-down buttons (mobile), inline rename (bn + en), status toggle with text, impact counts on archive (J.2) |
| **Teacher Paper Builder** | Desktop three panes: question finder (filters as C.5) · paper list (drag reorder, remove, "ভ্যারিয়েশন দিয়ে বদলাও") · live summary (question count, total marks, warnings). Mobile: tabs (খুঁজুন / পেপার / সারাংশ) with up/down reorder. Header shows **quota counter** "এই মাসে বাকি ২/৩" (`limit − consumed − reserved`, H.8) and **PDF status indicator**: per set and kind (QUEUED "লাইনে আছে", RUNNING "তৈরি হচ্ছে", SUCCEEDED, FAILED "হয়নি — আবার চেষ্টা করো", EXPIRED "মেয়াদ শেষ — আবার তৈরি করো"); download buttons appear only when `filesReadyAt` is set (H.8, H.10). Set A/B/C preview tabs show order per set |

---

## 5. Global UX states and accessibility

| State | Pattern |
| --- | --- |
| Loading | Skeleton after 300 ms; background refresh never covers content (K.8) |
| Empty | One honest line + one action, e.g. "এই অধ্যায়ে এখনো প্রশ্ন যোগ হয়নি। শীঘ্রই আসছে।" + "অন্য অধ্যায় দেখো" |
| Error | Plain Bengali + "আবার চেষ্টা করো" + support reference id; no codes or stack traces (K.8, J) |
| Offline (non-exam) | Warning banner "অফলাইন — আগের দেখা পাতাগুলো দেখা যাবে"; service worker serves recently viewed public pages (max 50 pages / 20 MB, K.8); uncached pages show the offline page |
| Offline (exam) | Sync pill states (§4.4.5); never a blocking screen |
| Permission denied (403) | "এই পাতাটা তোমার জন্য না" + link home; staff see the role needed ("এটা কনটেন্ট অ্যাডমিনের কাজ") |
| Login required | Login prompt bottom sheet (K.4), never a full-page wall for reading |
| Plan gate | Inline notice with the limit and today's count ("আজকের ৩টি ফ্রি পরীক্ষা শেষ") + "প্রিমিয়াম দেখো" + "কাল আবার" ghost button. Existing data stays visible on downgrade (C.6) |
| Not colour alone | Icon + text on every status (K.9) |
| Screen readers | KaTeX MathML; options are `<input type="radio">` in a `<fieldset>` with the stem as `<legend>`; live regions for sync and timer warnings; sheets trap focus and return it on close |
| Reduced motion | `--motion-none`; ring and expand animations off; swipe off |
| Language | `<html lang="bn">` on Bengali pages, `lang="en"` on English question blocks/pages (K.7) |

---

## 6. Bengali microcopy style guide

### 6.1 Tone

- Friendly older sibling, **তুমি** form, short sentences, everyday Bengali.
- No stiff textbook phrasing ("অনুগ্রহপূর্বক…"), no machine translation, no forced slang.
- Say what happened and what to do next. No blame ("তুমি ভুল করেছ" → "এবার হয়নি").
- Numbers in Bengali digits in Bengali UI, except the exam timer, codes and trxIds (Latin, Inter).
- All strings live in the i18n dictionaries (`apps/web/src/i18n/bn.ts` and `en.ts`; CLAUDE.md names them as `src/i18n/bn.ts`, `en.ts` inside the web app). Never hardcode in components.
- The content team reviews all copy with three real HSC students (Research 3.4).

### 6.2 Copy table (drafts for review)

| Situation | Bengali | English UI |
| --- | --- | --- |
| Reveal button | উত্তর দেখো | Show answer |
| Check button | চেক করো | Check |
| Correct | ঠিক হয়েছে! ব্যাখ্যাটা একবার দেখে নাও। | Correct! Take a look at the explanation. |
| Wrong | এবার হয়নি। কেন — নিচে দেখো। | Not this time. See why below. |
| Explanation missing | ব্যাখ্যা শীঘ্রই আসছে | Explanation coming soon |
| In-exam lock (409) | এই প্রশ্নটা তোমার চলমান পরীক্ষায় আছে। আগে পরীক্ষাটা শেষ করো। | This question is in your ongoing exam. Finish the exam first. |
| Resume | যেখান থেকে থেমেছিলে | Continue where you left off |
| Goal met | আজকের লক্ষ্য পূরণ! | Today's goal done! |
| Saved | সেভ হয়েছে | Saved |
| Saving | সেভ হচ্ছে… | Saving… |
| Offline in exam | অফলাইন — ফোনে সেভ হচ্ছে | Offline — saving on this phone |
| Submit pending | সাবমিট হবে নেট এলে — উত্তর ফোনে সেভ আছে | Will submit when online — answers are saved on this phone |
| No IndexedDB | এই ব্রাউজারে অফলাইন সেভ চলবে না — নেট চালু রাখো | Offline saving won't work in this browser — stay online |
| Offline (browse) | অফলাইন — আগের দেখা পাতাগুলো দেখা যাবে | Offline — pages you viewed before still open |
| Device switch | এই ডিভাইসে পরীক্ষা চালিয়ে যাও | Continue the exam on this device |
| Superseded | পরীক্ষাটা এখন অন্য ডিভাইসে চলছে। | The exam is now running on another device. |
| Ranked notice | সময় শেষ হলে নেট না থাকলে শেষ সেভ হওয়া উত্তর গণনা হবে | If you're offline when time ends, your last saved answers count |
| Submit confirm | উত্তর দিয়েছ ২১ · বাকি ৪ · পরে দেখবে ২ | Answered 21 · Left 4 · Marked 2 |
| Guest limit | আরও দেখতে ফ্রি অ্যাকাউন্ট খোলো | Create a free account to see more |
| Guest hint (no cookies) | ফ্রি অ্যাকাউন্ট খুললে সীমা ছাড়াই দেখো | Free account, no limit |
| Login prompt (bookmark) | সেভ করে রাখতে লগ ইন করো — ১০ সেকেন্ড লাগবে | Log in to save — takes 10 seconds |
| Plan gate (exams) | আজকের ৩টি ফ্রি পরীক্ষা শেষ। কাল আবার, বা প্রিমিয়াম দেখো। | Today's 3 free exams are used. Try tomorrow, or see Premium. |
| Payment amount | ঠিক ৳৪৯৯ পাঠাও | Send exactly ৳499 |
| Payment pending | পেমেন্ট যাচাই হচ্ছে। সাধারণত কয়েক ঘণ্টার মধ্যে প্রিমিয়াম চালু হয়। | Checking your payment. Premium usually starts within a few hours. |
| Duplicate trxId | এই ট্রানজেকশন আইডি আগে ব্যবহার হয়েছে | This transaction ID has already been used |
| Verify email | পেমেন্টের আগে ইমেইল যাচাই করে নাও | Verify your email before paying |
| PWA install | হোম স্ক্রিনে রাখো — এক ট্যাপে খুলবে | Add to home screen — opens in one tap |
| Empty chapter | এই অধ্যায়ে এখনো প্রশ্ন যোগ হয়নি। শীঘ্রই আসছে। | No questions in this chapter yet. Coming soon. |
| Partial paper | ২৫টির মধ্যে ২৩টি প্রশ্ন আছে | 23 of 25 questions available |
| No search results | কিছু পাওয়া যায়নি। ফিল্টার কমিয়ে দেখো। | Nothing found. Try fewer filters. |
| Generic error | কিছু একটা ঠিকমতো হয়নি। আবার চেষ্টা করো। | Something went wrong. Please try again. |
| 404 | এই পাতাটা খুঁজে পাওয়া যায়নি | Page not found |
| 403 | এই পাতাটা তোমার জন্য না | You don't have access to this page |
| Quota used (teacher) | এই মাসের পেপার সীমা শেষ | This month's paper limit is used |
| Regeneration cap | আজকের ফ্রি রি-জেনারেশন সীমা শেষ, কাল আবার চেষ্টা করো | Today's free regenerations are used, try tomorrow |
| Files not ready | পিডিএফ তৈরি হচ্ছে — শেষ হলে ডাউনলোড করা যাবে | PDFs are being made — download when ready |

# All Aces build prompts

One prompt per phase of `docs/all-aces-development-plan.md`, generated from the plan and `docs/AllAces-Data-Layer-Reference.md` (v5). Paste a prompt into Claude Code from the root of the `klasio` monorepo. These docs live in this repo (the prototype), so a prompt reads them at `../tutorSystem/docs/`.

**The plan and reference are the spec; a prompt is the work order.** A prompt names what to build and points at the spec, and doesn't restate column lists, so the two can't drift apart. Where a prompt and the spec disagree, the spec wins. The building agent stops and reports the conflict, and the prompt gets fixed here.

These replace the July 2026 prompts in `OneDrive/Desktop/Klasio Dev Plan/Prompts/`. Those were written against the 21-phase plan and reference v3, and the December 2026 audit found them unusable (`docs/AUDIT-REPORT.md` §5).

## Format

Every prompt has the same sections:

1. **Read first:** CLAUDE.md, the plan section, the decisions, the reference sections and the prototype files that define the phase.
2. **Starting state:** what earlier phases left behind, and what to check in Step 0.
3. **Scope:** every table, helper, RPC, view, endpoint and screen, by its exact name.
4. **Sequencing notes:** where the plan's order forces a temporary arrangement, and how a later phase completes it.
5. **Out of scope:** what not to build.
6. **Work order:** the vertical-slice order (CLAUDE.md §3), split into parts with checkpoints when a phase is large.
7. **Tests:** what the phase adds, and which of the plan's tests wait for a later phase's tables.
8. **Definition of done:** the plan's, plus the phase exit criteria.
9. **Report:** CLAUDE.md §3.9.

## Status

| Phase | Prompt | Status |
|---|---|---|
| 0 Walking skeleton | [phase-00-walking-skeleton.md](phase-00-walking-skeleton.md) | Draft, 11 Dec 2026 |
| 1 Tenancy + auth spine (parts 1A–1C) | [phase-01-tenancy-auth-spine.md](phase-01-tenancy-auth-spine.md) | Draft, 11 Dec 2026 |
| 2 Files + email | [phase-02-files-email.md](phase-02-files-email.md) | Draft, 11 Dec 2026 |
| 3 Academic core (3A–3B) | [phase-03-academic-core.md](phase-03-academic-core.md) | Draft, 11 Dec 2026 |
| 4 Register + timesheets (4A–4B) | [phase-04-register-timesheets.md](phase-04-register-timesheets.md) | Draft, 11 Dec 2026 |
| 5 Announcements | [phase-05-announcements.md](phase-05-announcements.md) | Draft, 11 Dec 2026 |
| 6 Results + assessments | [phase-06-results-assessments.md](phase-06-results-assessments.md) | Draft, 11 Dec 2026 |
| 7 Invoicing | [phase-07-invoicing.md](phase-07-invoicing.md) | Draft, 11 Dec 2026 |
| 8 Homework (8A–8B) | [phase-08-homework.md](phase-08-homework.md) | Draft, 11 Dec 2026 |
| 8b Student reports → M1 (8bA–8bB) | [phase-08b-student-reports.md](phase-08b-student-reports.md) | Draft, 11 Dec 2026 |
| 9 Messaging (9A–9B) | [phase-09-messaging.md](phase-09-messaging.md) | Draft, 11 Dec 2026 |
| 10 Safeguarding (10A–10B) | [phase-10-safeguarding.md](phase-10-safeguarding.md) | Draft, 11 Dec 2026 |
| 11 Notifications | [phase-11-notifications.md](phase-11-notifications.md) | Draft, 11 Dec 2026 |
| 12 Analytics exports | [phase-12-analytics-exports.md](phase-12-analytics-exports.md) | Draft, 11 Dec 2026 |
| 12b Tracking + lesson planner | [phase-12b-tracking-lesson-planner.md](phase-12b-tracking-lesson-planner.md) | Draft, 11 Dec 2026 |
| 12c Resources | [phase-12c-resources.md](phase-12c-resources.md) | Draft, 11 Dec 2026 |
| 13 Stripe billing → M2 (13A–13B) | [phase-13-stripe-billing.md](phase-13-stripe-billing.md) | Draft, 11 Dec 2026 |
| 13b Solo accounts | [phase-13b-solo-accounts.md](phase-13b-solo-accounts.md) | Draft, 11 Dec 2026 |
| 14 Superadmin + privacy → M3 (14A–14B) | [phase-14-superadmin-privacy.md](phase-14-superadmin-privacy.md) | Draft, 11 Dec 2026 |
| 15 Bulk import | [phase-15-bulk-import.md](phase-15-bulk-import.md) | Draft, 11 Dec 2026 |
| 16 Hardening + AADC → M4 | [phase-16-hardening-aadc.md](phase-16-hardening-aadc.md) | Draft, 11 Dec 2026 |
| 17 Marketing + onboarding → M5 (two repos) | [phase-17-marketing-onboarding.md](phase-17-marketing-onboarding.md) | Draft, 11 Dec 2026 |
| 18 Launch → M6 (incl. prototype cutover) | [phase-18-launch.md](phase-18-launch.md) | Draft, 11 Dec 2026 |

**Coverage check (11 Dec 2026):** every table (127), endpoint (45), view and RPC in the reference is assigned to a phase prompt, and each prompt names everything its plan phase requires.

**Open items the prompts stop on:**
- **Charts** are an open ruling in the plan. Phases 6, 7, 8, 8b, 12 and 14 stop before any chart until it is settled.
- Malware scanning was ruled on 11 Dec 2026: ClamAV as a private Railway service (plan #82). Phase 2 builds it.

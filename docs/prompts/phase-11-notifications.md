# Phase 11 — Notifications + preferences

> **Build prompt for Claude Code.** Run it from the root of the `klasio` monorepo. Generated 11 December 2026 from the development plan (Phase 11) and the data-layer reference v5, both in `../tutorSystem/docs/`.

**Type:** vertical slice. The live notification bell, and the preferences every earlier email has been waiting for. **The defaults are AADC code, not configuration:**
- an under-13's non-critical notifications start **off**;
- a pupil's preferences are **in-app only**;
- a DSL's safeguarding alerts **can't be turned off**.

---

## 1. Read first

1. **`CLAUDE.md`**: §7 (reduced motion), §8, §9, §11 (sign out everywhere), §16 (AADC defaults).
2. **The plan:**
   - **Phase 11**;
   - decisions #55 (no per-user working hours; the centre's quiet hours govern), #61 (one-page pupil Settings), #64 (sessions), #79 (reduced motion);
   - these divergence rows: *Pupil notification topics*, *Staff 2FA* (TOTP is mandatory: no toggle).
3. **The reference:**
   - Part I §11: `notifications`, `notification_prefs` (per kind × channel, per-class overrides, digest), `user_preferences` (the v5 note: the accessibility and nudge columns are dropped), `dashboard_layouts`, and the note on quiet hours versus working hours;
   - Part II: `v_unread_notification_count` and the matrix rows;
   - Part III: `POST /v1/auth/student/credential` (Phase 1) for the pupil's PIN or password change.
4. **Behavioural spec** (`../tutorSystem/`):
   - `Settings.jsx` (Account / Notifications / Appearance and the role tab);
   - the bell in `shared.jsx` and `Communications.jsx`;
   - the pupil Settings page in `StudentDashboard.jsx`;
   - `INVENTORY.md` §4 *Settings*.

Where this prompt disagrees with those documents, they win: stop and say so.

---

## 2. Starting state

Confirm in Step 0 that Phases 0–10 are complete. Several earlier phases left notification seams:
- announcement and message emails sent by centre defaults (Phases 5 and 9);
- concern alerts sent by email only (Phase 10);
- the DSL flag alert (Phase 9).

---

## 3. Scope

### 3.1 Tables (4)

| Table | Notes |
|---|---|
| `notifications` | |
| `notification_prefs` | Per kind × channel; per-class overrides; digest |
| `user_preferences` | |
| `dashboard_layouts` | |

### 3.2 Behaviour

- **Realtime:** a private per-user notification channel for the bell and badge counts, authenticated by the in-memory access token.
- **pg_cron:** storage quota warnings at 80% and 100% of the pooled account quota, from `storage_rollups`.
- **View:** `v_unread_notification_count`.

**Connect the earlier seams:**
- announcement emails (Phase 5) and message notifications (Phase 9) now honour each recipient's preferences and the centre's quiet hours. Quiet hours delay delivery and never block a send;
- concerns (Phase 10) and DSL flag alerts (Phase 9) now create bell items. **Those can't be disabled.**

### 3.3 Screens

From plan Phase 11 "UI":
- the **notification bell** and dropdown, with read/unread state;
- **staff Settings:**
  - Account: TOTP is shown as **enrolled**, never as a toggle, plus "sign out everywhere";
  - Notifications, with per-class toggles;
  - Appearance, including reduce motion;
  - the role tab;
- **the pupil's one-page Settings** (#61):
  - a read-only account section;
  - change PIN or password, through `POST /v1/auth/student/credential`, needing the current one;
  - the in-app notification topics the bell obeys;
  - **no** appearance, accessibility or study-reminder controls until those features exist;
- dashboard customisation.

---

## 4. Out of scope

- Per-user working hours (dropped, #55).
- Accessibility or study-reminder toggles (#61: deferred until the features exist).
- Owner alerts in the bell (Phase 14).

---

## 5. Work order and tests

**Work order:**
1. migrations with RLS;
2. preference defaults written as code;
3. the Realtime channel;
4. the quota-warning job;
5. wiring the earlier seams;
6. the view;
7. typegen;
8. seeds: an under-13 pupil with default preferences, a teacher with a per-class override, unread notifications;
9. tests;
10. UI.

**pgTAP:**
- isolation for all four tables;
- a user reads only their own notifications and preferences.

**Vitest:**
- **AADC defaults:** an under-13's non-critical kinds default off;
- a pupil's preferences are `in_app` only, so an email channel is refused;
- a class override beats the account-wide preference;
- **DSL safeguarding alerts can't be disabled**;
- quiet hours delay and never drop;
- the quota warnings fire once per threshold.

**Playwright:**
- the bell badge updates in real time;
- an under-13 account shows safe defaults;
- appearance and reduced-motion preferences persist per user;
- a pupil changes their PIN.

---

## 6. Definition of done

**The plan's exit:**
- The bell badge updates in real time.
- Under-13 accounts have safe defaults.
- Appearance and accessibility preferences persist per user.

**Plus the plan's Definition of done:**
- lint, typecheck and test green;
- reset and pgTAP green;
- audit assertions;
- no mocks in `apps/web` (stories excepted);
- the preview deploy works;
- seeds updated;
- `docs/PHASE-11-INVENTORY.md` written.

---

## 7. Report

Follow CLAUDE.md §3.9. The Decisions block covers:
- the notification kinds list;
- digest timing;
- how quiet hours queue delayed deliveries.

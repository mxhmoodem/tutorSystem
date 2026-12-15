# Phase 5 — Class stream + announcements

> **Build prompt for Claude Code.** Run it from the root of the `klasio` monorepo. Generated 11 December 2026 from the development plan (Phase 5) and the data-layer reference v5, both in `../tutorSystem/docs/`.

**Type:** vertical slice. Despite the phase's name, **the class stream is not in it.** `class_posts` moved to Phase 9, because posts from or to a pupil go through the safeguarding flag scan, which doesn't exist until then. This phase is announcements: one composer, multi-target audiences, receipts, approval, and acknowledgement.

---

## 1. Read first

1. **`CLAUDE.md`**: §8, §9, §10, §12, §16 (quiet hours never block).
2. **The plan:**
   - **Phase 5**;
   - decisions #31 (no groups, so no `group` target), #33 (typed `comms_settings`), #34 (the owner reaches account admins only), #40 (one composer for the stream and announcements);
   - these divergence rows: *Announcement audience*, *Announcement controls*, *Announcement priority* (`normal | high`), *DSL identity* (comms settings hold no people), *Groups*.
3. **The reference:**
   - Part I §9 Communications: `comms_settings` (the columns this phase needs; the rest are read by Phases 9–10), `announcements`, `announcement_targets`, `announcement_receipts`, and the notes on target resolution;
   - Part II: the *Communications* views and the matrix rows;
   - Part III: `publish_announcement`, `approve_announcement`, `acknowledge_announcement`.
4. **Behavioural spec** (`../tutorSystem/`):
   - `Communications.jsx` (announcements) and `mocks/communications.mock.jsx`;
   - the admin class page's "Post announcement" in `AdminPages.jsx`;
   - `INVENTORY.md` §4 *Communications*.

Where this prompt disagrees with those documents, they win: stop and say so.

---

## 2. Starting state

Confirm in Step 0 that Phases 0–4 are complete: the outbox and worker send email, and the class detail workspace exists.

---

## 3. Scope

### 3.1 Tables (4)

| Table | Notes |
|---|---|
| `comms_settings` | Includes `images_enabled`, `dsl_observer`, `message_retention`, `announce_authors`, `approval_workflow` and the quiet hours. Extend `provision_account` / `create_centre` to create it, and backfill existing centres |
| `announcements` | Priority `normal \| high`, pinned, `expires_at`, the `pending_approval` status. `centre_id` is null for platform scope |
| `announcement_targets` | Multi-target audiences, as uuid references. No `group` target type |
| `announcement_receipts` | |

### 3.2 RPCs (3)

| RPC | Notes |
|---|---|
| `publish_announcement` | Resolves the targets into receipts at publish time. Refuses an unapproved teacher announcement under `approval_workflow`. Honours `announce_authors`. A superadmin's announcement resolves to `centre_admin` memberships only (#34) |
| `approve_announcement` | Audited. Approves, then publishes |
| `acknowledge_announcement` | Idempotent |

### 3.3 Views (2)

`v_announcement_reach`, `v_unread_announcements`.

### 3.4 Email (React Email, through the outbox)

Two templates: the announcement notification, and "announcement awaiting approval".

### 3.5 Screens

From plan Phase 5 "UI":
- **the one announcement composer:** multi-target picker, priority, pin, expiry, submit for approval. The admin class page's **Post announcement** opens it pre-scoped to the class (#40);
- the approval queue;
- the announcements inbox, pinned first;
- the acknowledgement flow;
- **platform announcements by the superadmin:** one audience, account admins, for all centres or chosen ones (#34).

---

## 4. Sequencing notes

- **Quiet hours and preferences.**
  - Announcement email respects `comms_settings` quiet hours now: quiet hours delay a notification; they never block the announcement itself.
  - Per-user notification preferences (`notification_prefs`) and the bell arrive in Phase 11. Until then, send by centre defaults. Phase 11 makes delivery honour preferences.
- **Platform announcements before the owner console.** The owner console is Phase 14.
  - Build the platform composer as a feature on a minimal superadmin route, registered in `NAV_CONFIG.superadmin`, reachable only with `is_superadmin()` (AAL2).
  - Phase 14 places it in the console. Don't build any other part of the console now.
- **Class-scoped announcements in the class Stream** appear once the stream exists (Phase 9, #40).

---

## 5. Out of scope

The class stream and messaging (Phase 9), DSL observers and flag rules (Phases 9–10), the notification bell (Phase 11), and anything else in the owner console (Phase 14).

---

## 6. Work order and tests

**Work order:**
1. migrations with RLS;
2. the settings-row extension and backfill;
3. RPCs;
4. views;
5. typegen;
6. seeds: an acknowledged centre-wide announcement, a pinned and expiring one, a teacher announcement pending approval, a class-scoped one;
7. email templates;
8. tests;
9. UI.

**pgTAP:**
- isolation for all four tables;
- receipts are visible only to their recipient and to authors and admins;
- `approve_announcement` writes its audit row.

**Vitest:**
- **target resolution:** multi-target sets (centres, roles, years, subjects, classes) resolve to the correct combined recipient set;
- a platform announcement reaches the targeted centres' admins **and nobody else**;
- expired announcements drop out of feeds;
- **approval:** a teacher announcement can't publish unapproved when the centre requires approval;
- `announce_authors` is honoured;
- acknowledgement is idempotent;
- quiet hours delay the email but never the announcement.

**Playwright:** an admin publishes a centre-wide announcement that every staff member sees, then acknowledges it; a teacher's announcement waits in the approval queue.

---

## 7. Definition of done

**The plan's exit:**
- An admin publishes a centre-wide announcement, and all staff see it.
- The acknowledgement-required flow works.
- A teacher announcement waits for approval when the centre requires it.

**Plus the plan's Definition of done:**
- lint, typecheck and test green;
- `supabase db reset` clean, and `supabase test db` green with A vs B cases for every new table;
- audit assertions;
- no mocks in `apps/web` (stories excepted);
- the preview deploy works;
- seeds updated;
- `docs/PHASE-5-INVENTORY.md` written.

---

## 8. Report

Follow CLAUDE.md §3.9. The Decisions block covers:
- how expiry and pinning order the inbox;
- how quiet hours delay email;
- the minimal superadmin route.

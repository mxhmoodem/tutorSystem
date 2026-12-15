# Phase 9 — Messaging

> **Build prompt for Claude Code.** Run it from the root of the `klasio` monorepo. Generated 11 December 2026 from the development plan (Phase 9) and the data-layer reference v5, both in `../tutorSystem/docs/`.

**Type:** vertical slice, **safeguarding-critical.** The database is the centre of gravity:
- **Flag scanning** is a trigger on insert, below the API, so it can't be bypassed.
- **Messages are immutable.**
- **A pupil never starts a thread.**
- **A thread with a pupil in it is monitored and text-only.**

**It runs in two parts: 9A database and Realtime, 9B web.** Stop and report at the end of 9A.

---

## 1. Read first

1. **`CLAUDE.md`**: §4, §9, §10, §16 (safeguarding and children's data), §17.
2. **The plan:**
   - **Phase 9**;
   - decisions #40 (the class Stream shows posts and announcements in one feed), #43, #65 (immutable messages and post bodies), #69 (`my_staff` extended to threads);
   - these divergence rows: *Student attachments*, *Quiet hours*, *Conversation start*, *Flag lifecycle*, *Message attachments*, *Comms wordlist*, *Class stream*, *Message retention* (`1y \| 3y \| 7y`, never forever), *DSL identity*.
3. **The reference:**
   - Part I §9 Communications: `conversations` (`monitored`, presets), `conversation_participants` (`role_in_convo`, `pinned_at`), `messages` (immutable), `message_flags` (one permanent row per message or post, with `reasons[]`), `flag_rules`;
   - `class_posts` and `class_post_comments` (§2), and the minor-safety invariants;
   - Part II: the cross-cutting invariants (who may start a conversation, quiet hours never block, text-only threads), the *Communications* views, and the matrix rows;
   - Part III: `start_conversation`, `post_to_class`, `resolve_flag`, `my_staff`, and the note that sending is a plain INSERT.
4. **Behavioural spec** (`../tutorSystem/`):
   - `Communications.jsx` (messages, the flag queue, comms settings), `mocks/communications.mock.jsx`;
   - the class Stream tab in `TeacherPages.jsx`;
   - `INVENTORY.md` §4 *Communications*.
   - The prototype computes flags on read, blocks pupils in quiet hours, and lets pupils start DMs. **None of that is ported.**

Where this prompt disagrees with those documents, they win: stop and say so.

---

## 2. Starting state

Confirm in Step 0 that Phases 0–8b are complete:
- `comms_settings`, including `dsl_observer`, `images_enabled`, `message_retention` and the quiet hours;
- announcements;
- the files pipeline (category `comms_attachments`);
- the outbox;
- `my_staff()` covering teachers only.

---

## 3. Scope

### 3.1 Tables (7)

| Table | Notes |
|---|---|
| `conversations` | `direct \| group \| channel`, with an immutable `monitored` stamp |
| `conversation_participants` | |
| `messages` | Immutable |
| `message_flags` | `reasons[]`, `primary_reason`, `rule_ids[]`, `severity`; status `open \| resolved \| dismissed`; targets `message_id` or `class_post_id` |
| `flag_rules` | |
| `class_posts`, `class_post_comments` | Soft delete only; the body is immutable |

### 3.2 RPCs (3), triggers and the `my_staff` extension

**RPCs:**

| RPC | Notes |
|---|---|
| `start_conversation` | **Staff only.** Checked against the preset matrix. Stamps `monitored` for any thread with a pupil, and attaches DSL observers per `dsl_observer` |
| `resolve_flag` | Audited |
| `post_to_class` | Permission from `class_settings` (`students_can_post`) |

**Triggers:**
- **Every UPDATE on `messages` is refused,** and so is any change to a class post's or comment's `body` (#65).
- **Message and class-post INSERT runs the flag scan:** keyword rules, the built-in contact detectors, and out-of-hours. It writes one `message_flags` row carrying **every** reason, then broadcasts over Realtime.
- Attachments are rejected in any thread with a pupil participant (`messages.file_id` must be null).
- Class posts are text-only.
- Updates to `monitored` are rejected, and adding a pupil to a thread stamps it.

**`my_staff()`** now also returns the staff who are **`member`** participants of the pupil's own conversations, never an `observer` (#69).

### 3.3 Views, Realtime, scheduled jobs and email

- **Views:** `v_conversation_list`, `v_unread_counts`.
- **Realtime:** private conversation channels, broadcast from the database and authorised by RLS. Clients authenticate with the in-memory access token (#64).
- **pg_cron:** the message retention sweep, per `comms_settings.message_retention`. Phase 10 extends it to spare anything linked to an open incident.
- **Email:**
  - the **DSL flag alert**, which can't be muted;
  - the message notification, sent by centre defaults until Phase 11's preferences.

### 3.4 Screens

From plan Phase 9 "UI":
- the conversation list, thread view, message composer, and class channels;
- **the class Stream tab:** posts and the class's announcements in one feed, on both the teacher's and the admin's class page (#40). Pupils post only when `students_can_post`, and always read the stream;
- **the DSL flag queue,** showing every reason on a flag;
- comms settings (presets).

**Dashboard cards:** unread messages (every role), and open safeguarding flags (DSL and admin; never changeable from the card).

---

## 4. Sequencing notes

- **Quiet hours never block a send.** They raise an `out_of_hours` reason and delay notification delivery.
- **The notification bell and per-user preferences** arrive in Phase 11. Until then, the DSL alert goes by email (it can't be muted), and the unread badge reads `v_unread_counts`.
- **Incidents** (Phase 10) can be opened from a flag. Leave a clear seam, and don't build incidents here.

---

## 5. Out of scope

Safeguarding incidents and the concern button (Phase 10), the notification bell (Phase 11), pupil-to-pupil threads (never), and message editing (never, #65).

---

## 6. Part 9A — Database and Realtime

**Work order:**
1. migrations with RLS;
2. triggers (the scan, immutability, text-only, `monitored`);
3. RPCs and the `my_staff` extension;
4. views;
5. typegen;
6. seeds: a monitored staff↔pupil thread with a DSL observer, a staff-only thread with an attachment, flags with several reasons, built-in and keyword rules, class posts and comments;
7. Realtime channel authorisation;
8. the retention sweep;
9. tests.

**pgTAP:**
- isolation for all seven tables, including **cross-centre message denial**;
- a message UPDATE is refused for every role, sender included;
- a class post's body can't change;
- `monitored` can't be cleared;
- an attachment in a pupil thread is refused;
- a pupil can't start a conversation;
- **inside a support session, conversations, messages and flags stay invisible;**
- `my_staff()` shows a pupil a staff member in their thread, but never an observer.

**Vitest:**
- **the flag trigger raises every matching reason on one flag,** for a message and for a class post;
- the DSL observer is auto-attached on a staff↔pupil thread;
- the class stream's permissions;
- quiet hours flag but don't block;
- the retention sweep deletes per setting.

**Checkpoint 9A:** reset, pgTAP and Vitest green. Report, then stop.

---

## 7. Part 9B — Web

- **Screens** (§3.4) through `features/messaging/` and `features/class-stream/`, with containers and views.
- **Realtime:** subscriptions handle reconnects.
- **Playwright:**
  - a staff↔pupil conversation has its DSL observer;
  - a flagged message appears in the DSL queue with all its reasons;
  - a class stream post reaches enrolled pupils and is scanned the same way.

---

## 8. Definition of done

**The plan's exit:**
- A staff↔student conversation has its DSL observer.
- A flagged message appears in the DSL queue with all its reasons.
- A class stream post reaches enrolled students and is scanned the same way.
- A cross-centre read returns empty.

**Plus the plan's Definition of done:**
- lint, typecheck and test green;
- reset and pgTAP green;
- audit assertions;
- no mocks in `apps/web` (stories excepted);
- the preview deploy works;
- seeds updated;
- `docs/PHASE-9-INVENTORY.md` written.

---

## 9. Report (at each checkpoint)

Follow CLAUDE.md §3.9. The Decisions block covers:
- the contact-detector patterns;
- how severity is ranked;
- Realtime channel naming and authorisation.

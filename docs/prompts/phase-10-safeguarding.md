# Phase 10 — Safeguarding incidents

> **Build prompt for Claude Code.** Run it from the root of the `klasio` monorepo. Generated 11 December 2026 from the development plan (Phase 10) and the data-layer reference v5, both in `../tutorSystem/docs/`.

**Type:** vertical slice, **safeguarding-critical.** All Aces is a safeguarding **record**, not only message monitoring:
- **Any member of staff** can raise a concern from any screen.
- The chronology is **append-only**.
- **Every read is audited.**
- **A concern about a DSL or the account owner never reaches its subject.**

**It runs in two parts: 10A database and logic, 10B web.** Stop and report at the end of 10A.

---

## 1. Read first

1. **`CLAUDE.md`**: §4 (safeguarding is architecture), §9 (audited reads), §11 (step-up re-authentication to open a safeguarding record; a shorter session for safeguarding access), §16 (safeguarding and children's data).
2. **The plan:**
   - **Phase 10**;
   - decisions #24 (solo concern log), #35 (`raise_concern` and incident notes skip the read-only freeze), #43 (safeguarding scope; attendance is not a signal), #66 (audited reads), #67, #68 (allegations contact);
   - these divergence rows: *Raising a concern*, *Concern notification*, *Escalation contacts*.
3. **The reference:**
   - Part I §9: `safeguarding_incidents` (subject, `source`, `restricted`), `safeguarding_incident_notes` (append-only), `safeguarding_escalation_contacts`, and every note after them (raising, restricted, the owner case, the pupil chronology, attendance, solo);
   - `accounts.allegations_contact_profile_id` (§1);
   - `file_links` entity type `incident`, and the `safeguarding` file category (tombstoned);
   - Part II: the matrix rows (**no direct SELECT**), and the *Safeguarding (Phase 10)* note;
   - Part III: `raise_concern`, `log_safeguarding_incident`, `add_incident_note`, `resolve_incident`, `set_allegations_contact`, and the **Audited reads** table.
4. **Behavioural spec** (`../tutorSystem/`):
   - the safeguarding parts of `Communications.jsx`;
   - the header concern button (`shared.jsx` and `index.html`);
   - the Safeguarding tab on the student profile (`AdminPages.jsx`);
   - the solo concern log (`Solo.jsx`).
   - The prototype keeps the chronology inline and matches pupils by name. **Follow the reference.**

Where this prompt disagrees with those documents, they win: stop and say so.

---

## 2. Starting state

Confirm in Step 0 that Phases 0–9 are complete:
- message flags exist, with a seam for opening an incident;
- the retention sweep is running;
- the outbox is running.

---

## 3. Scope

### 3.1 Tables (3) and one column

| Item | Notes |
|---|---|
| `safeguarding_incidents` | Subject is `student_id` **or** `about_profile_id`. `source` is `staff_concern \| flag_escalation \| dsl_opened`; `restricted` is automatic |
| `safeguarding_incident_notes` | Append-only: UPDATE and DELETE denied for every role |
| `safeguarding_escalation_contacts` | Edited by a DSL or a centre admin |
| `accounts.allegations_contact_profile_id` | Added by `ALTER`. CHECK: never the owner. No direct UPDATE grant |

**`safeguarding_incidents` and `safeguarding_incident_notes` have no SELECT policy for any role.** Reads go only through the audited RPCs.

### 3.2 RPCs (8)

All audited.

| RPC | Notes |
|---|---|
| `raise_concern` | **Any** staff member, from any context. Stamps `source = 'staff_concern'`. Sets `restricted` when the subject holds a `dsl_role` or is the account owner. Notifies the DSLs, or for a restricted concern the owner (about a DSL) or the allegations contact (about the owner). Skips the read-only freeze |
| `log_safeguarding_incident` | |
| `add_incident_note` | Append-only. Skips the read-only freeze |
| `resolve_incident` | |
| `set_allegations_contact` | The account owner only. The contact must be a staff member on the account; the replaced contact is notified |
| `list_incidents`, `open_incident`, `student_chronology` | The **audited reads** (#66). Each applies the matrix rules and writes one `audit_log` row: the reader, the time, the record ids. **Never the contents** |

### 3.3 Retention

Extend Phase 9's retention sweep so that messages and class posts linked to an open incident are never swept.

### 3.4 Security around reads

- **Step-up re-authentication** (CLAUDE.md §11): opening a safeguarding record, through `open_incident` and `student_chronology`, requires a recent second factor.
  - Enforce it where the read happens, for example by checking the session's `amr` / authentication time inside the RPC.
  - Record the mechanism and the window in Decisions.
- Sessions holding safeguarding access get the **shorter** idle and absolute timeouts.

### 3.5 Screens

From plan Phase 10 "UI":
- **the concern-raise button in the app chrome,** for every staff member on every screen, with the pupil or colleague pre-filled from context. It is never inside the Safeguarding page;
- **"concerns I raised":** status only;
- **the DSL incident log and timeline,** the resolve flow, and the escalation contacts shown beside the log;
- **a Safeguarding tab on the student profile,** for DSLs and centre admins only (#43). A teacher's view of the profile never shows that concerns exist;
- **the owner's allegations-contact setting** in Safeguarding settings, prompting while none is named (#68);
- **solo accounts:** the concern log is private to the tutor, with escalation contacts, on every plan.

---

## 4. Sequencing notes

- **The bell arrives in Phase 11.** Until then, "new concerns in the DSL's notification bell" goes by email through the outbox, and that email can't be muted. Phase 11 adds the bell item.
- **Attendance patterns are never a signal** (#43). Nothing here reads attendance or `v_student_risk`.

---

## 5. Out of scope

- A cross-centre handover of a pupil's record. It isn't designed yet: raise it, don't build it.
- The notification bell (Phase 11).
- The support-session console (Phase 14).

---

## 6. Part 10A — Database and logic

**Work order:**
1. migrations with RLS;
2. the `accounts` `ALTER` and column privilege;
3. RPCs and the audited reads;
4. the retention-sweep extension;
5. typegen;
6. seeds: a concern about a pupil with notes, a concern raised from a flag, a restricted concern about a DSL, a concern about the owner with an allegations contact named, escalation contacts;
7. tests.

**pgTAP:**
- isolation for all three tables;
- a **direct SELECT returns nothing for every role;**
- notes: UPDATE and DELETE denied for every role;
- every RPC asserts its audit row, **and every audited read asserts one, without contents**;
- a support session can't read incidents.

**Vitest:**
- **Raiser visibility:** a teacher who raised a concern reads their own row's status, and **can't** read its notes, another teacher's concern, or anything else in the log.
- **Restricted:**
  - a concern about a DSL is invisible to every DSL, the subject included, and readable only by the owner;
  - a DSL listing the log doesn't see it and **can't infer it by counting**.
- **The owner case:**
  - readable by the allegations contact only, never by the owner or a DSL;
  - with no contact named, it falls back to the raiser's status and the escalation contacts;
  - changing the contact is audited, and the owner can't name themselves.
- `raise_concern` and notes go through under read-only.
- The retention sweep keeps messages linked to an incident.
- No attendance pattern ever creates an incident or a queue item.
- Step-up is enforced on open.

**Checkpoint 10A:** reset, pgTAP and Vitest green. Report, then stop.

---

## 7. Part 10B — Web

- **Screens** (§3.5) through `features/safeguarding/`.
- **The concern button** is a chrome composite, not a page.
- **Playwright:** a teacher with no safeguarding role raises a concern **in two clicks from a class screen**; the DSL sees it; the teacher can show they reported it but can't open its notes.

---

## 8. Definition of done

**The plan's exit:**
- A teacher with no safeguarding role raises a concern in two clicks, and the DSL sees it immediately.
- The teacher can show they reported it but can't read the notes.
- A concern about the DSL never appears in that DSL's log, and one about the owner reaches only the allegations contact.
- Notes are append-only, and a delete is denied at DB level.
- Every read leaves an audit row.

**Plus the plan's Definition of done:**
- lint, typecheck and test green;
- reset and pgTAP green;
- audit assertions;
- no mocks in `apps/web` (stories excepted);
- the preview deploy works;
- seeds updated;
- `docs/PHASE-10-INVENTORY.md` written.

---

## 9. Report (at each checkpoint)

Follow CLAUDE.md §3.9. The Decisions block covers:
- the step-up mechanism and window;
- the safeguarding session timeouts;
- how restricted rows are hidden from counts.

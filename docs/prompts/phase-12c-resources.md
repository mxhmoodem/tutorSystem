# Phase 12c — Resources (Materials library)

> **Build prompt for Claude Code.** Run it from the root of the `klasio` monorepo. Generated 11 December 2026 from the development plan (Phase 12c) and the data-layer reference v5, both in `../tutorSystem/docs/`.

**Type:** vertical slice, teacher working tools. It depends on Phase 2 (files) and Phase 12b (lessons).
- The library is centre-scoped.
- **A pupil never browses it.** They reach a file only through a `student_visible` link.
- **Seeing** a resource and **opening** it are different permissions, both decided by one helper, `resource_can_open()`.

---

## 1. Read first

1. **`CLAUDE.md`**: §9, §14 (signed downloads), §12.
2. **The plan:**
   - **Phase 12c**;
   - decisions #42 (centre documents), #48 (versions and personal folders), #60 (a pupil enrolled in a class a lesson is planned for can view its student-visible links);
   - the divergence row *Resource centre scope*.
3. **The reference:**
   - Part I §12 Resources: every table, the visibility matrix (see vs open), centre documents (`owner_kind`), versions, folders, links, usage and the access log;
   - Part II: `resource_can_open()` and the matrix rows;
   - Part III: the *Resources* RPC rows, and `POST /v1/files/:id/sign-download` (it now also checks `resource_can_open`).
4. **Behavioural spec** (`../tutorSystem/`):
   - `Resources.jsx` (library, detail drawer, `AttachResourcesPanel`, offboarding);
   - `mocks/resources.mock.jsx`;
   - `INVENTORY.md` §4 *Resources (Materials library)*.

Where this prompt disagrees with those documents, they win: stop and say so.

---

## 2. Starting state

Confirm in Step 0 that Phases 0–12b are complete: the files pipeline and signed downloads, lessons and planned lessons, and the homework builder.

---

## 3. Scope

### 3.1 Tables (9) and helper

| Table | Notes |
|---|---|
| `resources` | `centre_id` NOT NULL; `owner_kind` (`centre` for centre documents) |
| `resource_versions` | Replacing a file keeps history |
| `resource_folders`, `resource_folder_items` | Readable by their owner only. Filing never changes who can open a file |
| `resource_shares` | |
| `resource_access_requests` | One pending request per person per resource |
| `resource_links` | Contexts include `lesson` and homework; `student_visible`, `visible_from` |
| `resource_usage_events` | |
| `resource_access_log` | Append-only |

**Helper:** `resource_can_open()`, in the `private` schema. Policies and `sign-download` share it.

### 3.2 RPCs (11)

| RPC | Notes |
|---|---|
| `share_resource`, `unshare_resource` | |
| `request_access` | |
| `decide_access_request` | Audited. Approval creates the share atomically |
| `attach_resource` | Creates the link **and** the usage event |
| `detach_resource` | The usage event stays |
| `update_resource_link` | |
| `replace_resource_file` | |
| `restore_resource_version` | Adds a version; never rewrites |
| `admin_open_resource` | Audited; writes `resource_access_log` |
| `release_restricted_to_centre` | Offboarding; audited |

### 3.3 Views (2)

`v_resource_usage_count`, `v_resource_recent`.

### 3.4 Screens

From plan Phase 12c "UI":
- **the Materials library** (teacher and admin): list or grid, facets, the detail drawer, share, request, approve. Admins can **publish as the centre** (#42);
- **the attach-resources panel** on the lesson (so every class it's planned for shares it) and in the homework builder;
- **versions** in the detail drawer: replace with a "what changed" note; restore;
- **My folders** in the rail (#48);
- **staff offboarding release.**

**Pupil session view:** it now lists the lesson's student-visible files.

---

## 4. Out of scope

Pupil browsing (never), and per-teacher sharing outside the centre (never).

---

## 5. Work order and tests

**Work order:**
1. migrations with RLS;
2. the helper;
3. RPCs;
4. extend `sign-download` with `resource_can_open`;
5. views;
6. typegen;
7. seeds: resources at every visibility, an on-request worksheet with a pending request, a centre document, a resource with several versions, links to a lesson and a homework, a mark scheme hidden until after the deadline;
8. tests;
9. UI.

**pgTAP:**
- isolation for all nine tables;
- **the visibility matrix:** creator / other staff / admin / student × centre / on_request / private, for both **see** and **open**;
- folders are readable by their owner only;
- `owner_kind = 'centre'` can be inserted by a centre admin only, is always centre-wide, and never appears in offboarding;
- the library lists only the active centre's rows;
- the admin override writes `resource_access_log`.

**Vitest:**
- approval creates the share atomically;
- the approver falls to an admin when the creator has been deactivated;
- a student sees a resource only through a `student_visible` link after `visible_from`;
- mark schemes default to hidden from students;
- detach keeps the usage event;
- **`sign-download` refuses when `resource_can_open` is false**;
- replacing a file keeps every earlier version, links resolve to the current one and report "updated since attached", and restore adds a version;
- **from Phase 12b:** a pupil reads a lesson's student-visible files only when it's planned for a class they're in.

**Playwright:** a teacher uploads an on-request worksheet; a colleague requests it and is approved; it's attached to a lesson and to a homework; replacing it shows "updated since attached" on both.

---

## 6. Definition of done

**The plan's exit:**
- A teacher uploads an on-request worksheet, and a colleague requests it and is approved.
- It's attached to a lesson and a homework, with a mark scheme hidden until after the deadline.
- "Used in N places" reflects the links.
- Replacing the worksheet shows "updated since attached" on both.

**Plus the plan's Definition of done:**
- lint, typecheck and test green;
- reset and pgTAP green;
- audit assertions;
- no mocks in `apps/web` (stories excepted);
- the preview deploy works;
- seeds updated;
- `docs/PHASE-12C-INVENTORY.md` written.

---

## 7. Report

Follow CLAUDE.md §3.9. The Decisions block covers the approver fallback order, and how "updated since attached" is derived.

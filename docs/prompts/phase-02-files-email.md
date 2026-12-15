# Phase 2 — Files + email infrastructure

> **Build prompt for Claude Code.** Run it from the root of the `klasio` monorepo. Generated 11 December 2026 from the development plan (Phase 2) and the data-layer reference v5, both in `../tutorSystem/docs/`.

**Type:** vertical slice, infrastructure. Every later slice that stores a file or sends an email goes through what this phase builds. **Credentials never reach the client, and nothing calls Resend except the outbox worker.**

---

## 1. Read first

1. **`CLAUDE.md`**: §9 (database), §10 (API), §14 (files and uploads), §15 (secrets), §16 (safeguarding), §17 (data protection).
2. **The plan:** **Phase 2**; decisions #7 (email), #9 (R2), #14 (Postgres owns queues), #25 (`plan_limit`), #82 (malware scanning); the Definition of done.
3. **The reference:**
   - Part I §10 Files & storage: `files` and its **category → retention matrix**, `file_links`, `storage_rollups`, `storage_reconciliations`, and the notes between them.
   - Part I §11: `email_outbox`, `email_suppressions`, `processed_events`.
   - `profiles.avatar_file_id`; Conventions (the `accounts` → `profiles` → `files` foreign-key cycle).
   - Part II: the matrix rows for every table above.
   - Part III: *Files (R2)*, *Email worker* (`POST /v1/webhooks/resend`), and the server-rendered vs browser-print note.
4. **The runbook:** decision 17 (malware scanning); B1 (R2: EU-jurisdiction buckets, CORS, one token per bucket), B4 (the `worker` and `scanner` services), C2 (Resend: sending domain, senders, webhooks, the local mail catcher), D4 (variables).
5. **Behavioural spec:**
   - `../tutorSystem/Storage.jsx` (`StorageAdminPanel`, the account-level `storage` route) and `INVENTORY.md` §4 *Storage*.
   - The plan's divergence row "Storage categories and R2 config": the prototype's per-account R2 settings panel is **not** built. R2 is platform infrastructure.

Where this prompt disagrees with those documents, they win: stop and say so.

---

## 2. Starting state

Confirm in Step 0 that Phase 1 is complete, including:
- the `enqueueEmail()` stub in `apps/api/src/services/email.ts`;
- the streamed (unstored) claim-slip PDF from `POST /v1/student-claims/batches/:id/slips`.

This phase replaces both.

---

## 3. Scope

### 3.1 Tables (7) and one column

| Group | Tables |
|---|---|
| Files | `files`, `file_links`, `storage_rollups`, `storage_reconciliations` |
| Email | `email_outbox`, `email_suppressions` |
| Webhooks | `processed_events` |

- **`profiles.avatar_file_id`** is added here by `ALTER`. It closes the `accounts` → `profiles` → `files` → `accounts` foreign-key cycle at the end of the slice.
- **Who may write:**
  - `files` INSERT is **service-role only**: the `sign-upload` endpoint, after its permission and quota checks.
  - `email_outbox`, `email_suppressions` and `processed_events` are service-role only; no interactive role reads them.
- **Triggers:** the `storage_rollups` rollup on confirm and delete.

### 3.2 Endpoints (5)

The rows in reference Part III:
- `POST /v1/files/sign-upload`
- `POST /v1/files/:id/confirm`
- `POST /v1/files/:id/sign-download`
- `DELETE /v1/files/:id`
- `POST /v1/webhooks/resend`

**Upload rules (CLAUDE.md §14):**
- Object keys are generated server-side. The filename is metadata only.
- The pooled quota is checked **before** signing, using `plan_limit(account, 'storage_bytes')` and `accounts.storage_policy` (pooled or split).
- The size limit is enforced at the proxy and in the app.
- `confirm` verifies the stored object, by magic bytes against the category's allowlist. It strips EXIF (including GPS) from images, rejects SVGs or sanitises them, and rejects decompression bombs.
- Downloads are short-lived presigned URLs served with `Content-Disposition: attachment`.

**Malware scanning (decision #82):**
- After the object checks, `confirm` sets `scanning` and hands the object to the private **ClamAV `scanner`** service (`SCANNER_URL`, Railway's private network only).
- A clean file becomes `confirmed`, with `scanned_at` set.
- A flagged file becomes `quarantined`, is **never** signed for download, and its uploader and the centre admins are told.
- `sign-download` serves `confirmed` files only.
- Add `SCANNER_URL` to the API env schema (required outside development) and to `.env.example`.
- Locally, run ClamAV in Docker beside the Supabase stack.

**Retention (the reference's matrix):**
- `DELETE` refuses the `archive` and `locked` categories.
- `safeguarding` files are tombstoned, never removed from R2 by a user action.

**Resend webhook:**
- Verify the signature on the **raw body**, then check the timestamp against replay.
- Check `processed_events` first, so a replay is harmless.
- Update the outbox and suppressions.

### 3.3 Worker (a Railway `worker` service: same repo, its own start command, no domain)

**Outbox loop:**
- Every 30 seconds it claims rows with `FOR UPDATE SKIP LOCKED`.
- It renders React Email templates and sends through the Resend API with an idempotency key.
- It retries with backoff.
- Suppressed recipients are skipped **at enqueue**.

**Nightly storage reconciliation:**
- List the R2 bucket, compare it with `files`, and write one `storage_reconciliations` row.
- Objects with no `files` row are orphaned: reviewed, then swept. Confirmed rows with no object are missing, which raises an alarm.

### 3.4 Email templates (React Email)

- **Templates:** staff invitation, owner welcome, guardian approval magic link.
- **Senders** (runbook C2): `no-reply@send.klasio.com`, Reply-To `support@klasio.com`.
- **Locally,** email goes to the Supabase mail catcher. Resend is never used locally.

### 3.5 Replacing Phase 1's temporary arrangements

- **`enqueueEmail()`** now inserts into `email_outbox`.
  - Remove its development-only console logging and its "refuse outside development" branch.
  - Remove the development-only **Copy invite link** from the People & invites tracker.
- **Claim slips:** `POST /v1/student-claims/batches/:id/slips` now stores the rendered PDF through the files pipeline (category `claim_slips`), so a batch can be reprinted from storage.

### 3.6 Screens

**Storage, an account-level route** (not a Settings tab):
- usage by category;
- pooled vs split;
- the guarded delete, which refuses archive and locked categories with the reason shown;
- a sidebar usage meter.

Build only the primitives this needs (#75), each to the inventory's §6 checklist.

---

## 4. Sequencing notes and open points

- **The owner console's top-level Storage page** (platform total, cost against MRR, growth, the reconciliation gap) is Phase 14. This phase writes the `storage_reconciliations` data it reads.
- **No caller uploads yet.** Homework submissions (Phase 8), message attachments (Phase 9) and resources (Phase 12c) arrive later. Test with categories and fixtures, not with new screens.

---

## 5. Out of scope

Storage add-ons (Phase 13), resources (12c), the owner console (14), avatar upload screens (the column only), and any per-account R2 configuration (never built).

---

## 6. Work order

Follow the vertical-slice order (CLAUDE.md §3):
1. migrations with their RLS in the same file;
2. triggers;
3. typegen;
4. seeds: files in each category, including a retention-locked one, and a suppressed address;
5. the API: R2 client, endpoints, webhook;
6. the worker;
7. tests;
8. UI.

---

## 7. Tests

**pgTAP:**
- isolation for all seven tables (files visible only within their centre, and per the matrix);
- `files` INSERT refused for every interactive role;
- the three email and webhook tables refused for every interactive role, superadmin included;
- safeguarding files never visible inside a support session.

**Vitest:**
- every endpoint: auth missing or invalid, the validation-failure shape, the happy path, a tenant mismatch;
- the quota is enforced, pooled and split;
- delete is refused for `archive` and `locked`;
- magic bytes are checked against the category;
- **the EICAR test file is quarantined and never signed for download, while a clean file is confirmed;**
- EXIF is stripped;
- a webhook with a bad signature is rejected, and a replay is idempotent;
- the suppression list is checked at enqueue;
- the worker retries with backoff and never double-sends;
- reconciliation reports an object with no `files` row as **orphaned**, and a confirmed row with no object as **missing**.

**Playwright:** an upload/download round trip, against the local stack and the `klasio-dev` bucket.

---

## 8. Definition of done

**The plan's exit:**
- A file upload/download round trip works.
- An invitation email lands (in the local mail catcher).
- The outbox worker processes queued rows.
- A locked-category delete is refused.

**Plus the plan's Definition of done:**
- lint, typecheck and test green;
- `supabase db reset` clean, and `supabase test db` green with A vs B cases for every new table;
- no mocks in `apps/web` (stories excepted);
- the preview deploy works against real data;
- seeds updated;
- `docs/PHASE-2-INVENTORY.md` written.

---

## 9. Report

Follow CLAUDE.md §3.9. The Decisions block covers:
- new dependencies: the S3 client for R2, React Email, the Resend SDK, the magic-byte and image libraries;
- the retry and backoff schedule;
- how the API calls ClamAV: protocol, timeouts, and what happens when the scanner is down (files stay in `scanning` and are never auto-confirmed).

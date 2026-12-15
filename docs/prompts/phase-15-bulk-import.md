# Phase 15 — Bulk import/export

> **Build prompt for Claude Code.** Run it from the root of the `klasio` monorepo. Generated 11 December 2026 from the development plan (Phase 15) and the data-layer reference v5, both in `../tutorSystem/docs/`.

**Type:** vertical slice. Large imports run as async jobs on the **one** `jobs` table, so the UI polls one endpoint for every import and export. **This phase adds no new table.**

---

## 1. Read first

1. **`CLAUDE.md`**: §10 (validation, size limits, timeouts, multi-step state checked server-side), §12.
2. **The plan:** **Phase 15**; decision #25 (`plan_limit(max_students)`).
3. **The reference:**
   - `jobs` (§11), and the `exports` file category;
   - Phase 1's provisioning tables: `student_claims`, `student_claim_batches` (`source = csv`), `import_drafts`;
   - Part III: `POST /v1/students/import`, `GET /v1/jobs/:id`, and `POST /v1/invoices/import` (Phase 7).
4. **Behavioural spec** (`../tutorSystem/`): the CSV provisioning in `Onboarding.jsx`, and the reconciliation import in `Invoices.jsx`.

Where this prompt disagrees with those documents, they win: stop and say so.

---

## 2. Starting state

Confirm in Step 0 that Phases 0–14 are complete:
- `jobs` and its worker runner exist (Phase 14);
- the "import job finished" template exists;
- the synchronous CSV paste provisioning (Phase 1) works;
- the synchronous invoice import (Phase 7) works.

---

## 3. Scope

### 3.1 Jobs

Extend `jobs` with the **`student_import`** and **`invoice_import`** kinds. Each has progress, `row_errors`, and a result file.

`data_requests` keeps the statutory DSAR clock (Phase 14). A SAR job points back at its `data_requests` row, so the UI polls one endpoint for imports and exports alike, rather than two.

### 3.2 Endpoints

| Endpoint | Notes |
|---|---|
| `POST /v1/students/import` | Validated async CSV import that returns a job id. It goes through **the same provisioning path as Phase 1** (claims in a `student_claim_batches` run, `source = csv`). **Never a second student-creation path** |
| `GET /v1/jobs/:id` | Already exists. It now serves both import kinds |
| `POST /v1/invoices/import` | Phase 7's synchronous import moves onto the `invoice_import` job kind for files above the Phase 7 size cap |

### 3.3 Screens

- the **import wizard:** CSV upload, validation preview, confirm;
- **job status polling,** with the error rows downloadable.

---

## 4. Out of scope

Exports, which are Phase 12 (analytics) and Phase 14 (SAR). No new tables.

---

## 5. Work order and tests

**Work order:**
1. the job kinds;
2. the endpoint;
3. the worker handlers;
4. tests;
5. UI.

**Vitest:**
- duplicate detection;
- validation error rows surface in the job result;
- **tenant scope is enforced on every imported row**, so a cross-tenant import is denied;
- the import respects `plan_limit(max_students)` mid-file;
- a job is idempotent on retry;
- file size and row caps.

**pgTAP:** job rows are readable only by their own account's admins.

**Playwright:** an admin imports 50 students from a CSV, sees the validation errors listed, and the successful rows are created.

---

## 6. Definition of done

**The plan's exit:**
- An admin imports 50 students from a CSV.
- Validation errors are listed.
- The successful rows are created.
- A cross-tenant import is denied.

**Plus the plan's Definition of done:**
- lint, typecheck and test green;
- reset and pgTAP green;
- no mocks in `apps/web` (stories excepted);
- the preview deploy works;
- seeds updated;
- `docs/PHASE-15-INVENTORY.md` written.

---

## 7. Report

Follow CLAUDE.md §3.9. The Decisions block covers the row and file caps, and the duplicate-match rules.

# Phase 12 — Analytics Exports

> **Build prompt for Claude Code.** Run it from the root of the `klasio` monorepo. Generated 11 December 2026 from the development plan (Phase 12) and the data-layer reference v5, both in `../tutorSystem/docs/`.

**Type:** vertical slice. **Analytics** is the admin-only home for generated exports (#41): progress, attendance, homework, reporting activity, and the Financial Overview.
- Every figure comes from a view.
- **There is no second financial source:** the Financial Overview reads the invoice ledger.
- This was once called "Reports". The name belongs to the student-report product, so the endpoint is `/v1/exports/:key`, never `/v1/reports/*`.

---

## 1. Read first

1. **`CLAUDE.md`**: §8 (the UI computes no metric), §10 (CSV injection, pagination caps), §17.
2. **The plan:** **Phase 12**; decisions #41 (Reports vs Analytics), #49 (analytics is a lens); the open ruling on **charts**.
3. **The reference:**
   - Part II: the *Analytics exports (Phase 12)* views, plus `v_student_progress` (Phase 6);
   - Part I §11: `data_requests` (the SAR and erasure lifecycle, statutory `due_at`) and its matrix row;
   - Part III: `GET /v1/exports/:key`, and the server-rendered vs browser-print note. The centre analytics report is **browser print**.
4. **Behavioural spec** (`../tutorSystem/`): the admin `analytics` page (`INVENTORY.md` §2 *Admin* and §4), and the Financial Overview.

Where this prompt disagrees with those documents, they win: stop and say so.

---

## 2. Starting state

Confirm in Step 0 that Phases 0–11 are complete. Attendance, results, timesheets and invoices all have data and views.

---

## 3. Scope

### 3.1 Table (1)

**`data_requests`**, with its RLS. **Only the table is built here.** The workflows that write it are Phase 14's:
- the pupil's `request_my_data()`;
- `update_data_request`;
- the DSAR queue;
- `POST /v1/privacy/sar-export` and `/v1/privacy/erasure`.

### 3.2 Views (5)

`v_attendance_report`, `v_results_report`, `v_timesheet_report`, `v_invoice_report`, and `v_student_progress` (Phase 6, reused). These are flattened, filterable rows, each `security_invoker`.

### 3.3 Endpoint (1)

**`GET /v1/exports/:key`:**
- CSV, or PDF where the reference says so;
- tenant-checked, admin-only, with a server-enforced row cap;
- CSV cells escaped against formula injection;
- streamed, not stored.

### 3.4 Screens

- **An Analytics nav item** under Operations, **admin-only** (#41);
- the analytics browser, filters, date-range picker and export buttons;
- the centre report, as browser print;
- the **Financial Overview**, reading `v_invoice_report`.

---

## 4. Sequencing notes

- **Charts:** this is a chart-heavy page. If the plan's charts ruling is still open, **stop before building any chart and ask**. Tables, filters and exports can proceed.
- **The SAR bundle and erasure** (Phase 14) build on `data_requests` and the `exports` file category.

---

## 5. Out of scope

- The DSAR workflow (Phase 14).
- Background export jobs (`jobs` doesn't carry analytics exports).
- Anything Analytics shows that has no view. That's a schema change first.

---

## 6. Work order and tests

**Work order:**
1. migrations: `data_requests` with RLS, and the views;
2. typegen;
3. seeds: enough rows that every export is non-empty;
4. the endpoint;
5. tests;
6. UI.

**pgTAP:**
- isolation for `data_requests`;
- each view returns the right rows for each role;
- teachers and pupils get nothing from the financial views.

**Vitest:**
- the export endpoint enforces tenant scope, the row cap, and CSV escaping;
- **the financial analytics reconcile to the invoice ledger** to the penny.

**Playwright:** an admin exports attendance analytics as CSV, and the data matches `attendance_records`.

---

## 7. Definition of done

**The plan's exit:**
- An admin exports attendance analytics as CSV.
- The data matches `attendance_records`.
- No cross-tenant rows appear.

**Plus the plan's Definition of done:**
- lint, typecheck and test green;
- reset and pgTAP green;
- no mocks in `apps/web` (stories excepted);
- the preview deploy works;
- seeds updated;
- `docs/PHASE-12-INVENTORY.md` written.

---

## 8. Report

Follow CLAUDE.md §3.9. The Decisions block covers the export keys, the row cap, and the charts ruling if it was still open.

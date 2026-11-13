# Validation & Acceptance Criteria: Post-Extraction KRA & Invoice Normalization, Bidirectional Matching & Simple Reconciliation Report (Phase 11)

## 1. Verification Strategy & Objectives

This document defines how we verify that **Phase 11: Post-Extraction KRA & Invoice Normalization, Bidirectional Matching & Simple Reconciliation Report** has succeeded and can be merged into `main`, governed by `requirements.md`, `specs/roadmap.md`, `specs/mission.md`, `specs/tech-stack.md`, and `specs/constitution.md`.

Verification spans five core pillars:
1. **Stage 1 Canonical Normalization & Strict Sales/Purchases Isolation**: Proving via automated unit tests that both extracted PDF invoices (`normalizeExtractedInvoices`) and KRA prepopulated Excel/CSV schedules (`normalizeKraExcelRecords`) normalize into identical Excel-ready `NormalizedVatRecord` structures and partition strictly into `sales` and `purchases` buckets (`PartitionedNormalizedData`) without ever cross-matching across directions.
2. **Stage 2 Bidirectional PIN + Invoice Number Matching & 4-Way Classification**: Proving that within each bucket, every KRA record and every extracted invoice is checked bidirectionally on `counterpartyPin` + normalized invoice/CU/trader number (with date + `±1.00 KES` total probable fallback) and classified accurately into **`matched`**, **`amount_mismatch`**, **`missing_in_kra`**, or **`missing_in_invoices`**.
3. **Stage 3 Automatic Post-Validation Execution & Persisted Summary Parity**: Confirming that KRA normalization, bidirectional matching, and `KraReconciliationSummary` generation trigger **automatically right after invoice validation finishes** (and immediately when a KRA Excel workbook is uploaded), persisting `reconciliationSummary` on `projects/{projectId}` and preserving `resolved` issue states in both `MockAccountingService` and `FirebaseAccountingService`.
4. **Calm `Tasks & Issues` Report Presentation & Anti-Slop Compliance**: Confirming the plain-language reconciliation report renders cleanly at the top of `Tasks & Issues` alongside the Phase 10 validation summary lines with zero multi-card KPI clutter, backed by uniform actionable issue rows (`MISMATCH`, `PROBABLE`, `NOT IN KRA`, `MISSING PDF`) and one-click PDF preview.
5. **Automated Test, Type, Lint & Build Gates**: Zero errors across `npm test`, `npx tsc --noEmit`, `npm run lint`, and `npm run build`.

---

## 2. Acceptance Criteria Matrix

| ID | Criterion | Validation Method | Expected Result | Pass/Fail |
|:---|:---|:---|:---|:---|
| **AC-1** | KRA Excel & Extracted PDF Normalization | Unit tests on `normalizeKraExcelRecords` & `normalizeExtractedInvoices` | Standardizes KRA PINs (uppercase, stripped punctuation), CU/trader invoice numbers (leading zeros normalized), ISO `YYYY-MM-DD` dates, negative credit note figures, and KES amounts into `NormalizedVatRecord`. | [ ] |
| **AC-2** | Strict Sales vs. Purchases Separation | Unit test with identical PIN + invoice # placed in `sales` PDF vs. `purchases` KRA sheet | `partitionNormalizedData` keeps `sales` and `purchases` completely isolated; cross-direction records never match each other. | [ ] |
| **AC-3** | Supplier PIN + Invoice/CU Number Bidirectional Matching | Unit tests covering exact `invoiceNo`, `cuInvoiceNo` ↔ `traderInvoiceNo`, and `PIN + date + total (±1 KES)` fallback | Accurately pairs matching PDF invoices and KRA rows while catching Trader vs. CU number formatting differences via fallback probable matching. | [ ] |
| **AC-4** | Accurate 4-Way Transaction Classification | Unit test dataset with 20 matched, 3 missing in KRA, 1 amount mismatch (`> ±1.00 KES`), and 2 missing invoices in KRA | Classifies 100% of records into `matched`, `amount_mismatch`, `missing_in_kra`, and `missing_in_invoices` with exact KES variances recorded on mismatches. | [ ] |
| **AC-5** | Plain-Language Reconciliation Summary Copy | Unit test & `Tasks & Issues` UI inspection | Generates scannable accountant copy—e.g., `"Matched 20 invoices · 3 missing in KRA · 1 amount mismatch · 2 missing invoices but in KRA."`—with accurate Sales and Purchases breakdowns. | [ ] |
| **AC-6** | Automatic Trigger Immediately After Validation | Upload PDFs + KRA Excel workbook to a project and wait for extraction + validation to finish without clicking `Run Reconciliation` | KRA normalization, bidirectional matching, `reconciliationSummary`, and comparison issues populate **automatically** right after validation completes (and when uploading a KRA workbook after PDFs are already validated). | [ ] |
| **AC-7** | Project Summary Persistence & Resolved Status Preservation | Inspect `MonthProject.reconciliationSummary` & toggle an issue to `Resolved`, then re-run reconciliation | `reconciliationSummary` persists on `projects/{projectId}` in both Mock & Firebase modes, and previously `resolved` issues retain their resolved state when re-evaluated. | [ ] |
| **AC-8** | Out-of-the-Box 4-Outcome Mock Seed Coverage | Boot app in Mock mode and open the seeded project's `Tasks & Issues` tab | Seeded project immediately displays both validation summary lines, the KRA reconciliation report, and actionable rows demonstrating `MISMATCH`, `NOT IN KRA`, and `MISSING PDF` (plus `matched` count > 0). | [ ] |
| **AC-9** | Actionable Issue Rows & In-Place PDF Preview | Click `Details` on a `MISMATCH` row and `Preview PDF` on `MISMATCH` / `NOT IN KRA` | Expands tabular KES comparison (`Uploaded PDF` vs. `KRA Prepopulated` vs. `Variance`) and opens `FilePreviewModal` for the linked PDF invoice. | [ ] |
| **AC-10** | Design Constitution & Two-Tab Discipline | Inspect `/clients/[clientId]/months/[monthId]` against `specs/constitution.md` | Preserves strictly two project sub-tabs (`Documents` | `Tasks & Issues`), single primary CTA per tab (`+ New Documents` vs. `Run Reconciliation`), `1px` `#E4E4E7` borders, `tabular-nums`, zero KPI card grids, zero gradients, and zero resting shadows. | [ ] |

---

## 3. Automated Tests & Static Quality Gates

All four automated gates must succeed with zero errors before merging:

### 3.1 Unit Test Suites (Validation + KRA Bidirectional Reconciliation)
```bash
npm test
```
- **Expected Result**: Both `src/lib/validation/__tests__/validation.test.ts` and `src/lib/reconciliation/__tests__/kra-reconciliation.test.ts` pass 100% with 0 failures.

### 3.2 TypeScript Strict Check
```bash
npx tsc --noEmit
```
- **Expected Result**: Zero TypeScript errors across `src/types`, `src/lib/reconciliation`, `src/lib/validation`, `src/lib/services`, `src/components`, and `app/`.

### 3.3 ESLint Verification
```bash
npm run lint
```
- **Expected Result**: Zero ESLint errors.

### 3.4 Next.js 16 Production Build
```bash
npm run build
```
- **Expected Result**: Clean Next.js 16 production build across all routes.

---

## 4. End-to-End Manual Verification Walkthrough

1. **Verify Out-of-the-Box Seeded Reconciliation Report (`Tasks & Issues`)**:
   - Run `npm run dev`, open the seeded project (`/clients/[clientId]/months/[monthId]`), and click **`Tasks & Issues`**.
   - Verify the quiet summary header displays both the Sales/Purchase validation summary lines and the plain-language **KRA Reconciliation** summary line (with Purchases and Sales breakdown counts) without any multi-card dashboard chrome.
   - Verify `MISMATCH`, `NOT IN KRA`, and `MISSING PDF` rows appear cleanly below `SALES ERROR` / `PURCHASE ERROR` tiles, and clicking **`Details`** or **`Preview PDF`** works in one click.
2. **Verify Automatic Execution Right After Validation (Zero Manual Click)**:
   - Create a new project, upload a KRA prepopulated `.xlsx` / `.csv` workbook alongside 2–3 `.pdf` invoices on the **`Documents`** tab, and watch the `{completed}/{total} extracted` indicator finish.
   - Switch to **`Tasks & Issues`** *without* clicking `Run Reconciliation`: confirm both the validation summary and the KRA reconciliation report + discrepancy rows were generated automatically immediately after validation completed.
3. **Verify Uploading KRA Workbook After PDFs Are Already Validated**:
   - Create a project, upload `.pdf` invoices first (let extraction + validation finish), then upload a KRA `.xlsx` / `.csv` schedule.
   - Switch to **`Tasks & Issues`** and confirm the KRA reconciliation report automatically runs and updates `reconciliationSummary` and `issues`.
4. **Verify Manual `Run Reconciliation` & Resolved Persistence**:
   - Mark a `MISMATCH` or `MISSING PDF` row as **`Resolve`**, click **`Run Reconciliation`**, and reload the page.
   - Confirm the resolved status and the reconciliation summary counts remain intact.

---

## 5. Merge Readiness Checklist

- [ ] Branch `feat/kra-reconciliation-report` created and active.
- [ ] Specification authored in `specs/2026-11-11-kra-reconciliation-report/` (`requirements.md`, `plan.md`, `validation.md`).
- [ ] All numbered task groups (1–6) in `plan.md` implemented and checked off.
- [ ] Automated unit tests for Stage 1–3 normalization, strict Sales/Purchases separation, 4-way classification, and plain-language report copy pass (`npm test`).
- [ ] Static & production build gates pass (`npx tsc --noEmit`, `npm run lint`, `npm run build`).
- [ ] All Acceptance Criteria (`AC-1` through `AC-10`) verified and checked off.
- [ ] Phase 11 checkboxes marked complete in `specs/roadmap.md`.

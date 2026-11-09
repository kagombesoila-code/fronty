# Validation & Acceptance Criteria: Project `Tasks & Issues` Tab & 4-Task VAT Reconciliation Pipeline (Phase 9)

## 1. Verification Strategy & Objectives

This document defines the validation criteria required to verify that **Phase 9: Project `Tasks & Issues` Tab & 4-Task VAT Reconciliation Pipeline** satisfies all functional, architectural, and visual restraint requirements in `requirements.md`, `specs/roadmap.md`, `specs/mission.md`, `specs/tech-stack.md`, and `specs/constitution.md`, and is ready to be merged.

Verification covers:
1. **Two-Tab Project Switcher & Single CTA Discipline**: Confirming `/clients/[clientId]/months/[monthId]` provides clean **`Documents`** and **`Tasks & Issues`** sub-tabs, showing **`+ New Documents`** when on `Documents` and **`Run Reconciliation`** when on `Tasks & Issues`.
2. **Manual `Run Reconciliation` Trigger**: Confirming reconciliation runs on demand when the user clicks **`Run Reconciliation`** (without unrequested background auto-runs).
3. **Step 0 Pre-Normalized PDF Mapping & KRA Workbook Parsing**: Confirming already-normalized `ETIMSInvoiceCanonical` payloads on extracted PDFs map cleanly to `NormalizedVatRecord` alongside parsed KRA prepopulated `.xlsx`, `.xlsm`, `.xls`, and `.csv` rows, strictly separated by `sales` vs. `purchases`.
4. **4-Task VAT Reconciliation Engine & Message Quality**: Confirming Task 1 (Validation), Task 2 (Field Discrepancy Matching), Fallback Probable Match (`PIN + date + total ± 1.00 KES`), Task 3 (`missing_in_invoices`), and Task 4 (`missing_in_kra`) raise well-written, self-explanatory issues in the `Tasks & Issues` tab.
5. **Interactive Issue Resolution & Linked Invoice Preview**: Confirming users can preview the linked PDF invoice directly from an issue row and toggle issue status (`open` ↔ `resolved` / `ignored`) with full persistence in both Mock and Firebase modes.

---

## 2. Acceptance Criteria Matrix

| ID | Criterion | Validation Method | Expected Result | Pass/Fail |
|:---|:---|:---|:---|:---|
| **AC-1** | Two-Tab Project Workspace & Single Primary CTA | Open `/clients/[clientId]/months/[monthId]` and toggle between `Documents` and `Tasks & Issues` | `Documents` tab shows `+ New Documents` as the single primary CTA; `Tasks & Issues` tab shows `Run Reconciliation` as the single primary CTA. | [x] |
| **AC-2** | Manual Reconciliation Execution | Click `Run Reconciliation` in the `Tasks & Issues` tab | Pipeline runs on demand, persists raised issues, updates the `Tasks & Issues ({count})` badge, and displays a concise confirmation toast. | [x] |
| **AC-3** | Step 0 Mapping & KRA Excel/CSV Parsing | Run reconciliation on a project containing extracted `.pdf` invoices and a KRA `.xlsx`/`.xlsm`/`.csv` file | Extracted PDF `ETIMSInvoiceCanonical` payloads and KRA spreadsheet rows normalize into `NormalizedVatRecord[]` with strict `sales` vs. `purchases` separation. | [x] |
| **AC-4** | Task 1: Per-Invoice Rule Validation & Clear Messages | Include invoices with invalid PIN format, arithmetic error (`> ±1.00 KES`), or duplicate invoice number | Raises `INVALID` issues in `Tasks & Issues` with clear messages explaining the exact rule failure (e.g., expected PIN format or exact arithmetic variance) without mutating invoice data. | [x] |
| **AC-5** | Task 2: Field-by-Field Discrepancy Matching (`±1.00 KES`) | Compare a PDF invoice and KRA Excel row sharing `direction + PIN + invoiceNo` but differing in VAT/taxable amount by `> 1.00 KES` | Raises a `MISMATCH` issue stating the exact field that differs, the PDF value, the KRA Excel value, and the KES variance. | [x] |
| **AC-6** | Fallback Probable-Match Pass | Include a PDF invoice and KRA row with matching `direction + PIN + invoiceDate + total (±1.00 KES)` but different invoice number formats (e.g., Trader `INV-1049` vs. CU `0110498821`) | Links the pair as a `PROBABLE` match with a clear message explaining that PIN, date, and total match while invoice numbers differ, preventing false missing-record errors. | [x] |
| **AC-7** | Task 3 & Task 4: Missing Records on Either Side | Include a KRA row with no uploaded PDF (`right_only`) and an uploaded PDF absent from KRA (`left_only`) | Raises `MISSING PDF` (`missing_in_invoices`) and `NOT IN KRA` (`missing_in_kra`) issues with clear descriptions of the missing document, counterparty, date, and KES amount. | [x] |
| **AC-8** | Direct PDF Preview & Issue Resolution | Click `Preview PDF` on an issue linked to an uploaded invoice, and click `Resolve` on an issue row | `Preview PDF` opens `FilePreviewModal` for that exact PDF document; `Resolve` marks the issue `"resolved"` and persists the status update. | [x] |
| **AC-9** | Colocated Firestore & Mock Persistence | Inspect `users/{userId}/clients/{clientId}/projects/{projectId}/issues/{issueId}` and local Mock store | Generated issues are persisted under the project's `issues` subcollection and cleaned up when the parent project or client is deleted. | [x] |
| **AC-10** | High-Fidelity Anti-Slop UI Compliance | Inspect the `Tasks & Issues` tab against `specs/constitution.md` | Uniform `1px`-bordered list rows, `tabular-nums` currency formatting, zero multi-card KPI bars, zero gradients, and zero raw JSON dumps. | [x] |

---

## 3. Automated & Static Quality Gates

All static checks and production builds must pass with zero errors before merging:

### 3.1 TypeScript Strict Check
```bash
npx tsc --noEmit
```
- **Expected Result**: Zero TypeScript errors across `src/types`, `src/lib/reconciliation`, `src/lib/services`, and UI components. (Passed)

### 3.2 ESLint Verification
```bash
npm run lint
```
- **Expected Result**: Zero ESLint errors or warnings. (Passed)

### 3.3 Next.js Production Build
```bash
npm run build
```
- **Expected Result**: Clean Next.js 16 production build with all routes compiling cleanly. (Passed)

---

## 4. Manual Verification Walkthrough

1. **Open Nested Project View**:
   - Navigate to a project (`/clients/[clientId]/months/[monthId]`).
   - Verify the two sub-tabs **`Documents`** and **`Tasks & Issues`** appear cleanly below the project header.
   - Confirm that on **`Documents`**, the single primary CTA is **`+ New Documents`**.
2. **Switch to `Tasks & Issues` Tab & Trigger Reconciliation**:
   - Click the **`Tasks & Issues`** sub-tab.
   - Confirm the single primary CTA switches to **`Run Reconciliation`**.
   - Click **`Run Reconciliation`** and verify that issues are raised and displayed in a clean, uniform list.
3. **Inspect Raised Issue Messages Across All 4 Tasks**:
   - Verify each row displays a clear badge (`INVALID`, `MISMATCH`, `PROBABLE`, `MISSING PDF`, `NOT IN KRA`), the invoice/CU number and counterparty name/PIN, and a self-explanatory diagnostic message with KES amounts formatted in `tabular-nums`.
4. **Preview Linked Invoice & Resolve Issue**:
   - Click **`Preview PDF`** on a raised issue that references an uploaded invoice and confirm the PDF preview modal opens immediately.
   - Click **`Resolve`** on an issue row and confirm its status updates and persists across page refreshes.

---

## 5. Merge Readiness Checklist

- [x] Branch `feat/vat-reconciliation-pipeline` created and active.
- [x] Specification files created in `specs/2026-11-09-vat-reconciliation-pipeline/` (`requirements.md`, `plan.md`, `validation.md`).
- [x] All numbered task groups in `plan.md` implemented and checked off.
- [x] Quality gates pass (`npx tsc --noEmit`, `npm run lint`, `npm run build`).
- [x] All Acceptance Criteria (`AC-1` through `AC-10`) verified.

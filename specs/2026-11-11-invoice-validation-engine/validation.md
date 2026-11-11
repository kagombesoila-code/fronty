# Validation & Acceptance Criteria: Invoice Validation Engine in `Tasks & Issues` — Sales eTIMS & Purchase Schemas, Validation Loop & Error List Tiles (Phase 10)

## 1. Verification Strategy & Objectives

This document defines how we know **Phase 10: Invoice Validation Engine in `Tasks & Issues`** has succeeded and is ready to be merged into `main`, governed by `requirements.md`, `specs/roadmap.md`, `specs/mission.md`, `specs/tech-stack.md`, and `specs/constitution.md`.

Verification spans five pillars:
1. **Explicit Schema Accuracy (`sales_etims` vs. `purchase`)**: Proving via automated unit tests that Output VAT rules (Sales eTIMS, including optional B2C Buyer PIN vs. conditional B2B Buyer Name and required CU serial/invoice numbers) and Input VAT claim rules (Purchase invoices, including strictly required Buyer PIN, CU invoice number, and project-anchored 6-month statutory window) enforce exact types and `±1.00 KES` arithmetic tolerances without mutating invoice figures.
2. **Plain-Language Error Formatting**: Confirming every validation failure translates into concise, jargon-free accountant copy with zero regex strings, raw Zod paths, or snake_case field keys.
3. **Automatic Post-Extraction Loop + Manual `Run Reconciliation` Parity**: Confirming PDF invoices validate automatically upon completing extraction (persisting `validationStatus`, `validationResult`, and `validatedAt` onto `documents/{docId}` in both Mock and Firebase modes) and re-validate cleanly whenever **`Run Reconciliation`** is clicked.
4. **Unified `Tasks & Issues` UI & Anti-Slop Compliance**: Confirming the two-tab project workspace (`Documents` | `Tasks & Issues`) remains uncluttered, displays quiet per-category validation summary lines at the top of `Tasks & Issues`, groups multiple failures for a single invoice onto one `SALES ERROR` or `PURCHASE ERROR` tile above KRA discrepancies, and previews the linked PDF in place.
5. **Automated Tests & Build Gates**: Zero errors across unit tests, `npx tsc --noEmit`, `npm run lint`, and `npm run build`.

---

## 2. Acceptance Criteria Matrix

| ID | Criterion | Validation Method | Expected Result | Pass/Fail |
|:---|:---|:---|:---|:---|
| **AC-1** | Sales eTIMS Schema (`sales_etims`) Enforcement | Unit tests & seeded Sales PDFs | Enforces `seller_name`, `seller_pin` (`^[A-Z]\d{9}[A-Z]$`), `cu_invoice_number`, `cu_serial_number`, `trader_invoice_number`, valid non-future `invoice_date`, optional B2C `buyer_pin` + conditional B2B `buyer_name`, optional `qr_url`, `currency`, valid `vat_rate`, credit note sign rules, and `±1.00 KES` arithmetic checks. | [ ] |
| **AC-2** | Purchase Invoice Schema (`purchase`) & 6-Month Window | Unit tests & seeded Purchase PDFs | Enforces supplier `seller_name` & `seller_pin`, mandatory client `buyer_name` & `buyer_pin`, `invoice_number`, `cu_invoice_number`, `invoice_date` within 6 months of project filing period (fallback today) and not in the future, `currency`, `vat_rate`, credit note sign rules, and `±1.00 KES` arithmetic checks. | [ ] |
| **AC-3** | Plain-Language Accountant Error Messages | Inspect `messages.ts` output & UI error tiles | Every failure renders human-readable sentences (e.g., *"Missing eTIMS Control Unit serial number."*, *"Client (Buyer) KRA PIN is missing or invalid — required to claim input VAT."*) with zero regex patterns or raw schema keys. | [ ] |
| **AC-4** | Cross-Invoice Duplicate Detection & Non-Mutation | Unit test with two PDFs sharing `direction + counterparty_pin + normalized_invoice_no` | Flags duplicate invoices cleanly and leaves `FileItem.extractionData` completely unmodified. | [ ] |
| **AC-5** | Auto-Validation After Extraction & Manual Re-Run | Upload a `.pdf` invoice to a project; also click `Run Reconciliation` on `Tasks & Issues` | Validation runs automatically right after extraction finishes (even with no KRA Excel uploaded) and re-evaluates on `Run Reconciliation`. | [ ] |
| **AC-6** | Colocated Persistence in Mock & Firebase Modes | Inspect `FileItem` (`validationStatus`, `validationResult`, `validatedAt`) and project `issues` subcollection | Per-document validation fields persist on `users/{userId}/clients/{clientId}/projects/{projectId}/documents/{docId}` and grouped error issues persist under `issues/{issueId}` in both adapters. | [ ] |
| **AC-7** | Quiet Per-Type Summary Lines in `Tasks & Issues` | Open `/clients/[clientId]/months/[monthId]` → `Tasks & Issues` | Displays concise lines at the top (e.g., *"Validated X sales eTIMS invoices · Y with errors"* and *"Validated X purchase invoices · All passed"*) with zero multi-card KPI dashboards. | [ ] |
| **AC-8** | Grouped Error Tile Per Failed Invoice + Unified KRA List | Inspect an invoice failing 2+ rules inside `Tasks & Issues` | Renders **one** uniform list tile (`SALES ERROR` or `PURCHASE ERROR`) listing all bulleted error messages for that invoice above Tasks 2–4 KRA reconciliation issues (`MISMATCH`, `PROBABLE`, `MISSING PDF`, `NOT IN KRA`). | [ ] |
| **AC-9** | In-Place PDF Preview & Issue Resolve/Reopen | Click `Preview PDF` (`View`) and `Resolve` / `Reopen` on a failed validation tile | Opens `FilePreviewModal` for the exact source PDF invoice and persists `open` ↔ `resolved` state transitions. | [ ] |
| **AC-10** | Two-Tab Workspace & Anti-Slop Design Constitution | Review `/clients/[clientId]/months/[monthId]` against `specs/constitution.md` | Strictly two sub-tabs (`Documents` and `Tasks & Issues`), single primary CTA per tab (`+ New Documents` vs. `Run Reconciliation`), `1px` `#E4E4E7` borders, `tabular-nums`, zero gradients, and zero resting shadows. | [ ] |

---

## 3. Automated Tests & Static Quality Gates

All four automated gates must pass cleanly before merging:

### 3.1 Invoice Validation Engine Unit Tests
```bash
npm test
```
*(or `node --experimental-strip-types --test src/lib/validation/__tests__/validation.test.ts`)*
- **Expected Result**: All test cases covering `sales_etims` rules, `purchase` rules, 6-month project period window calculation, `±1.00 KES` rounding tolerance, credit note negative sign handling, duplicate invoice detection, and plain-language message formatting pass with 0 failures.

### 3.2 TypeScript Strict Check
```bash
npx tsc --noEmit
```
- **Expected Result**: Zero TypeScript errors across `src/types`, `src/lib/validation`, `src/lib/reconciliation`, `src/lib/services`, `src/components`, and `app/`.

### 3.3 ESLint Verification
```bash
npm run lint
```
- **Expected Result**: Zero ESLint errors.

### 3.4 Next.js 16 Production Build
```bash
npm run build
```
- **Expected Result**: Clean Next.js 16 production compilation across all routes.

---

## 4. End-to-End Manual Verification Walkthrough

1. **Inspect Seeded Project Validation Summary & Grouped Error Tiles**:
   - Start the app (`npm run dev`), open the seeded project (`/clients/[clientId]/months/[monthId]`), and switch to **`Tasks & Issues`**.
   - Confirm the top of `Tasks & Issues` displays quiet summary lines for both **sales eTIMS invoices** and **purchase invoices** without any KPI card bloat.
   - Confirm failed invoices appear as single grouped tiles (`SALES ERROR` / `PURCHASE ERROR`) displaying bulleted plain-language reasons rather than duplicate fragmented rows per failed field.
2. **Verify Automatic Validation on PDF Upload (Without KRA Excel)**:
   - Create a fresh project (with no KRA Excel file), upload 1–2 `.pdf` invoices on the **`Documents`** tab, and wait for the `{completed}/{total} extracted` counter to finish.
   - Switch to **`Tasks & Issues`** without clicking `Run Reconciliation` and confirm the validation summary lines and any failed invoice tiles are already populated automatically.
3. **Verify Unified Re-Evaluation on `Run Reconciliation`**:
   - Upload a KRA prepopulated `.xlsx` / `.xlsm` / `.csv` schedule and click **`Run Reconciliation`** on **`Tasks & Issues`**.
   - Confirm per-invoice `SALES ERROR` / `PURCHASE ERROR` tiles and KRA comparison issues (`MISMATCH`, `PROBABLE`, `MISSING PDF`, `NOT IN KRA`) coexist cleanly in the unified list.
4. **Verify PDF Preview & Resolution Persistence**:
   - Click **`Preview PDF`** on a `SALES ERROR` or `PURCHASE ERROR` tile and confirm the corresponding PDF opens immediately in `FilePreviewModal`.
   - Click **`Resolve`** on the tile, refresh the page, and confirm the resolved state persists.

---

## 5. Merge Readiness Checklist

- [ ] Branch `feat/invoice-validation-engine` created and active.
- [ ] Specification files authored in `specs/2026-11-11-invoice-validation-engine/` (`requirements.md`, `plan.md`, `validation.md`).
- [ ] All numbered task groups (1–6) in `plan.md` implemented and checked off.
- [ ] Automated unit tests for `sales_etims` and `purchase` validation schemas pass (`npm test`).
- [ ] Static & build quality gates pass (`npx tsc --noEmit`, `npm run lint`, `npm run build`).
- [ ] All Acceptance Criteria (`AC-1` through `AC-10`) verified and checked off.
- [ ] Phase 10 checkboxes marked complete in `specs/roadmap.md`.

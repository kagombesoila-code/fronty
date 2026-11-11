# Implementation Plan: Invoice Validation Engine in `Tasks & Issues` — Sales eTIMS & Purchase Schemas, Validation Loop & Error List Tiles (Phase 10)

This plan breaks Phase 10 into numbered task groups fulfilling `requirements.md` and guided by `specs/roadmap.md`, `specs/mission.md`, `specs/tech-stack.md`, and `specs/constitution.md`.

---

## Task Group 1: Dependencies & Validation Domain Contracts
- [x] **1.1 Install `zod` Schema Validation Dependency**
  - Add `zod` to `package.json` for declarative runtime type and schema validation of extracted invoice payloads.
- [x] **1.2 Finalize Validation Domain Types (`src/types/validation.ts`, `src/types/file-item.ts`, `src/types/reconciliation.ts`, `src/types/index.ts`)**
  - Verify and export `ValidationInvoiceKind` (`"sales_etims" | "purchase"`), `ValidationStatus`, `ValidationFieldType`, `ValidationFieldSpec`, `FieldValidationFailure`, `InvoiceValidationResult`, `InvoiceValidationCategoryStats`, and `ProjectValidationSummary` in `src/types/validation.ts`.
  - Ensure `FileItem` (`src/types/file-item.ts`) carries `validationStatus`, `validationResult`, and `validatedAt`.
  - Ensure `ReconciliationIssue` (`src/types/reconciliation.ts`) supports `errorMessages?: string[]` and `SALES ERROR` / `PURCHASE ERROR` badges for grouped per-invoice validation error tiles.
  - Re-export all validation types cleanly from `src/types/index.ts`.

---

## Task Group 2: Step 1 — Sales eTIMS & Purchase Validation Schemas & Plain-Language Messages (`src/lib/validation/`)
- [x] **2.1 Create Plain-Language Error Message Formatter (`src/lib/validation/messages.ts`)**
  - Implement accountant-friendly message builders for every validation rule code (`MISSING_FIELD`, `INVALID_KRA_PIN`, `MISSING_BUYER_NAME_B2B`, `INVALID_QR_URL`, `INVALID_DATE`, `FUTURE_DATE`, `EXPIRED_INPUT_VAT_WINDOW`, `INVALID_CURRENCY`, `INVALID_VAT_RATE`, `NEGATIVE_NON_CREDIT_NOTE`, `VAT_ARITHMETIC_MISMATCH`, `TOTAL_ARITHMETIC_MISMATCH`, `DUPLICATE_INVOICE`).
  - Format KES figures cleanly with `tabular-nums`-ready currency formatting (`KES 16,000.00`) and guarantee zero raw regexes, stack traces, or snake_case property keys appear in user-facing copy.
- [x] **2.2 Implement Sales eTIMS & Purchase `zod` Schemas & Field Registries (`src/lib/validation/schemas.ts`)**
  - Export explicit `SALES_ETIMS_FIELD_SPECS: ValidationFieldSpec[]` and `PURCHASE_INVOICE_FIELD_SPECS: ValidationFieldSpec[]` documenting every field, expected type, and requirement rule.
  - Implement `salesEtimsInvoiceSchema` (`zod`) enforcing required Output VAT fields (`seller_name`, `seller_pin`, `cu_invoice_number`, `cu_serial_number`, `trader_invoice_number`, `invoice_date`, `currency`, `vat_rate`, `total_taxable`, `total_tax`, `total_gross`), optional B2C `buyer_pin` / conditional B2B `buyer_name`, optional `qr_url`, credit note sign rules, and `±1.00 KES` arithmetic verification.
  - Implement `purchaseInvoiceSchema` (`zod`) enforcing required Input VAT claim fields (`seller_name`, `seller_pin`, mandatory `buyer_name` & `buyer_pin`, `invoice_number`, `cu_invoice_number`, `invoice_date`, `currency`, `vat_rate`, `total_taxable`, `total_tax`, `total_gross`), project-anchored 6-month Input VAT claim window check (falling back to today's date), credit note sign rules, and `±1.00 KES` arithmetic verification.

---

## Task Group 3: Step 2 — Sequential Validation Loop & Unified Reconciliation Integration
- [x] **3.1 Build Invoice Classifier, Single-Invoice Validator & Sequential Loop (`src/lib/validation/validator.ts` & `src/lib/validation/index.ts`)**
  - Implement `classifyInvoiceKind(file: FileItem, context?: { clientName?: string; clientPin?: string }): ValidationInvoiceKind` comparing `seller_name`/`seller_pin` vs. `buyer_name`/`buyer_pin` against the client identity, with filename fallback (`sales`/`billing`/`output` vs. `purchase`/`vendor`/`supplier`/`expense`).
  - Implement `resolveFilingPeriodAnchorDate(project?: Pick<MonthProject, "year" | "month" | "projectTime" | "periodLabel">): string` to anchor the 6-month Purchase Input VAT claim window to the project period (with today's date as fallback).
  - Implement `validateSingleInvoice` and `runInvoiceValidationLoop(files: FileItem[], options)` to sequentially evaluate every extracted PDF (`extractionStatus === "completed"`), check cross-file duplicates (`direction + counterparty_pin + normalized_invoice_no`), never mutate `extractionData`, and return per-file `InvoiceValidationResult` objects plus `ProjectValidationSummary` (`"Validated X sales eTIMS invoices · Y with errors"` / `"Validated X purchase invoices · All passed"`).
  - Implement `mapFailedValidationsToIssues(failedInvoices: InvoiceValidationResult[], ...)` converting each failed invoice into **one** grouped `ReconciliationIssue` (`taskType: "validation"`, `badge: "SALES ERROR" | "PURCHASE ERROR"`, `errorMessages: string[]`).
- [x] **3.2 Unify Phase 9 Reconciliation Pipeline with Phase 10 Validation Engine (`src/lib/reconciliation/reconcile-vat.ts`)**
  - Update the reconciliation coordinator so Task 1 uses `runInvoiceValidationLoop` + `mapFailedValidationsToIssues` as the single source of truth instead of emitting fragmented per-rule rows from `validateInvoiceRecords`, keeping grouped `SALES ERROR` / `PURCHASE ERROR` tiles cleanly ordered above Tasks 2–4 KRA Excel discrepancies (`MISMATCH`, `PROBABLE`, `MISSING PDF`, `NOT IN KRA`).

---

## Task Group 4: Service Abstraction, Automatic Post-Extraction Trigger & Persistence Parity
- [x] **4.1 Extend `IAccountingService` & `AccountingProvider` (`src/lib/services/accounting-service.ts`, `src/lib/context/accounting-context.tsx`)**
  - Add `validateDocument(fileId: string, clientId: string, monthProjectId: string, userId?: string): Promise<FileItem>` and `validateProjectInvoices(clientId: string, monthProjectId: string, onFileUpdated?: (file: FileItem) => void, userId?: string): Promise<ProjectValidationSummary>` to `IAccountingService` and expose them via `AccountingProvider`.
- [x] **4.2 Wire Colocated Persistence & Auto-Trigger in `FirebaseAccountingService` (`src/lib/services/firebase-accounting-service.ts`)**
  - Persist `validationStatus`, `validationResult`, and `validatedAt` directly on `users/{userId}/clients/{clientId}/projects/{projectId}/documents/{docId}`.
  - Automatically run project invoice validation as PDF extraction finishes in `extractDocument` / `processProjectDocumentExtractions` (syncing validation error tiles in the project's `issues` subcollection while preserving any existing KRA comparison issues or resolved states where appropriate).
  - Re-run `validateProjectInvoices` inside `runProjectReconciliation` alongside Tasks 2–4 KRA workbook comparison.
- [x] **4.3 Wire Mock Persistence & Enrich Realistic Seed Data (`src/lib/services/mock-accounting-service.ts`, `src/lib/mock-data/seed.ts`, `src/lib/services/seed-data.ts`)**
  - Mirror automatic post-extraction validation, `validateDocument`, `validateProjectInvoices`, and `runProjectReconciliation` in `MockAccountingService`.
  - Seed realistic extracted PDFs covering both **Sales eTIMS Invoices** (including valid B2B/B2C sales and a failed sales invoice missing a CU serial number / VAT mismatch) and **Purchase Invoices** (including valid input VAT invoices and a failed purchase invoice missing Buyer PIN or outside the 6-month window) so the summary lines and grouped error tiles work immediately in Mock mode.

---

## Task Group 5: `Tasks & Issues` Quiet Summary Lines & Grouped Error List Tiles UI
- [x] **5.1 Render Quiet Validation Summary Lines & Grouped Error List Tiles (`src/components/files/project-tasks-issues-list.tsx`)**
  - Accept `validationSummary?: ProjectValidationSummary` in `ProjectTasksIssuesList`.
  - At the top of `Tasks & Issues` (whenever at least one extracted PDF has been validated, even if `issues.length === 0` or before KRA reconciliation has run), display concise, scannable validation summary lines adhering strictly to `specs/constitution.md` (zero multi-card KPI grids, zero gradients/shadows):
    - Sales line: e.g., `"Validated 3 sales eTIMS invoices · 1 with errors"` (or `"All passed"`).
    - Purchases line: e.g., `"Validated 4 purchase invoices · All passed"` (or `"1 with errors"`).
  - Style `SALES ERROR` and `PURCHASE ERROR` badges cleanly alongside `MISMATCH`, `PROBABLE`, `MISSING PDF`, and `NOT IN KRA`.
  - When an issue has `errorMessages` (`errorMessages.length > 0`), render a crisp bulleted list of plain-language reasons directly inside the uniform row tile, with a direct **`Preview PDF`** (`View`) button to open `FilePreviewModal` in place and **`Resolve`** / **`Reopen`** toggle support.
- [x] **5.2 Connect Live Validation Summary in Nested Project Page (`app/clients/[clientId]/months/[monthId]/page.tsx`)**
  - Preserve the strict two-tab bar (**`Documents`** | **`Tasks & Issues`**) and single primary CTA rule (`+ New Documents` on `Documents`, `Run Reconciliation` on `Tasks & Issues`).
  - Derive or load `ProjectValidationSummary` from the project's `files` (`validationResult` / `extractionStatus`) so summary counts update live in real time as background PDF extractions and automatic validations complete.

---

## Task Group 6: Automated Unit Tests & Quality Gate Verification
- [x] **6.1 Author Automated Unit Tests for the Invoice Validation Engine (`src/lib/validation/__tests__/validation.test.ts`)**
  - Add a test script (using Node's built-in test runner `node --experimental-strip-types --test` or TypeScript test runner) verifying:
    - Valid `sales_etims` B2B and B2C invoices pass with zero errors.
    - Invalid `sales_etims` invoices catch missing `cu_serial_number`, malformed `seller_pin`, missing `buyer_name` when `buyer_pin` is set, invalid `qr_url`, and arithmetic discrepancies `> ±1.00 KES`.
    - Valid `purchase` invoices within the 6-month filing window pass.
    - Invalid `purchase` invoices catch missing client `buyer_pin`, missing `cu_invoice_number`, dates older than 6 months relative to the project period, future dates, and negative amounts on non-credit-notes.
    - Cross-invoice duplicate detection flags duplicate `direction + counterparty_pin + normalized_invoice_no` pairs with plain-language messages.
- [x] **6.2 Run Static Type, Lint, Unit Test & Production Build Gates**
  - Run unit tests and confirm 100% pass rate.
  - Run `npx tsc --noEmit` and confirm zero TypeScript errors.
  - Run `npm run lint` and confirm zero ESLint errors.
  - Run `npm run build` and confirm clean Next.js 16 production compilation.
  - Check off Phase 10 deliverables in `specs/roadmap.md` once verified.

# Requirements: Invoice Validation Engine in `Tasks & Issues` — Sales eTIMS & Purchase Schemas, Validation Loop & Error List Tiles (Phase 10)

## 1. Context & Background

This specification defines **Phase 10: Invoice Validation Engine in `Tasks & Issues` — Sales eTIMS & Purchase Schemas, Validation Loop & Error List Tiles** on `specs/roadmap.md`, guided by `specs/mission.md`, `specs/tech-stack.md`, and `specs/constitution.md`.

In Phases 8 and 9:
- PDF invoices (`.pdf`) uploaded to a project automatically undergo sequential 1-by-1 extraction via the Kaunty Extraction API (`POST /api/extract`), saving structured `ETIMSInvoiceCanonical` payloads directly onto `users/{userId}/clients/{clientId}/projects/{projectId}/documents/{docId}` under `extractionData`.
- Each project (`/clients/[clientId]/months/[monthId]`) features a clean two-tab workspace (**`Documents`** | **`Tasks & Issues`**), where `Tasks & Issues` runs a 4-Task VAT Reconciliation Pipeline against uploaded KRA prepopulated Excel workbooks (`.xlsx`, `.xlsm`, `.xls`, `.csv`).

However, Phase 9's Task 1 validation (`validateInvoiceRecords` in `src/lib/reconciliation/reconcile-vat.ts`) currently relies on a single generic rule pass over already-flattened `NormalizedVatRecord` objects and emits fragmented, separate `INVALID` rows for every individual failed rule rather than enforcing distinct statutory rules for **Sales eTIMS Invoices** (Output VAT) vs. **Purchase Invoices** (Input VAT claims) or grouping all plain-language reasons cleanly onto a single tile per failed invoice.

Phase 10 introduces a dedicated **Invoice Validation Engine** (`src/lib/validation/`) integrated directly into the existing **`Tasks & Issues`** tab:
1. **Explicit Validation Schemas & Types (`sales_etims` vs. `purchase`)**: Uses `zod` and declarative field registries to enforce exact Output VAT rules on Sales eTIMS invoices and Input VAT deductibility rules (including mandatory Buyer KRA PIN and 6-month statutory claim window) on Purchase invoices, translating every failure into plain, accountant-friendly messages.
2. **Sequential Per-Invoice Validation Loop & Colocated Persistence**: Validates extracted PDF invoices automatically as extraction completes (even before a KRA Excel workbook is uploaded) and re-evaluates during **`Run Reconciliation`**, saving `validationStatus`, `validationResult`, and `validatedAt` directly on the same Firestore document.
3. **Quiet Validation Summary Lines & Grouped Error List Tiles**: Preserves the two-tab project layout (`Documents` | `Tasks & Issues`), displaying quiet per-category summary lines at the top of `Tasks & Issues` (e.g., *"Validated 30 sales eTIMS invoices · 1 with errors"*, *"Validated 18 purchase invoices · All passed"*) and rendering one clean, uniform error list tile (`SALES ERROR` / `PURCHASE ERROR`) per failed invoice with bulleted plain-language reasons above KRA comparison issues.

---

## 2. Key Architectural & Product Decisions (From User Consultation)

### Decision 1: Automatic Post-Extraction Validation + Manual Re-Run & Project-Anchored 6-Month Window
- **Trigger Behavior**: Each PDF invoice is automatically validated as soon as its extraction completes (`extractionStatus === "completed"`), so accountants immediately see validation status lines and any invoice errors in `Tasks & Issues` even before uploading a KRA Excel schedule. Clicking **`Run Reconciliation`** in `Tasks & Issues` re-runs the full sequential validation loop across all extracted PDFs alongside Tasks 2–4 KRA Excel comparison.
- **6-Month Input VAT Claim Window Anchor**: For Purchase invoices (`purchase`), the 6-month statutory Input VAT claim window is anchored to the end of the project's filing period (`MonthProject.year` / `MonthProject.month` or parsed `projectTime`), falling back to today's date when no parseable period is available, while still rejecting any invoice dated in the future relative to today.
- **Invoice Kind Classification**: Invoices are automatically classified as `sales_etims` or `purchase` with zero manual user tagging by matching `seller_name` / `seller_pin` vs. `buyer_name` / `buyer_pin` against the project's `Client` identity, with deterministic filename hint fallback (`sales`, `billing`, `output` vs. `purchase`, `vendor`, `supplier`, `expense`, defaulting to `purchase`).

### Decision 2: `zod` Schema Validation + Single Grouped Tile Per Failed Invoice in Unified `Tasks & Issues`
- **Schema Engine**: Install and use `zod` inside `src/lib/validation/` paired with explicit `ValidationFieldSpec` registries (`SALES_ETIMS_FIELD_SPECS` and `PURCHASE_INVOICE_FIELD_SPECS`) and arithmetic/duplicate checks.
- **Unified Pipeline & Single Grouped Tile**: Replace Phase 9's fragmented `validateInvoiceRecords` pass with the Phase 10 Invoice Validation Engine as the single source of truth for Task 1. Instead of emitting multiple rows when one invoice has 3 errors, each failed invoice produces **one** grouped list tile (`badge: "SALES ERROR"` or `"PURCHASE ERROR"`) containing all of its plain-language bullet messages (`errorMessages: string[]`), rendered cleanly at the top of the unified `Tasks & Issues` list above Tasks 2–4 KRA findings (`MISMATCH`, `PROBABLE`, `MISSING PDF`, `NOT IN KRA`).

### Decision 3: Unit Tests + Realistic Mock Seed Failures + Static & Build Quality Gates
- **Verification Depth**: Ship automated unit tests covering `sales_etims` and `purchase` schema rules (valid B2B/B2C sales, valid purchases, malformed PINs, missing CU numbers, 6-month expired purchases, arithmetic variances `> ±1.00 KES`, credit note sign rules, and cross-file duplicates), update Mock seed data (`src/lib/mock-data/seed.ts` / `src/lib/services/seed-data.ts`) to showcase realistic Sales eTIMS and Purchase validation scenarios out-of-the-box, ensure full Firebase Firestore persistence parity, and pass `npx tsc --noEmit`, `npm run lint`, and `npm run build` with zero errors.

---

## 3. Scope & Objectives

### In-Scope
1. **Validation Domain Types & `zod` Dependency (`src/types/validation.ts`, `src/types/file-item.ts`, `src/types/reconciliation.ts`)**:
   - Add `zod` to `package.json`.
   - Finalize `ValidationInvoiceKind` (`"sales_etims" | "purchase"`), `ValidationStatus` (`"idle" | "validating" | "passed" | "failed" | "skipped"`), `ValidationFieldType`, `ValidationFieldSpec`, `FieldValidationFailure`, `InvoiceValidationResult`, `InvoiceValidationCategoryStats`, and `ProjectValidationSummary`.
   - Extend `FileItem` with `validationStatus`, `validationResult`, and `validatedAt`, and `ReconciliationIssue` with `errorMessages?: string[]`.
2. **Step 1 — Sales eTIMS & Purchase Validation Schemas & Plain-Language Formatter (`src/lib/validation/`)**:
   - **`schemas.ts`**: Explicit field specs and `zod` schemas for `sales_etims` and `purchase` invoices:
     - **Sales eTIMS (`sales_etims`)**: `seller_name` (required `string`), `seller_pin` (required `kra_pin` `^[A-Z]\d{9}[A-Z]$`), `cu_invoice_number` (required `string`), `cu_serial_number` (required `string`), `trader_invoice_number` (required `string`), `invoice_date` (required `iso_date`, not in future), `buyer_pin` (optional `kra_pin` for B2C; validated if present), `buyer_name` (required `string` when `buyer_pin` is provided), `qr_url` (optional valid `url`), `currency` (required 3-letter `currency_code`), `vat_rate` (`"16%" | "8%" | "0%" | "exempt"`), and `total_taxable`, `total_tax`, `total_gross` (`number`, negative strictly for credit notes, `±1.00 KES` arithmetic accuracy).
     - **Purchase (`purchase`)**: `seller_name` (required supplier `string`), `seller_pin` (required `kra_pin`), `buyer_name` (required client `string`), `buyer_pin` (strictly required client `kra_pin` to claim Input VAT), `invoice_number` (required supplier invoice `string`), `cu_invoice_number` (required eTIMS CU `string`), `invoice_date` (required `iso_date`, not in future, and within the 6-month statutory Input VAT claim window anchored to project period / fallback today), `currency` (required `currency_code`), `vat_rate` (`"16%" | "8%" | "0%" | "exempt"`), and `total_taxable`, `total_tax`, `total_gross` (`number`, negative strictly for credit notes, `±1.00 KES` arithmetic accuracy).
   - **`messages.ts`**: Deterministic, jargon-free accountant error messages for every rule code—never exposing raw regex patterns, Zod internals, or snake_case property keys.
3. **Step 2 — Sequential Validation Loop & Colocated Persistence (`src/lib/validation/validator.ts` & Services)**:
   - Implement `classifyInvoiceKind`, `validateSingleInvoice`, `runInvoiceValidationLoop`, and `buildProjectValidationSummary`.
   - Enforce cross-invoice duplicate detection (`direction + counterparty_pin + normalized_invoice_no`) across project PDFs without mutating `extractionData`.
   - Extend `IAccountingService`, `FirebaseAccountingService`, `MockAccountingService`, and `AccountingProvider` with `validateDocument` and `validateProjectInvoices`.
   - Persist `validationStatus`, `validationResult`, and `validatedAt` on `users/{userId}/clients/{clientId}/projects/{projectId}/documents/{docId}` immediately after PDF extraction and during `runProjectReconciliation`, syncing grouped `SALES ERROR` / `PURCHASE ERROR` validation issues in the project's `issues` collection.
4. **Step 3 & 4 — Unified `Tasks & Issues` UI Presentation (`ProjectTasksIssuesList` & Project Workspace Page)**:
   - Keep the strict two-tab project workspace (`Documents` | `Tasks & Issues`) and single primary CTA per tab (`+ New Documents` vs. `Run Reconciliation`).
   - Render quiet, scannable validation summary lines at the top of `Tasks & Issues`:
     - e.g., `"Validated 30 sales eTIMS invoices · 1 with errors"`
     - e.g., `"Validated 18 purchase invoices · All passed"`
   - Render failed invoices as uniform list tiles (`SALES ERROR` / `PURCHASE ERROR`) showing the invoice/file title, bulleted plain-language error messages (`errorMessages`), a direct **`View`** / **`Preview PDF`** button opening `FilePreviewModal`, and **`Resolve`** / **`Reopen`** status actions alongside Tasks 2–4 KRA reconciliation issues.
5. **Automated Unit Tests & Realistic Mock Seeds**:
   - Add automated unit tests for `src/lib/validation/` verifying both `sales_etims` and `purchase` validation schemas, 6-month window anchor logic, arithmetic tolerances, duplicate checks, and plain-language message formatting.
   - Enrich Mock seed documents so both Sales eTIMS and Purchase invoices (passed and failed) are immediately demonstrable.

### Out-of-Scope
- Adding a third project sub-tab (validation lives seamlessly inside `Tasks & Issues`).
- Multi-card KPI summary grids, progress charts, or aggregate tax widgets (prohibited by `specs/constitution.md`).
- Manual user forms to classify PDFs as Sales vs. Purchase or manually edit extracted JSON fields in the UI.
- Silently altering or "auto-fixing" extracted invoice numbers, PINs, or amounts.

---

## 4. Validation Rules & Plain-Language Message Specification

### 4.1 Sales eTIMS Invoice (`sales_etims`) Rules
| Field | Type | Requirement | Plain-Language Error Message |
|:---|:---|:---|:---|
| `seller_name` | `string` | Required | `"Seller name is missing on this sales invoice."` |
| `seller_pin` | `kra_pin` | Required (`^[A-Z]\d{9}[A-Z]$`) | `"Seller KRA PIN is missing or doesn't match the 11-character format (e.g., P051234567A)."` |
| `cu_invoice_number` | `string` | Required | `"Missing eTIMS Control Unit (CU) invoice number."` |
| `cu_serial_number` | `string` | Required | `"Missing eTIMS Control Unit serial number."` |
| `trader_invoice_number` | `string` | Required | `"Trader invoice number is missing."` |
| `invoice_date` | `iso_date` | Required, valid calendar date, not future | `"Invoice date is missing or invalid."` / `"Invoice date is set in the future."` |
| `buyer_pin` | `kra_pin \| null` | Optional (B2C); valid `kra_pin` if present | `"Buyer KRA PIN is not a valid 11-character KRA PIN (e.g., P051234567A)."` |
| `buyer_name` | `string \| null` | Required when `buyer_pin` is present | `"Buyer name is missing for a B2B sale that includes a Buyer KRA PIN."` |
| `qr_url` | `url \| null` | Optional; valid URL when present | `"eTIMS QR verification link is not a valid web URL."` |
| `currency` | `currency_code` | Required 3-letter ISO code | `"Currency code is missing or invalid (expected a 3-letter code such as KES)."` |
| `vat_rate` | `vat_rate` | Required (`16%`, `8%`, `0%`, `exempt`) | `"VAT rate could not be recognized (expected 16%, 8%, 0%, or Exempt)."` |
| `total_taxable` | `number` | Required; negative only for credit notes | `"Taxable amount is missing or invalid."` / `"Negative amounts are only allowed on credit notes."` |
| `total_tax` | `number` | Required; `taxable × rate ≈ tax` (`±1.00 KES`) | `"VAT amount (KES X) does not match {rate} of taxable value (expected KES Y)."` |
| `total_gross` | `number` | Required; `taxable + tax ≈ gross` (`±1.00 KES`) | `"Total invoice amount (KES X) does not equal taxable amount plus VAT (expected KES Y)."` |

### 4.2 Purchase Invoice (`purchase`) Rules
| Field | Type | Requirement | Plain-Language Error Message |
|:---|:---|:---|:---|
| `seller_name` | `string` | Required | `"Supplier name is missing on this purchase invoice."` |
| `seller_pin` | `kra_pin` | Required (`^[A-Z]\d{9}[A-Z]$`) | `"Supplier KRA PIN is missing or invalid (expected 11 characters like P051234567A)."` |
| `buyer_name` | `string` | Required | `"Buyer name is missing — purchase invoices must identify the client."` |
| `buyer_pin` | `kra_pin` | Required (`^[A-Z]\d{9}[A-Z]$`) | `"Client (Buyer) KRA PIN is missing or invalid — required to claim input VAT."` |
| `invoice_number` | `string` | Required (`trader_invoice_number` or `cu_invoice_number`) | `"Supplier invoice number is missing."` |
| `cu_invoice_number` | `string` | Required | `"Missing supplier eTIMS Control Unit (CU) invoice number required for deductible input VAT."` |
| `invoice_date` | `iso_date` | Required, not future, within 6 months of project period | `"Invoice date is older than the 6-month statutory input VAT claim window for this filing period."` |
| `currency` | `currency_code` | Required 3-letter ISO code | `"Currency code is missing or invalid (expected a 3-letter code such as KES)."` |
| `vat_rate` | `vat_rate` | Required (`16%`, `8%`, `0%`, `exempt`) | `"VAT rate could not be recognized (expected 16%, 8%, 0%, or Exempt)."` |
| `total_taxable` | `number` | Required; negative only for credit notes | `"Taxable amount is missing or invalid."` / `"Negative amounts are only allowed on credit notes."` |
| `total_tax` | `number` | Required; `taxable × rate ≈ tax` (`±1.00 KES`) | `"VAT amount (KES X) does not match {rate} of taxable value (expected KES Y)."` |
| `total_gross` | `number` | Required; `taxable + tax ≈ gross` (`±1.00 KES`) | `"Total invoice amount (KES X) does not equal taxable amount plus VAT (expected KES Y)."` |

### 4.3 Cross-Invoice Duplicate Check
- Across all extracted PDFs in the project, any duplicate `direction + counterparty_pin + normalized_invoice_no` adds a plain-language failure to the affected invoice(s):
  - `"Duplicate {sales/purchase} invoice: Invoice {invNo} for KRA PIN {pin} also appears in {otherFileNames}."`

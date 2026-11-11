# Requirements: Post-Extraction KRA & Invoice Normalization, Bidirectional Matching & Simple Reconciliation Report (Phase 11)

## 1. Context & Background

This specification defines **Phase 11: Post-Extraction KRA & Invoice Normalization, Bidirectional Matching & Simple Reconciliation Report** from `specs/roadmap.md`, guided by `specs/mission.md`, `specs/tech-stack.md`, and `specs/constitution.md`.

In Phases 8–10:
- Uploaded `.pdf` documents represent sales and purchase invoices and run through a sequential 1-by-1 extraction pipeline via the Kaunty Extraction API (`https://kaunty-api-72527471091.us-central1.run.app`), storing structured `ETIMSInvoiceCanonical` payloads on `users/{userId}/clients/{clientId}/projects/{projectId}/documents/{docId}`.
- Immediately after extraction, Phase 10's **Invoice Validation Engine** (`src/lib/validation/`) validates every extracted PDF invoice against explicit **Sales eTIMS (`sales_etims`)** and **Purchase (`purchase`)** schemas, persisting `validationStatus` and `validationResult` on each document and displaying quiet per-category validation summary lines plus grouped error tiles (`SALES ERROR` / `PURCHASE ERROR`) inside `Tasks & Issues`.
- Uploaded Excel workbooks (`.xlsx`, `.xlsm`, `.xls`, `.csv`) represent KRA prepopulated VAT schedules. However, reconciliation currently emits raw issue rows without producing an explicit Excel-ready `PartitionedNormalizedData` structure, a formal 4-way transaction classification (`matched`, `amount_mismatch`, `missing_in_kra`, `missing_in_invoices`), an automatic **post-validation** trigger, or a **simple plain-language reconciliation report** at the top of `Tasks & Issues`.

Phase 11 completes this pipeline with three cohesive stages that execute **automatically right after invoice validation finishes**:
1. **Stage 1 — Normalize KRA Excel Records & Extracted Invoices (Sales & Purchases Strictly Separated)**: Transform both KRA prepopulated Excel workbooks (`normalizeKraExcelRecords`) and extracted PDF invoices (`normalizeExtractedInvoices`) into the shared Excel-ready `NormalizedVatRecord` schema, partitioned strictly into isolated **Purchases** (`direction: "purchases"`) and **Sales** (`direction: "sales"`) buckets (`PartitionedNormalizedData`).
2. **Stage 2 — Supplier/Counterparty PIN + Invoice Number Bidirectional Matching & 4-Way Classification**: Within `purchases` and `sales` separately, verify whether every KRA record has a matching invoice and whether every extracted invoice has a matching KRA record by matching **KRA supplier/counterparty PIN** with **invoice supplier/counterparty PIN** and matching **invoice number** (`invoiceNo`, `cuInvoiceNo`, `traderInvoiceNo`) with **KRA invoice number** (with date + total probable fallback when Trader vs. CU invoice number formats differ), classifying every transaction into **`matched`**, **`amount_mismatch`**, **`missing_in_kra`**, or **`missing_in_invoices`** (*missing invoice, but in KRA*).
3. **Stage 3 — Automatic Post-Validation Execution & Simple Plain-Language Reconciliation Report**: Automatically run normalization, bidirectional matching, and report generation right after the invoice validation step finishes (whenever a KRA Excel workbook exists in the project, or immediately when a KRA Excel workbook is uploaded, as well as on manual **`Run Reconciliation`**), persist `KraReconciliationSummary` on the project document, and present a calm, scannable plain-language report at the top of **`Tasks & Issues`** (e.g., *"Matched 20 invoices · 3 missing in KRA · 1 amount mismatch · 2 missing invoices but in KRA."*) above the uniform actionable list rows.

---

## 2. Key Architectural & Product Decisions (From User Consultation)

### Decision 1: Automatic Trigger Immediately After Validation + 4-Way Bidirectional Report
- **Pipeline Execution Order (`Extraction → Validation → Automatic KRA Normalization & Reconciliation`)**:
  - Reconciliation triggers **automatically right after the per-invoice validation loop completes** (`validateDocument` / `validateProjectInvoices` at the tail of `processProjectDocumentExtractions`), whenever at least one KRA Excel/CSV workbook is present in the project.
  - Uploading a KRA Excel workbook (`.xlsx`, `.xlsm`, `.xls`, `.csv`) to a project that already has extracted/validated PDFs also **automatically triggers** validation + KRA normalization, bidirectional matching, and summary generation without requiring a manual button click.
  - Clicking **`Run Reconciliation`** in `Tasks & Issues` remains available for on-demand re-evaluation at any time.
- **Bidirectional Matching & Probable Match Accounting**:
  - Primary join requires exact normalized `counterpartyPin` (`invoice.counterpartyPin === kra.counterpartyPin`) + normalized invoice number match across `invoiceNo`, `cuInvoiceNo`, and `traderInvoiceNo`.
  - Secondary fallback pass matches remaining unpaired items within the same direction on `counterpartyPin + invoiceDate + totalAmount (±1.00 KES)` so formatting differences between supplier Trader Invoice Numbers and KRA eTIMS Control Unit (CU) numbers do not create false double-sided missing alerts. Probable matches with clean amounts count toward `matchedCount` (tracked additionally via `probableMatchCount`) while still surfacing a quiet `PROBABLE` verification row so the accountant can confirm the Trader vs. CU number link.

### Decision 2: Persist `KraReconciliationSummary` on Project Document + Service Parity
- **Modular `src/lib/reconciliation/` Pipeline**:
  - Expose explicit Stage 1–3 functions: `normalizeKraExcelRecords`, `normalizeExtractedInvoices`, `partitionNormalizedData`, and `runBidirectionalKraReconciliation` (returning `{ partitionedData, classifications, summary, comparisonIssues }`).
- **Colocated Project Summary Persistence**:
  - Store `reconciliationSummary?: KraReconciliationSummary` directly on `MonthProject` (`users/{userId}/clients/{clientId}/projects/{projectId}` in Firestore and `MockAccountingService` local store) alongside `issues/{issueId}` so opening `Tasks & Issues` renders the latest reconciliation report instantaneously without re-downloading or re-parsing Excel binaries on every tab switch.
  - Preserve user-marked `resolved` / `ignored` issue statuses across automatic and manual re-runs using deterministic issue IDs.

### Decision 3: Unit Tests + Realistic 4-Outcome Mock Seeds + Static & Build Quality Gates
- **Verification Standard**:
  - Ship automated unit tests (`src/lib/reconciliation/__tests__/kra-reconciliation.test.ts`) verifying Stage 1 normalization, strict Sales vs. Purchases isolation, PIN + CU/Trader invoice number matching, probable match fallback, all 4 transaction classifications (`matched`, `amount_mismatch`, `missing_in_kra`, `missing_in_invoices`), and plain-language `summaryText` formatting.
  - Enrich Mock seed data (`src/lib/mock-data/seed.ts` / `src/lib/services/seed-data.ts`) with a KRA prepopulated workbook and extracted Sales/Purchase PDFs that exercise all 4 classifications out-of-the-box.
  - Enforce zero errors across `npm test`, `npx tsc --noEmit`, `npm run lint`, and `npm run build`.

---

## 3. Scope & Objectives

### In-Scope
1. **Domain Models & Types (`src/types/reconciliation.ts`, `src/types/month-project.ts`, `src/types/index.ts`)**:
   - Define and export `PartitionedNormalizedData`, `KraMatchClassification` (`"matched" | "amount_mismatch" | "missing_in_kra" | "missing_in_invoices"`), `ClassifiedVatTransaction`, `DirectionReconciliationReport`, `KraReconciliationSummary`, and `ProjectReconciliationRunResult`.
   - Extend `MonthProject` (`src/types/month-project.ts`) with `reconciliationSummary?: KraReconciliationSummary`.
2. **Stage 1 — KRA Excel & Extracted Invoice Normalization with Strict Sales/Purchases Separation (`src/lib/reconciliation/`)**:
   - `normalizeKraExcelRecords(files, options)`: Parse uploaded `.xlsx`, `.xlsm`, `.xls`, and `.csv` workbooks into clean, Excel-ready `NormalizedVatRecord[]` rows with standardized uppercase KRA PINs (`^[A-Z]\d{9}[A-Z]$` stripped of spaces/hyphens), normalized invoice & CU numbers (punctuation stripped, leading zeros normalized), ISO `YYYY-MM-DD` dates, negative signs for credit notes, and numeric `taxableValue`, `vatAmount`, and `totalAmount`.
   - `normalizeExtractedInvoices(files, context)`: Transform every extracted PDF invoice (`extractionStatus === "completed"`) into `NormalizedVatRecord`, aligning direction classification (`sales` vs. `purchases`) with the client identity (`clientName` / `clientPin`) and extracting both `traderInvoiceNo` and `cuInvoiceNo`.
   - `partitionNormalizedData(invoices, kraRecords)`: Strictly separate normalized records into `sales: { invoices, kraRecords }` and `purchases: { invoices, kraRecords }` buckets before any matching occurs, plus helper formatters to expose Excel-ready tabular rows per direction.
3. **Stage 2 — Supplier PIN + Invoice Number Bidirectional Matching & 4-Way Classification (`src/lib/reconciliation/reconcile-vat.ts`)**:
   - Within each isolated bucket (`purchases` and `sales`), pair records where `invoice.counterpartyPin === kra.counterpartyPin` and normalized invoice numbers match across `invoiceNo`, `cuInvoiceNo`, and `traderInvoiceNo` (followed by secondary fallback matching on `counterpartyPin + invoiceDate + totalAmount ± 1.00 KES`).
   - Classify every transaction across both sources into:
     1. **`matched`**: PIN + invoice number match and `taxableValue`, `vatAmount`, and `totalAmount` agree within `±1.00 KES`.
     2. **`amount_mismatch`**: PIN + invoice number match, but one or more amounts differ beyond `±1.00 KES` (recording exact KES variances).
     3. **`missing_in_kra`**: Extracted PDF invoice has no matching record in the KRA Excel workbook.
     4. **`missing_in_invoices`**: KRA Excel record has no matching uploaded PDF invoice (*missing invoice, but in KRA*).
4. **Stage 3 — Simple Plain-Language Report & Automatic Post-Validation Trigger (`src/lib/services/` & UI)**:
   - Compute `DirectionReconciliationReport` for `overall`, `purchases`, and `sales` with exact counts (`matchedCount`, `missingInKraCount`, `amountMismatchCount`, `missingInvoicesInKraCount`, `probableMatchCount`) and human-readable `summaryText`:
     - e.g., `"Matched 20 invoices · 3 missing in KRA · 1 amount mismatch · 2 missing invoices but in KRA."`
   - Wire automatic execution immediately after project invoice validation completes (and when KRA Excel files are uploaded or deleted) in both `FirebaseAccountingService` and `MockAccountingService`, persisting `reconciliationSummary` on `projects/{projectId}` and syncing `issues/{issueId}` while preserving resolved states.
   - Render the `KraReconciliationSummary` cleanly at the top of `ProjectTasksIssuesList` alongside the Phase 10 validation summary lines (strictly adhering to `specs/constitution.md`—typographic lines only, zero multi-card KPI bloat), followed by uniform actionable rows for validation errors, `MISMATCH`, `PROBABLE`, `NOT IN KRA`, and `MISSING PDF`.

### Out-of-Scope
- Adding any new top-level or project-level tabs (workspace strictly retains `Documents` | `Tasks & Issues`).
- Multi-card KPI dashboards, donut charts, or aggregate firm-wide tax payable banners (prohibited by `specs/constitution.md`).
- Mixing `sales` and `purchases` records during matching (directions must never cross-match).
- Silently mutating extracted PDF figures or KRA Excel workbook values.

---

## 4. Functional & Plain-Language Report Specification

### 4.1 Four-Way Classification Rules (Per Direction: `purchases` and `sales` Isolated)
| Classification | Condition | Report Count Field | `Tasks & Issues` Row Emitted? |
|:---|:---|:---|:---|
| **`matched`** | `counterpartyPin` + normalized invoice/CU number match (or probable date+total match) AND `taxableValue`, `vatAmount`, `totalAmount` all within `±1.00 KES` | `matchedCount` | Quietly counted in report (`PROBABLE` row emitted only if invoice # format differed) |
| **`amount_mismatch`** | `counterpartyPin` + normalized invoice/CU number match, AND any of `taxableValue`, `vatAmount`, or `totalAmount` differs by `> 1.00 KES` | `amountMismatchCount` | Yes — `MISMATCH` row with field comparison table & `Preview PDF` |
| **`missing_in_kra`** | Extracted PDF invoice has no paired KRA Excel row in the same direction | `missingInKraCount` | Yes — `NOT IN KRA` row with `Preview PDF` |
| **`missing_in_invoices`** | KRA Excel row has no paired extracted PDF invoice in the same direction | `missingInvoicesInKraCount` | Yes — `MISSING PDF` row showing KRA PIN, invoice #, date, and KES amount |

### 4.2 Plain-Language Summary Copy Format
- **Overall Headline Line**:
  - `"KRA Reconciliation: Matched {matchedCount} {invoice|invoices} · {missingInKraCount} missing in KRA · {amountMismatchCount} amount {mismatch|mismatches} · {missingInvoicesInKraCount} missing {invoice|invoices} but in KRA."`
- **Per-Direction Breakdown Lines** (shown quietly when `totalInvoices > 0 || totalKraRecords > 0` for that direction):
  - **Purchases**: `"Purchases: Matched {p.matchedCount} · {p.missingInKraCount} missing in KRA · {p.amountMismatchCount} amount mismatch · {p.missingInvoicesInKraCount} missing invoice in KRA."`
  - **Sales**: `"Sales: Matched {s.matchedCount} · {s.missingInKraCount} missing in KRA · {s.amountMismatchCount} amount mismatch · {s.missingInvoicesInKraCount} missing invoice in KRA."`
- **No KRA Workbook Uploaded State**:
  - When PDFs are validated (`validationSummary` present) and no KRA Excel workbook exists yet (`hasKraWorkbook === false`), show only the quiet validation summary lines without noisy empty KRA counters until a KRA workbook is added or reconciliation is run.

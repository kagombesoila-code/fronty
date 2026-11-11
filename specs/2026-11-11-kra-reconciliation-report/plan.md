# Implementation Plan: Post-Extraction KRA & Invoice Normalization, Bidirectional Matching & Simple Reconciliation Report (Phase 11)

This plan breaks Phase 11 into numbered task groups fulfilling `requirements.md` and guided by `specs/roadmap.md`, `specs/mission.md`, `specs/tech-stack.md`, and `specs/constitution.md`.

---

## Task Group 1: Domain Contracts & Reconciliation Report Models
- [x] **1.1 Extend Reconciliation Types (`src/types/reconciliation.ts` & `src/types/index.ts`)**
  - Define and export `PartitionedNormalizedData` (`sales: { invoices, kraRecords }` and `purchases: { invoices, kraRecords }`).
  - Define and export `KraMatchClassification` (`"matched" | "amount_mismatch" | "missing_in_kra" | "missing_in_invoices"`), `ClassifiedVatTransaction`, `DirectionReconciliationReport`, `KraReconciliationSummary`, and `ProjectReconciliationRunResult` (`{ issues: ReconciliationIssue[]; reconciliationSummary: KraReconciliationSummary; validationSummary: ProjectValidationSummary }`).
  - Re-export all new Phase 11 contracts cleanly from `src/types/index.ts`.
- [x] **1.2 Extend `MonthProject` with Persisted Summary (`src/types/month-project.ts`)**
  - Add optional `reconciliationSummary?: KraReconciliationSummary` to `MonthProject` so both Firestore (`users/{userId}/clients/{clientId}/projects/{projectId}`) and `MockAccountingService` persist the latest KRA reconciliation summary directly on the project record.

---

## Task Group 2: Stage 1 — KRA Excel & Extracted Invoice Normalization (Sales & Purchases Separated)
- [x] **2.1 Implement Explicit Extracted Invoice & KRA Excel Normalizers (`src/lib/reconciliation/vat-normalizer.ts` & `src/lib/reconciliation/kra-excel-parser.ts`)**
  - Implement `normalizeExtractedInvoices(files: FileItem[], options?: { clientName?: string; clientPin?: string }): NormalizedVatRecord[]`:
    - Filter for extracted PDFs (`extractionStatus === "completed"` and `extractionData` present).
    - Use consistent client identity matching (`seller_pin` / `seller_name` vs. `buyer_pin` / `buyer_name` aligned with `classifyInvoiceKind`) so Sales eTIMS invoices always map to `direction: "sales"` and Purchase invoices always map to `direction: "purchases"`.
    - Normalize `counterpartyPin` (uppercase, stripped of spaces/hyphens/punctuation), `invoiceNo` (plus preserved `cuInvoiceNo` and `traderInvoiceNo`), ISO `YYYY-MM-DD` `invoiceDate`, credit note negative sign normalization, and numeric `taxableValue`, `vatAmount`, and `totalAmount`.
  - Implement `normalizeKraExcelRecords(excelSources: Array<{ file: FileItem; buffer?: ArrayBuffer | Uint8Array; seededRecords?: NormalizedVatRecord[] }>): NormalizedVatRecord[]` wrapping SheetJS workbook/CSV parsing and standardizing every KRA row into the identical `NormalizedVatRecord` structure.
- [x] **2.2 Implement Strict Sales vs. Purchases Partitioning & Excel-Ready Table Formatter (`src/lib/reconciliation/vat-normalizer.ts` & `src/lib/reconciliation/index.ts`)**
  - Implement `partitionNormalizedData(invoices: NormalizedVatRecord[], kraRecords: NormalizedVatRecord[]): PartitionedNormalizedData` partitioning records into strictly isolated `sales` and `purchases` buckets before matching.
  - Export an Excel-ready row projection helper (`toExcelReadyComparisonRows`) so normalized Sales and Purchases datasets maintain a consistent column order for inspection and future sheet export.

---

## Task Group 3: Stage 2 & Stage 3 — Bidirectional Matching, 4-Way Classifier & Simple Report Builder
- [x] **3.1 Build 4-Way Bidirectional Matcher & Report Generator (`src/lib/reconciliation/reconcile-vat.ts`)**
  - Implement `matchAndClassifyDirection(direction: VatDirection, invoices: NormalizedVatRecord[], kraRecords: NormalizedVatRecord[], context)` operating strictly within one direction at a time:
    1. **Step 1 & 2 (PIN + Invoice Number Match)**: Match `invoice.counterpartyPin === kra.counterpartyPin` and compare normalized invoice identifiers across `invoiceNo`, `cuInvoiceNo`, and `traderInvoiceNo`.
    2. **Fallback Probable Match**: For remaining unmatched items in the same direction, match on `counterpartyPin + invoiceDate + totalAmount (±1.00 KES)`.
    3. **Step 3 (4-Way Classification)**: Classify every transaction into `matched`, `amount_mismatch` (any of `taxableValue`, `vatAmount`, or `totalAmount` differs by `> 1.00 KES`), `missing_in_kra` (invoice only), or `missing_in_invoices` (KRA record only), while also checking date/rate discrepancies and emitting deterministic `ReconciliationIssue` items (`MISMATCH`, `PROBABLE`, `NOT IN KRA`, `MISSING PDF`).
  - Implement `formatDirectionSummaryText` and `buildKraReconciliationSummary` producing plain-language accountant report strings (e.g., `"Matched 20 invoices · 3 missing in KRA · 1 amount mismatch · 2 missing invoices but in KRA."`) for `overall`, `purchases`, and `sales`.
- [x] **3.2 Update Unified Reconciliation Pipeline Coordinator (`src/lib/reconciliation/reconcile-vat.ts`)**
  - Introduce `runProjectReconciliationEngine(...)` combining Phase 10's `runInvoiceValidationLoop` (`SALES ERROR` / `PURCHASE ERROR` tiles) with Phase 11's `PartitionedNormalizedData`, 4-way bidirectional classification, and `KraReconciliationSummary` in one deterministic pass.

---

## Task Group 4: Automatic Post-Validation Trigger & Service Persistence Parity
- [x] **4.1 Extend Service Contracts & Context (`src/lib/services/accounting-service.ts` & `src/lib/context/accounting-context.tsx`)**
  - Add `getProjectReconciliationSummary(clientId: string, monthProjectId: string, userId?: string): Promise<KraReconciliationSummary | null>` (and/or return updated `reconciliationSummary` alongside project/reconciliation calls while preserving backward compatibility of `runProjectReconciliation`).
  - Expose `getProjectReconciliationSummary` and live summary refresh hooks through `AccountingProvider`.
- [x] **4.2 Wire Automatic Post-Validation Reconciliation & Firestore Persistence (`src/lib/services/firebase-accounting-service.ts`)**
  - Immediately after `validateProjectInvoices` / per-document validation completes inside `processProjectDocumentExtractions` (and whenever a KRA Excel file `.xlsx`/`.xlsm`/`.xls`/`.csv` is uploaded via `uploadFile` or removed via `deleteFile`), **automatically run** the KRA normalization, bidirectional matching, and report builder if a KRA workbook exists in the project.
  - Persist `reconciliationSummary` onto `users/{userId}/clients/{clientId}/projects/{projectId}` and sync `users/{userId}/clients/{clientId}/projects/{projectId}/issues/{issueId}` while preserving existing `resolved` / `ignored` statuses for matching deterministic issue IDs.
- [x] **4.3 Wire Automatic Post-Validation Reconciliation & 4-Way Mock Seed Data (`src/lib/services/mock-accounting-service.ts`, `src/lib/mock-data/seed.ts`, `src/lib/services/seed-data.ts`)**
  - Mirror the exact automatic post-validation trigger, KRA Excel upload/delete re-reconciliation, `reconciliationSummary` persistence, and `resolved` status preservation in `MockAccountingService`.
  - Update Mock seed data so the default seeded project includes extracted Sales & Purchase PDFs and pre-seeded KRA Excel rows covering all four classifications (`matched`, `amount_mismatch`, `missing_in_kra`, `missing_in_invoices`) plus an initialized `reconciliationSummary`.

---

## Task Group 5: Calm `Tasks & Issues` Report Presentation & Live Workspace Wiring
- [x] **5.1 Render Simple Plain-Language Reconciliation Report in `ProjectTasksIssuesList` (`src/components/files/project-tasks-issues-list.tsx`)**
  - Accept `reconciliationSummary?: KraReconciliationSummary | null` in `ProjectTasksIssuesList`.
  - At the top of `Tasks & Issues` (integrated cleanly into the quiet summary panel alongside the Phase 10 validation summary lines, adhering strictly to `specs/constitution.md` with `1px` `zinc-200` borders, `tabular-nums`, and zero KPI cards/gradients/shadows), display:
    - Overall KRA reconciliation summary line when `reconciliationSummary?.hasKraWorkbook` is true (e.g., `"KRA Reconciliation: Matched 20 invoices · 3 missing in KRA · 1 amount mismatch · 2 missing invoices but in KRA."`).
    - Quiet secondary Sales & Purchases breakdown lines underneath when records exist in those buckets.
  - Ensure empty-issue states (when all invoices validate AND all KRA records match with `0` discrepancies) still display both the validation summary lines and the `"Matched X invoices · 0 missing in KRA..."` report cleanly above the `"No open issues"` confirmation.
- [x] **5.2 Connect Live Post-Validation Updates in `MonthWorkspace` (`src/components/months/month-workspace.tsx`)**
  - Load `reconciliationSummary` from `monthProject.reconciliationSummary` / `getProjectReconciliationSummary` and refresh both `issues` and `reconciliationSummary` automatically when:
    1. Background PDF extraction + validation finishes (`processProjectDocumentExtractions` callback & completion).
    2. New files (such as a KRA `.xlsx` / `.xlsm` / `.csv` workbook or additional PDFs) are uploaded in `handleUploadSuccess` or deleted in `handleDeleteFile`.
    3. The user manually clicks **`Run Reconciliation`** on `Tasks & Issues`.

---

## Task Group 6: Automated Unit Tests & Merge Quality Gates
- [x] **6.1 Author Unit Tests for Stage 1–3 Normalization, Matching & Reporting (`src/lib/reconciliation/__tests__/kra-reconciliation.test.ts`)**
  - Write comprehensive unit tests executed via `npm test` covering:
    - `normalizeExtractedInvoices` & `normalizeKraExcelRecords` PIN, invoice/CU number, ISO date, and credit note normalization.
    - `partitionNormalizedData` strict isolation confirming a `sales` invoice never matches a `purchases` KRA row even if PIN and invoice number are identical.
    - Bidirectional matching across `invoiceNo`, `cuInvoiceNo`, and `traderInvoiceNo`, plus secondary fallback probable matching on `PIN + date + total (±1.00 KES)`.
    - Exact 4-way classification counts (`matched`, `amount_mismatch`, `missing_in_kra`, `missing_in_invoices`) and plain-language `summaryText` generation (e.g., `"Matched 20 invoices · 3 missing in KRA · 1 amount mismatch · 2 missing invoices but in KRA."`).
- [x] **6.2 Run Full Test, Type, Lint & Build Quality Gates**
  - Run `npm test` and confirm both validation and KRA reconciliation unit test suites pass 100%.
  - Run `npx tsc --noEmit` and confirm zero TypeScript errors.
  - Run `npm run lint` and confirm zero ESLint errors.
  - Run `npm run build` and confirm clean Next.js 16 production compilation.
  - Mark Phase 11 checkboxes complete in `specs/roadmap.md` once verified.

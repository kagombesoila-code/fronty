# Implementation Plan: Project `Tasks & Issues` Tab & 4-Task VAT Reconciliation Pipeline (Phase 9)

This plan outlines the numbered task groups to implement the project **`Tasks & Issues`** sub-tab and the **4-Task VAT Reconciliation Pipeline**, fulfilling `requirements.md` and guided by `specs/roadmap.md`, `specs/mission.md`, `specs/tech-stack.md`, and `specs/constitution.md`.

---

## Task Group 1: Canonical VAT & Reconciliation Issue Domain Models
- [x] **1.1 Install Spreadsheet Parser Dependency (`xlsx`)**
  - Add `xlsx` to `package.json` for parsing uploaded `.xlsx`, `.xlsm`, `.xls`, and `.csv` KRA prepopulated workbooks.
- [x] **1.2 Create Reconciliation Types (`src/types/reconciliation.ts`)**
  - Define `VatDirection` (`"sales" | "purchases"`), `VatRateCategory` (`"16%" | "8%" | "0%" | "exempt" | "unknown"`), and `VatDocType` (`"invoice" | "credit_note"`).
  - Define `NormalizedVatRecord` representing canonical VAT rows from both extracted PDFs (`source: "invoice_pdf"`) and KRA Excel schedules (`source: "kra_excel"`).
  - Define `ReconciliationTaskType` (`"validation" | "mismatch" | "probable_match" | "missing_in_invoices" | "missing_in_kra"`), `IssueStatus` (`"open" | "resolved" | "ignored"`), `ReconciliationComparisonDetail`, and `ReconciliationIssue`.
  - Re-export all reconciliation types from `src/types/index.ts`.

---

## Task Group 2: Step 0 Adapter (Pre-Normalized PDF Mapper & KRA Excel Workbook Parser)
- [x] **2.1 Implement Canonical Field Normalizers & PDF Extraction Mapper (`src/lib/reconciliation/vat-normalizer.ts`)**
  - Implement normalization helpers:
    - `normalizeKraPin(pin)`: uppercase, trim, strip spaces/hyphens.
    - `normalizeInvoiceNumber(invNo)`: uppercase, trim, strip spaces/dashes/slashes, normalize leading zeros on numeric segments.
    - `normalizeIsoDate(dateInput)`: normalize `YYYY-MM-DD`, `DD/MM/YYYY`, or Excel serial dates into ISO `YYYY-MM-DD`.
    - `normalizeVatRate(rateInput, taxable, vat)`: resolve to `"16%" | "8%" | "0%" | "exempt" | "unknown"`.
  - Implement `mapExtractedPdfToVatRecord(file: FileItem, clientName?: string): NormalizedVatRecord | null`:
    - Map the pre-normalized `ETIMSInvoiceCanonical` object from `file.extractionData` directly into a `NormalizedVatRecord`.
    - Automatically infer `direction` (`"sales"` vs. `"purchases"`) by comparing `seller_name` / `buyer_name` against the project's `clientName` (or `sales`/`purchase` hints in the file name, defaulting to `"purchases"` for vendor invoices).
    - Detect credit notes (`docType: "credit_note"`) and ensure credit note amounts carry negative signs.
- [x] **2.2 Implement KRA Prepopulated Excel / CSV Parser (`src/lib/reconciliation/kra-excel-parser.ts`)**
  - Implement `parseKraWorkbookFile(fileItem: FileItem, binaryBuffer?: ArrayBuffer): Promise<NormalizedVatRecord[]>`:
    - Parse `.xlsx`, `.xlsm`, `.xls`, and `.csv` buffers using `xlsx` (`XLSX.read`), inspecting each worksheet.
    - Detect whether a worksheet or row belongs to `sales` or `purchases` from sheet names (e.g., `Purchases`, `Input_VAT`, `Sales`, `Output_VAT`) or column headers (`Supplier PIN` / `Seller PIN` vs. `Buyer PIN` / `Customer PIN`).
    - Map KRA eTIMS prepopulated columns (PIN, Supplier/Buyer Name, CU Invoice No / Invoice No, Invoice Date, Taxable Value, VAT Amount, Total Amount, Tax Rate, Credit Note indicator) into `NormalizedVatRecord[]`.
    - Include deterministic KRA schedule fallback generation when an Excel `FileItem` in Mock mode or seed data does not have a live binary buffer attached, ensuring `Run Reconciliation` works out-of-the-box on both newly uploaded `.xlsx`/`.xlsm`/`.csv` files and seeded projects.

---

## Task Group 3: 4-Task VAT Reconciliation Engine & Clear Issue Messaging
- [x] **3.1 Implement Task 1 — Per-Invoice Schema & Rule Validation (`src/lib/reconciliation/reconcile-vat.ts`)**
  - Validate every `NormalizedVatRecord` from `source === "invoice_pdf"`:
    1. **PIN Format (`PIN_FORMAT`)**: Check `counterpartyPin` against `^[A-Z]\d{9}[A-Z]$`.
    2. **Date Validity (`INVALID_DATE` / `FUTURE_DATE`)**: Verify `invoiceDate` is a valid calendar date and not in the future.
    3. **Amount & Credit Note Sign Rules (`INVALID_AMOUNT_SIGN`)**: Verify numeric amounts and ensure negative values occur only when `docType === "credit_note"`.
    4. **VAT Rate Category (`INVALID_VAT_RATE`)**: Verify `vatRate` is one of `"16%" | "8%" | "0%" | "exempt"`.
    5. **Arithmetic Check (`ARITHMETIC_MISMATCH`)**: Verify `taxableValue × rate ≈ vatAmount` and `taxableValue + vatAmount ≈ totalAmount` within `±1.00 KES` tolerance.
    6. **Required eTIMS Fields (`MISSING_REQUIRED_FIELD`)**: Check presence of `invoiceNo`, `counterpartyPin`, and `cuInvoiceNo`.
    7. **Duplicate Invoices (`DUPLICATE_INVOICE`)**: Flag duplicate `direction + counterpartyPin + invoiceNo` combinations across uploaded PDFs.
  - Emit one `ReconciliationIssue` (`taskType: "validation"`, `badge: "INVALID"`) per failed rule with a clear, human-readable description without mutating the underlying record.
- [x] **3.2 Implement Task 2, Fallback Probable-Match, Task 3 & Task 4 (`src/lib/reconciliation/reconcile-vat.ts`)**
  - Partition records strictly by `direction` (`"sales"` and `"purchases"` processed separately, never mixed).
  - **Task 2 — Primary Key Join & Field Comparison (`taskType: "mismatch"`, `badge: "MISMATCH"`)**:
    - Join PDF records (`left`) and KRA Excel records (`right`) on `direction + counterpartyPin` + matching normalized invoice identifier (`invoiceNo`, `cuInvoiceNo`, or `traderInvoiceNo`).
    - Compare `invoiceDate` (exact), `taxableValue` (`±1.00 KES`), `vatAmount` (`±1.00 KES`), `totalAmount` (`±1.00 KES`), and `vatRate`.
    - When differences exceed tolerance, emit a `mismatch` issue containing `comparisons` and a clear summary sentence showing both PDF and KRA figures plus the exact KES variance.
  - **Fallback Probable-Match Pass (`taskType: "probable_match"`, `badge: "PROBABLE"`)**:
    - For remaining unmatched `left_only` and `right_only` records, match on `direction + counterpartyPin + invoiceDate` where `|left.totalAmount - right.totalAmount| <= 1.00`.
    - Pair matched records and emit a `probable_match` issue explaining that PIN, date, and total match within `±1.00 KES` while the invoice numbers differ (`traderInvoiceNo` vs. `cuInvoiceNo`).
  - **Task 3 — Missing Invoice PDF (`taskType: "missing_in_invoices"`, `badge: "MISSING PDF"`)**:
    - For each remaining `right_only` record (present in KRA Excel, absent in uploaded PDFs), emit a `missing_in_invoices` issue with counterparty name, PIN, date, and KES amounts.
  - **Task 4 — Missing in KRA Excel (`taskType: "missing_in_kra"`, `badge: "NOT IN KRA"`)**:
    - For each remaining `left_only` record (present in uploaded PDFs, absent in KRA Excel), emit a `missing_in_kra` issue linking `invoiceFileId` so the accountant can preview the PDF directly.

---

## Task Group 4: Service Layer Contract & Firestore Persistence
- [x] **4.1 Extend `IAccountingService` (`src/lib/services/accounting-service.ts`)**
  - Add:
    - `getProjectIssues(clientId: string, monthProjectId: string, userId?: string): Promise<ReconciliationIssue[]>`
    - `runProjectReconciliation(clientId: string, monthProjectId: string, userId?: string): Promise<ReconciliationIssue[]>`
    - `updateIssueStatus(clientId: string, monthProjectId: string, issueId: string, status: IssueStatus, userId?: string): Promise<ReconciliationIssue>`
- [x] **4.2 Implement Reconciliation & Issue Persistence in `FirebaseAccountingService` (`src/lib/services/firebase-accounting-service.ts`)**
  - Store and query project issues under `users/{userId}/clients/{clientId}/projects/{projectId}/issues/{issueId}`.
  - Cache uploaded Excel binary `File` objects in memory during the session (or fetch from `downloadUrl` via a lightweight server proxy / fetch when running reconciliation) so `parseKraWorkbookFile` can parse real uploaded `.xlsx`/`.xlsm`/`.csv` workbooks.
  - In `runProjectReconciliation`: fetch project files, run the 4-Task pipeline, replace existing project issue documents in the `issues` subcollection, and return the newly generated `ReconciliationIssue[]`.
  - In `deleteMonthProject` and `deleteClient`: include cascading deletion of the project's `issues` subcollection.
- [x] **4.3 Implement Reconciliation & Seed Issues in `MockAccountingService` (`src/lib/services/mock-accounting-service.ts` & `src/lib/mock-data/seed.ts`)**
  - Seed realistic PDF `extractionData` and KRA prepopulated Excel data across the default mock project so clicking `Run Reconciliation` (or inspecting seeded issues) demonstrates all 4 task types (`INVALID`, `MISMATCH`, `PROBABLE`, `MISSING PDF`, `NOT IN KRA`) with clear messages.
  - Persist issues in the reactive mock store and support `getProjectIssues`, `runProjectReconciliation`, and `updateIssueStatus`.
- [x] **4.4 Expose Issues State & Manual Runner in `AccountingProvider` (`src/lib/context/accounting-context.tsx`)**
  - Add `getProjectIssues`, `runProjectReconciliation`, and `updateIssueStatus` methods to `AccountingContextValue`.

---

## Task Group 5: Project Sub-Tabs (`Documents` | `Tasks & Issues`) & Actionable Issue List UI
- [x] **5.1 Build Uniform Issue List & Inspection Modal/Drawer (`src/components/files/project-tasks-issues-list.tsx`)**
  - Adhere strictly to `specs/constitution.md` (Quiet Editorial Utility, `#FAFAFA` canvas, `#FFFFFF` list surface, `1px` `#E4E4E7` borders, `tabular-nums`, zero KPI summary cards or gradients).
  - Render each `ReconciliationIssue` as a clean, scannable row showing:
    - Compact semantic badge (`INVALID`, `MISMATCH`, `PROBABLE`, `MISSING PDF`, `NOT IN KRA`) + direction tag (`Purchases` / `Sales`).
    - Primary row title (`INV-1049 · Acme Industrial Supplies Ltd · P051234567Z`).
    - Clear human-readable message explaining the exact validation error, field discrepancy, probable match, or missing record.
    - Right-aligned KES variance (`tabular-nums`) and row actions: **`Preview PDF`** (opens the existing `FilePreviewModal` for `invoiceFileId`), **details toggle**, and **`Resolve` / `Reopen`**.
- [x] **5.2 Add Two-Tab Switcher & Manual `Run Reconciliation` CTA in Project Page (`src/app/clients/[clientId]/months/[monthId]/page.tsx`)**
  - Add the project sub-tab bar: **`Documents ({files.length})`** and **`Tasks & Issues ({openIssuesCount})`**.
  - Enforce the Single Primary CTA rule per active tab:
    - When active tab is `Documents`: top-right CTA is **`+ New Documents`**.
    - When active tab is `Tasks & Issues`: top-right CTA is **`Run Reconciliation`** (with loading spinner while executing and toast confirmation showing how many issues were raised).
  - Preserve the quiet `{completed}/{totalPdfs} extracted` progress pill in the project header.

---

## Task Group 6: Verification & Quality Gates
- [x] **6.1 Static Type, Lint & Production Build Verification**
  - Run `npx tsc --noEmit` to confirm zero TypeScript errors.
  - Run `npm run lint` to confirm zero ESLint errors.
  - Run `npm run build` to confirm clean Next.js 16 production compilation.
- [x] **6.2 End-to-End Functional & Visual Restraint Verification**
  - Verify toggling between `Documents` and `Tasks & Issues` updates the single primary CTA (`+ New Documents` vs. `Run Reconciliation`).
  - Verify clicking `Run Reconciliation` executes the 4-task pipeline and populates the `Tasks & Issues` tab with clear, human-readable issue messages.
  - Verify clicking `Preview PDF` on an issue opens the linked invoice in `FilePreviewModal`, and clicking `Resolve` updates the issue status cleanly.
  - Check off Phase 9 items in `specs/roadmap.md`.

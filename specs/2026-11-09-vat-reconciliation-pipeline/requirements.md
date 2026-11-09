# Requirements: Project `Tasks & Issues` Tab & 4-Task VAT Reconciliation Pipeline (Phase 9)

## 1. Context & Background

This specification defines **Phase 9: Project `Tasks & Issues` Tab & 4-Task VAT Reconciliation Pipeline** on `specs/roadmap.md`, guided by `specs/mission.md`, `specs/tech-stack.md`, and `specs/constitution.md`.

In Phase 8, PDF invoices uploaded to a project automatically undergo sequential 1-by-1 extraction via the Kaunty Extraction API (`POST /extract`), which normalizes invoice data into `ETIMSInvoiceCanonical` and persists it directly on the Firestore document (`users/{userId}/clients/{clientId}/projects/{projectId}/documents/{docId}` under `extractionData`), while Excel files (`.xlsx`, `.xlsm`, `.xls`, `.csv`) are marked `skipped` as prefilled working schedules.

Phase 9 completes the core accounting workflow inside each project (`/clients/[clientId]/months/[monthId]`):
1. **Two-Tab Project Workspace (`Documents` | `Tasks & Issues`)**: Adds a clean sub-tab switcher inside the project view while strictly preserving the single primary Call-To-Action (CTA) rule per view (`+ New Documents` on `Documents`, and `Run Reconciliation` on `Tasks & Issues`).
2. **Manual Trigger via `Run Reconciliation`**: Reconciliation executes on demand when the accountant clicks **`Run Reconciliation`** in the `Tasks & Issues` tab.
3. **Step 0 Mapping & KRA Excel Workbook Parsing**: Because PDF invoices are already normalized into `ETIMSInvoiceCanonical` during extraction, Step 0 maps extracted PDF payloads directly into `NormalizedVatRecord` items and parses uploaded KRA prepopulated Excel/CSV schedules (`.xlsx`, `.xlsm`, `.xls`, `.csv`) into the exact same `NormalizedVatRecord` structure—strictly separating `sales` and `purchases`.
4. **4-Task VAT Reconciliation Engine with Clear, Actionable Issue Messages**: Runs per-invoice rule validation (Task 1), primary key outer-join field comparison (Task 2), a fallback probable-match pass on `direction + counterpartyPin + invoiceDate + totalAmount (±1.00 KES)`, and missing-record detection on both sides (Task 3 & Task 4), raising well-crafted, human-readable issues in the `Tasks & Issues` tab.

---

## 2. Key Architectural & Product Decisions (From User Consultation)

### Decision 1: Manual `Run Reconciliation` Trigger Only
- **Decision**: Reconciliation is triggered explicitly when the user clicks the **`Run Reconciliation`** primary CTA button in the project's **`Tasks & Issues`** tab (rather than auto-running in the background whenever files upload or finish extracting).
- **Rationale**: Gives the accountant full control over when reconciliation runs (e.g., after verifying that the extraction counter `{completed}/{totalPdfs} extracted` has finished and the KRA prepopulated workbook is uploaded) and keeps background processing predictable.

### Decision 2: Leveraging Pre-Normalized PDF Extractions + Automated KRA Excel Parsing
- **Decision**:
  - Since the Kaunty extraction pipeline already produces structured `ETIMSInvoiceCanonical` data on each PDF `FileItem.extractionData`, the reconciliation pipeline maps `ETIMSInvoiceCanonical` directly to `NormalizedVatRecord` without redundant re-extraction.
  - Uploaded KRA prepopulated workbooks (`.xlsx`, `.xlsm`, `.xls`, `.csv`) are parsed using `xlsx` (SheetJS) (alongside deterministic fallback records when binary bytes are not required in Mock mode) into `NormalizedVatRecord[]`.
  - Sales vs. Purchases direction is inferred automatically from sheet names, file names, and client vs. buyer/seller fields—requiring zero manual tagging from the user.

### Decision 3: High-Clarity Issue Messaging in the `Tasks & Issues` Tab
- **Decision**: Every generated `ReconciliationIssue` must present a scannable badge, a clear primary title (`{InvoiceNo} · {CounterpartyName / PIN}`), and a human-readable, specific message explaining the exact validation failure, field discrepancy (showing both PDF and KRA values + KES variance), probable match reason, or missing document action required.
- **Rationale**: Accountants need immediately actionable, self-explanatory diagnostic messages in the `Tasks & Issues` tab so they can inspect the linked invoice preview, resolve the discrepancy, or dismiss false alarms without deciphering raw JSON.

---

## 3. Scope & Objectives

### In-Scope
1. **Canonical VAT & Reconciliation Issue Domain Models (`src/types/reconciliation.ts`)**:
   - `VatDirection` (`"sales" | "purchases"`), `VatRateCategory` (`"16%" | "8%" | "0%" | "exempt" | "unknown"`), `VatDocType` (`"invoice" | "credit_note"`).
   - `NormalizedVatRecord` interface representing both extracted PDF invoices (`source: "invoice_pdf"`) and KRA prepopulated workbook rows (`source: "kra_excel"`).
   - `ReconciliationTaskType` (`"validation" | "mismatch" | "probable_match" | "missing_in_invoices" | "missing_in_kra"`), `IssueStatus` (`"open" | "resolved" | "ignored"`), and `ReconciliationIssue`.
2. **Step 0 Mapper & KRA Excel/CSV Parser (`src/lib/reconciliation/`)**:
   - Direct mapper from `FileItem.extractionData` (`ETIMSInvoiceCanonical`) to `NormalizedVatRecord`.
   - KRA Prepopulated Excel/Macro/CSV parser (`xlsx`) supporting `.xlsx`, `.xlsm`, `.xls`, and `.csv` files, detecting `sales` vs. `purchases` sheets/rows and normalizing KRA PINs, invoice numbers, ISO dates (`YYYY-MM-DD`), and credit note signs.
3. **4-Task VAT Reconciliation Pipeline & Issue Message Generator**:
   - **Task 1 (`validation`)**:
     - KRA PIN regex check (`^[A-Z]\d{9}[A-Z]$`).
     - Valid calendar date check (not in the future, valid format).
     - Amount & credit note check (negative values allowed strictly when `docType === "credit_note"`).
     - Valid VAT rate check (`16%`, `8%`, `0%`, `exempt`).
     - Arithmetic check (`taxableValue × rate ≈ vatAmount` and `taxableValue + vatAmount ≈ totalAmount` within `±1.00 KES` tolerance).
     - Required fields check (`invoiceNo`, `counterpartyPin`, `cuInvoiceNo`) and duplicate `direction + counterpartyPin + invoiceNo` detection across uploaded PDFs.
   - **Task 2 (`mismatch`)**:
     - Primary key join on `direction + counterpartyPin + normalizedInvoiceNo` (matching against normalized `invoiceNo`, `cuInvoiceNo`, or `traderInvoiceNo`).
     - Field-by-field comparison of `invoiceDate` (exact), `taxableValue`, `vatAmount`, `totalAmount` (`±1.00 KES` tolerance), and `vatRate`.
     - Emits clear discrepancy messages detailing the exact PDF vs. KRA figures and KES difference.
   - **Fallback Probable-Match Pass (`probable_match`)**:
     - Secondary join on remaining unmatched rows using `direction + counterpartyPin + invoiceDate + totalAmount (±1.00 KES)`.
     - Emits a `"Probable Match (Invoice Number Differs)"` issue explaining which PDF invoice number matched which KRA CU number on PIN, date, and amount.
   - **Task 3 (`missing_in_invoices` — `right_only`)**:
     - Flags KRA prepopulated records with no matching or probable-matching uploaded PDF invoice, with a clear message to upload or request the missing invoice from the counterparty.
   - **Task 4 (`missing_in_kra` — `left_only`)**:
     - Flags uploaded PDF invoices absent from the KRA prepopulated schedule, alerting the accountant to verify eTIMS transmission.
4. **Service Layer & Firestore Persistence**:
   - Extend `IAccountingService` with:
     - `getProjectIssues(clientId: string, monthProjectId: string, userId?: string): Promise<ReconciliationIssue[]>`
     - `runProjectReconciliation(clientId: string, monthProjectId: string, userId?: string): Promise<ReconciliationIssue[]>`
     - `updateIssueStatus(clientId: string, monthProjectId: string, issueId: string, status: IssueStatus, userId?: string): Promise<ReconciliationIssue>`
   - Persist issues under `users/{userId}/clients/{clientId}/projects/{projectId}/issues/{issueId}` in `FirebaseAccountingService` (and local store in `MockAccountingService`), replacing previous open reconciliation results when re-run while preserving cascading delete when a project or client is deleted.
5. **Project Sub-Tabs (`Documents` | `Tasks & Issues`) & Issue Inspection UI**:
   - Add a clean two-tab bar inside `/clients/[clientId]/months/[monthId]`: **`Documents ({count})`** and **`Tasks & Issues ({openCount})`**.
   - Switch the single top-right primary CTA based on active sub-tab:
     - **`+ New Documents`** when on `Documents`.
     - **`Run Reconciliation`** when on `Tasks & Issues`.
   - Render each issue as a uniform, high-fidelity list row adhering to `specs/constitution.md` with:
     - Quiet semantic status badge (`INVALID`, `MISMATCH`, `PROBABLE MATCH`, `MISSING PDF`, `NOT IN KRA`).
     - Primary scannable title (`INV-1049 · Acme Industrial Supplies (P051234567Z)`).
     - Clear, descriptive message explaining the finding and KES variance (`tabular-nums`).
     - Direct actions to **Preview PDF** (when linked to an uploaded invoice), **Inspect Details**, or mark **Resolved** / **Reopen**.

### Out-of-Scope
- Automatic background execution of reconciliation on file upload (strictly manual via `Run Reconciliation` per user decision).
- Multi-card KPI summary dashboards or aggregate tax payable charts on the `Tasks & Issues` tab (strictly prohibited by `specs/constitution.md`).
- Silent mutation or auto-overwriting of extracted invoice figures.

---

## 4. Domain & Data Architecture

### `NormalizedVatRecord` & `ReconciliationIssue` (`src/types/reconciliation.ts`)

```typescript
export type VatDirection = "sales" | "purchases";
export type VatRateCategory = "16%" | "8%" | "0%" | "exempt" | "unknown";
export type VatDocType = "invoice" | "credit_note";

export interface NormalizedVatRecord {
  id: string;
  source: "invoice_pdf" | "kra_excel";
  sourceFileId: string;
  sourceFileName: string;
  direction: VatDirection;
  counterpartyPin: string;
  counterpartyName: string;
  invoiceNo: string;                 // Normalized key (uppercase, stripped of punctuation/leading zeros)
  rawInvoiceNo: string;              // Original display invoice number
  traderInvoiceNo?: string;
  cuInvoiceNo?: string;
  invoiceDate: string;               // ISO YYYY-MM-DD
  taxableValue: number;
  vatRate: VatRateCategory;
  vatAmount: number;
  totalAmount: number;
  docType: VatDocType;
}

export type ReconciliationTaskType =
  | "validation"
  | "mismatch"
  | "probable_match"
  | "missing_in_invoices"
  | "missing_in_kra";

export type IssueStatus = "open" | "resolved" | "ignored";

export interface ReconciliationComparisonDetail {
  field: string;
  invoiceValue: string;
  kraValue: string;
  varianceKes?: number;
}

export interface ReconciliationIssue {
  id: string;
  userId?: string;
  clientId: string;
  monthProjectId: string;
  taskType: ReconciliationTaskType;
  direction: VatDirection;
  status: IssueStatus;
  badge: string;                     // "INVALID" | "MISMATCH" | "PROBABLE" | "MISSING PDF" | "NOT IN KRA"
  title: string;                     // e.g., "INV-1049 · Acme Industrial Supplies Ltd (P051234567Z)"
  description: string;               // Clear human-readable diagnostic message
  ruleCode?: string;                 // e.g., "PIN_FORMAT", "ARITHMETIC_MISMATCH", "VAT_AMOUNT_DIFF"
  varianceAmount?: number;           // Numeric KES difference when applicable
  invoiceFileId?: string;            // Linked PDF FileItem ID for instant preview
  invoiceFileName?: string;
  excelFileId?: string;              // Linked KRA Excel FileItem ID
  excelFileName?: string;
  comparisons?: ReconciliationComparisonDetail[];
  createdAt: string;
  updatedAt?: string;
}
```

### Message Quality Standards for Raised Issues
Each task type generates clear, human-readable messages:
- **Task 1 (`validation`)**:
  - *PIN Format*: `"Counterparty KRA PIN 'P0512345' on Office_Supplies_Receipt.pdf is invalid. Expected 11-character format (e.g., P051234567A)."`
  - *Arithmetic*: `"Invoice arithmetic error on INV-2041: Taxable (KES 100,000.00) × 16% = KES 16,000.00, but extracted VAT is KES 14,500.00 (differs by KES 1,500.00)."`
  - *Duplicate*: `"Duplicate purchase invoice detected: PIN P051234567Z with Invoice No. 0110498821 appears in both Vendor_Invoice_INV-1049.pdf and Vendor_Invoice_Copy.pdf."`
- **Task 2 (`mismatch`)**:
  - `"VAT amount differs by KES 1,200.00 — Uploaded PDF shows KES 16,000.00 (Taxable KES 100,000.00), while KRA Prepopulated Excel shows KES 14,800.00 (Taxable KES 92,500.00)."`
- **Fallback (`probable_match`)**:
  - `"Probable match on PIN P051234567Z, date 2026-10-14, and total KES 116,000.00 — Uploaded PDF uses Trader Invoice 'INV-1049' whereas KRA Excel lists CU Invoice '0110498821'."`
- **Task 3 (`missing_in_invoices`)**:
  - `"Recorded in KRA Prepopulated Excel (KES 58,000.00 incl. KES 8,000.00 VAT on 2026-10-19), but no matching PDF invoice was uploaded to this project."`
- **Task 4 (`missing_in_kra`)**:
  - `"Uploaded PDF invoice (KES 87,000.00 incl. KES 12,000.00 VAT on 2026-10-22) is missing from the KRA Prepopulated Excel schedule. Verify eTIMS transmission."`

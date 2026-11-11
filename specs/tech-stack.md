# Technical Stack & System Architecture

## 1. Overview
This repository hosts the **frontend web application** for the accounting workspace. It is built with **Next.js 16 (App Router)**, **React 19**, **TypeScript**, and **Tailwind CSS v4**, using a clean service abstraction layer (`src/lib/services/`) backed by both a local reactive mock store (`MockAccountingService`) and a Firebase Cloud Firestore / Storage adapter (`FirebaseAccountingService`).

```text
┌────────────────────────────────────────────────────────┐
│                   Next.js 16 (App Router)              │
│        React 19 • Tailwind CSS v4 • Lucide Icons       │
│        Two-Tab Workspace: [ Projects ]  [ Clients ]    │
│        Project Tabs: [ Documents ]  [ Tasks & Issues ] │
└───────────────────────────┬────────────────────────────┘
                            │
                            ▼
 ┌───────────────────────────────────────────────────────┐
 │               Service Abstraction Layer               │
 │           (`src/lib/services/accounting-service.ts`)  │
 └─────────────┬───────────────────────────┬─────────────┘
               │ (Mock Mode)               │ (Firebase Mode)
               ▼                           ▼
 ┌───────────────────────────┐   ┌───────────────────────────┐
 │    Local Reactive Store   │   │  Firebase Backend         │
 │  - In-memory / LocalStore │   │  - Cloud Firestore        │
 │  - Instant Seeding        │   │  - Firebase Cloud Storage │
 └───────────────────────────┘   └─────────────┬─────────────┘
                                               │
                         ┌─────────────────────┴─────────────────────┐
                         ▼                                           ▼
           ┌───────────────────────────┐               ┌───────────────────────────┐
           │ Document Extraction API   │               │ Invoice Validation Engine │
           │ Kaunty Run App (Cloud Run)│──────────────▶│ Sales eTIMS & Purchase    │
           │ 1-by-1 sequential loop    │               │ Schemas + Validation Loop │
           └───────────────────────────┘               └─────────────┬─────────────┘
                                                                     │
                                                                     ▼
                                                       ┌───────────────────────────┐
                                                       │ Post-Extraction Stage     │
                                                       │ • KRA Excel + Invoice     │
                                                       │   Normalization (Sales &  │
                                                       │   Purchases Separate)     │
                                                       │ • PIN + Invoice # Match   │
                                                       │ • 4-Way Classification &  │
                                                       │   Simple Summary Report   │
                                                       └───────────────────────────┘
```

---

## 2. Frontend Layer (Existing Stack Preserved)

* **Framework**: Next.js 16 (React 19, App Router)
* **Language**: TypeScript 5+ (Strict mode enabled)
* **Styling**: Tailwind CSS v4 (`@tailwindcss/postcss`), governed by the High-Fidelity & Anti-Slop Design Constitution (`specs/constitution.md`)
* **UI & Primitives**:
  * **Navigation**: Clean top-level tab switcher between **Projects** and **Clients**, minimal back-link breadcrumbs when drilling into a Client or Project, and a two-tab sub-switcher inside a Project (**`Documents`** | **`Tasks & Issues`**).
  * **One Main CTA Per Page / Tab**:
    * **Projects Page (`/`)**: `+ New Project`
    * **Clients Page (`/clients`)**: `+ New Client`
    * **Client Detail Page (`/clients/[clientId]`)**: `+ New Project`
    * **Nested Project Page — `Documents` Tab (`/clients/[clientId]/months/[monthId]`)**: `+ New Documents`
    * **Nested Project Page — `Tasks & Issues` Tab (`/clients/[clientId]/months/[monthId]`)**: `Run Reconciliation` (runs per-invoice validation loop + KRA reconciliation)
  * **Lists & Deletion**: Uniform, single-column list rows/tiles for Clients, Projects, Documents, Failed Validation Invoices (with plain-language error messages), and Reconciliation Tasks/Issues, with quiet, accessible row actions.
  * **Schema & Type Validation**: `zod` + declarative field/type rule specs (`src/lib/validation/`) for validating **Sales eTIMS Invoices** and **Purchase Invoices** and translating failures into plain, accountant-friendly messages.
  * **Spreadsheet Parsing**: `xlsx` (SheetJS) for client/server-side parsing of KRA prepopulated `.xlsx`, `.xlsm`, `.xls`, and `.csv` schedules into canonical VAT records.
  * **Icons**: `lucide-react` for file-type indicators (Images, PDFs, Macro Excel, Docs) and row delete/preview actions.
  * **Notifications**: `sonner` for concise toast feedback ("Client created", "Project created", "Documents added", "Item deleted").
  * **Modals & Previews**: Accessible modal dialogs for `New Client`, `New Project`, `New Documents`, Delete Confirmation, and File Preview.
* **State Management**:
  * `AccountingProvider` React Context (`src/lib/context/accounting-context.tsx`) wrapping `IAccountingService`.

---

## 3. Data Schema, Firestore Hierarchy & Domain Models

Data is persisted using Cloud Firestore's alternating **Collection → Document** model for metadata and **Firebase Cloud Storage** for the underlying document binaries.

### Firestore Collection & Document Hierarchy
```text
users (Collection)
 └── {userId} (Document)
      └── clients (Subcollection)
           └── {clientId} (Document)
                └── projects (Subcollection)
                     └── {projectId} (Document)
                          ├── documents (Subcollection)
                          │    └── {docId} (Document: { name, url, storagePath, extractionData, validationStatus, validationResult, ... })
                          └── issues (Subcollection)
                               └── {issueId} (Document: { taskType, severity, direction, title, description, ... })
```
*(Also supports direct client-level document lookup via `users/{userId}/clients/{clientId}/documents/{docId}` or collection group queries across `documents`.)*

### 1. Client (`src/types/client.ts`)
Simplified to prioritize the client name and essential list rendering without requiring lengthy descriptions or aggregate metrics:
```typescript
export type ClientStatus = "active" | "archived";

export interface Client {
  id: string;                      // Unique ID
  name: string;                    // Client display name (e.g., "Acme Logistics LLC")
  contactPerson?: string;          // Optional contact name
  email?: string;                  // Optional contact email
  phone?: string;                  // Optional phone
  status?: ClientStatus;           // Defaults to "active"
  createdAt: string;
  updatedAt: string;
}

export interface CreateClientInput {
  name: string;
  contactPerson?: string;
  email?: string;
  phone?: string;
}
```

### 2. Project (`src/types/month-project.ts`)
Each project captures **Project Time**, **Project Type**, and **Client Name** (alongside backward-compatible period fields for the existing service adapters):
```typescript
export type ProjectType =
  | "Bookkeeping"
  | "Tax Filing"
  | "Payroll"
  | "Audit"
  | "Advisory"
  | string;

export interface MonthProject {
  id: string;                      // Unique project ID
  clientId: string;                // Parent client ID reference
  clientName: string;              // Display name of the client (e.g., "Acme Logistics LLC")
  projectTime: string;             // Project time / period (e.g., "October 2026" or "2026-10")
  projectType: ProjectType;        // Project type (e.g., "Tax Filing", "Monthly Bookkeeping")
  year?: number;                   // Retained for backward-compatible storage
  month?: number;                  // Retained for backward-compatible storage
  periodLabel: string;             // Mirrors projectTime for display compatibility
  createdAt: string;
  updatedAt: string;
}

export interface CreateMonthProjectInput {
  clientId: string;
  clientName?: string;
  projectTime: string;             // e.g., "October 2026"
  projectType: ProjectType;        // e.g., "Tax Filing"
  year?: number;
  month?: number;
}
```

### 3. File Item & Supported File Formats (`src/types/file-item.ts`)
Files belong directly to a project and support **Images**, **PDFs**, **Excel & Macro-Enabled Excel**, and **Word Documents**. Extraction is format-driven with zero manual classification overhead: all `.pdf` documents are treated as invoices and are eligible for extraction, while Excel formats (`.xlsx`, `.xlsm`, `.xls`, `.csv`) represent prefilled working sheets and are skipped.

```typescript
export type SupportedFileKind =
  | "image"        // .png, .jpg, .jpeg, .webp, .gif
  | "pdf"          // .pdf (treated as invoices; eligible for extraction)
  | "excel_macro"  // .xlsm, .xlsb (prefilled Excel; skipped from extraction)
  | "excel"        // .xlsx, .xls, .csv (prefilled Excel; skipped from extraction)
  | "doc";         // .docx, .doc

export type ExtractionStatus =
  | "idle"        // Not yet queued
  | "pending"     // Queued for extraction (.pdf files upon landing)
  | "extracting"  // Currently calling the extraction API
  | "completed"   // Extraction succeeded and data stored in Firestore
  | "failed"      // Extraction failed
  | "skipped";    // Non-PDF files (e.g. prefilled Excel, images, docs)

export const ALLOWED_FILE_EXTENSIONS = [
  // Images
  ".png",
  ".jpg",
  ".jpeg",
  ".webp",
  ".gif",
  // PDFs
  ".pdf",
  // Excel & Macro-Enabled Excel
  ".xlsx",
  ".xlsm",
  ".xls",
  ".xlsb",
  ".csv",
  // Word Documents
  ".docx",
  ".doc",
] as const;

export interface FileItem {
  id: string;                      // Unique document ID ({docId})
  userId?: string;                 // Owner user ID ({userId})
  clientId: string;                // Parent client ID ({clientId})
  monthProjectId: string;          // Parent project ID ({projectId})
  name: string;                    // Primary field: Display file name (e.g., "Q3_Tax_Model.xlsm")
  url?: string;                    // Primary field: Firebase Storage URL used to display/preview the file
  downloadUrl: string;             // Alias/fallback for url used by preview & download components
  storagePath: string;             // Firebase Storage path (users/{userId}/projects/{projectId}/docs/{docId}_{fileName})
  sizeBytes: number;               // File size in bytes
  mimeType: string;                // MIME type
  uploadedBy: string;              // Uploader identifier
  uploadedAt: string;              // ISO timestamp
  // Extraction Lifecycle Fields (Format-Driven: .pdf files)
  extractionStatus?: ExtractionStatus;// Progress status
  extractionData?: Record<string, unknown>; // Parsed result stored directly on the document
  extractedAt?: string;            // ISO timestamp of completion
  extractionError?: string;        // Error message if extraction failed
  // Phase 10 Validation Lifecycle Fields
  validationStatus?: ValidationStatus; // "idle" | "validating" | "passed" | "failed" | "skipped"
  validationResult?: InvoiceValidationResult; // Structured per-invoice pass/fail + friendly reasons
  validatedAt?: string;            // ISO timestamp of validation run
}

export interface UploadFileInput {
  file?: File;
  userId?: string;
  clientId: string;
  monthProjectId: string;
  name: string;
  sizeBytes: number;
  mimeType: string;
}
```

---

## 4. Firebase Storage Path Convention

Actual document binaries are stored in **Firebase Cloud Storage** using a user- and project-scoped folder structure, while their `name` and display `url` are stored in the corresponding Firestore document:

```text
users/{userId}/projects/{projectId}/docs/{docId}_{sanitizedFileName}
```

### Upload & Display Lifecycle
1. **Upload Binary to Firebase Storage**: Upload the `File` to `users/{userId}/projects/{projectId}/docs/{docId}_{sanitizedFileName}`.
2. **Resolve Display URL**: Retrieve the public/signed display URL via `getDownloadURL(storageRef)`.
3. **Save Firestore Document**: Write `{ id, name, url, downloadUrl, storagePath, extractionStatus: isPdf ? "pending" : "skipped", ... }` to Firestore under `users/{userId}/clients/{clientId}/projects/{projectId}/documents/{docId}`.
4. **Trigger Extraction Loop**: Automatically invoke the extraction loop for `.pdf` invoice documents.
5. **Display & Delete**: Render the file preview directly from `url` (`downloadUrl`), and use `storagePath` to delete the binary from Firebase Storage when the Firestore document is deleted.

---

## 5. Document Extraction Pipeline & Kaunty API Integration

### API Specification
* **Endpoint**: `https://kaunty-api-72527471091.us-central1.run.app`
* **Concurrency Model**: **One document at a time** (sequential loop).
* **Format-Driven Eligibility**:
  * **Eligible**: `.pdf` documents (invoices)
  * **Excluded / Skipped**: Excel formats (`.xlsx`, `.xlsm`, `.xls`, `.csv`), images, and word documents.

### Extraction Loop Flow
1. **Trigger on Landing**: When documents land into a project (either single upload or batch drag-and-drop), the frontend / service initiates a sequential processing queue for any `.pdf` documents.
2. **Sequential Invocation**:
   * For each `.pdf` invoice document, update `extractionStatus` to `"extracting"`.
   * Dispatch the document (file reference / URL / payload) to the Kaunty API endpoint.
   * Receive the structured extraction payload back from the API.
3. **Colocated Firestore Persistence**:
   * Save the resulting payload directly inside the existing Firestore document path:
     `users/{userId}/clients/{clientId}/projects/{projectId}/documents/{docId}`
   * Update `extractionStatus: "completed"`, `extractionData: <payload>`, and `extractedAt: new Date().toISOString()`.
   * If an error occurs, update `extractionStatus: "failed"` and store `extractionError`.
4. **UI Presentation Rule (Anti-Slop Discipline)**:
   * **Do not render raw extracted payload**: The parsed fields (line items, totals, raw JSON) remain silently stored in Firestore and are **not** rendered in the file list or preview to preserve radical interface simplicity.
   * **Subtle Extraction Indicator**: The project view displays a quiet extraction progress counter (e.g., `1/10 extracted`) calculated across the project's PDF invoices:
     `{completedCount}/{totalPdfCount} extracted` (e.g., `3/8 extracted`).

---

## 6. Invoice Validation Engine (`src/lib/validation/` & `src/types/validation.ts`)

Before cross-checking against KRA prepopulated Excel schedules, extracted PDF invoices pass through a standalone **Invoice Validation Engine** built with **Zod** (`zod`) and typed domain rule validators.

### 6.1 Step 1: Validation Fields & Data Types by Invoice Kind

The engine defines two distinct validation schemas so output tax rules (**Sales eTIMS Invoice**) and input tax claim rules (**Purchase Invoice**) are enforced accurately:

#### A. Sales eTIMS Invoice (`sales_etims`) — Fields & Types
| Field | Expected Type | Required? | Validation Rule & Friendly Failure Reason |
| :--- | :--- | :--- | :--- |
| `seller_name` | `string` | Required | Non-empty seller name. *"Seller name is missing on this sales invoice."* |
| `seller_pin` | `kra_pin` (`string`) | Required | Matches `^[A-Z]\d{9}[A-Z]$`. *"Seller KRA PIN is missing or doesn't match the 11-character format (e.g., P051234567A)."* |
| `cu_invoice_number` | `string` | Required | Non-empty eTIMS Control Unit invoice number. *"Missing eTIMS Control Unit (CU) invoice number."* |
| `cu_serial_number` | `string` | Required | Non-empty eTIMS Control Unit serial number. *"Missing eTIMS Control Unit serial number."* |
| `trader_invoice_number` | `string` | Required | Non-empty invoice number. *"Trader invoice number is missing."* |
| `invoice_date` | `iso_date` (`YYYY-MM-DD`) | Required | Valid calendar date, not in the future. *"Invoice date is missing, invalid, or set in the future."* |
| `buyer_pin` | `kra_pin \| null` | Conditional | Optional for B2C walk-in sales; if present (B2B), must match `^[A-Z]\d{9}[A-Z]$`. *"Buyer KRA PIN is not a valid 11-character KRA PIN."* |
| `buyer_name` | `string \| null` | Conditional | Required whenever `buyer_pin` is provided. *"Buyer name is missing for a B2B sale with a Buyer PIN."* |
| `qr_url` | `url \| null` | Optional | Valid URL string when present. *"eTIMS QR verification URL is invalid."* |
| `currency` | `currency_code` (`string`) | Required | 3-letter ISO currency code (e.g., `"KES"`). *"Currency code is missing or invalid."* |
| `vat_rate` | `"16%" \| "8%" \| "0%" \| "exempt"` | Required | Valid KRA VAT rate category. *"VAT rate could not be recognized (expected 16%, 8%, 0%, or Exempt)."* |
| `total_taxable` | `number` | Required | Finite number; negative strictly for `credit_note`. *"Taxable amount is missing or invalid."* |
| `total_tax` | `number` | Required | Finite number; `total_taxable × vat_rate ≈ total_tax` (`±1.00 KES`). *"VAT amount does not match the expected VAT rate on the taxable value."* |
| `total_gross` | `number` | Required | Finite number; `total_taxable + total_tax ≈ total_gross` (`±1.00 KES`). *"Total invoice amount does not equal taxable amount plus VAT."* |

#### B. Purchase Invoice (`purchase`) — Fields & Types
| Field | Expected Type | Required? | Validation Rule & Friendly Failure Reason |
| :--- | :--- | :--- | :--- |
| `seller_name` | `string` | Required | Non-empty supplier/vendor name. *"Supplier name is missing on this purchase invoice."* |
| `seller_pin` | `kra_pin` (`string`) | Required | Matches `^[A-Z]\d{9}[A-Z]$`. *"Supplier KRA PIN is missing or invalid (expected 11 characters like P051234567A)."* |
| `buyer_name` | `string` | Required | Non-empty client/buyer name. *"Buyer name is missing — purchase invoices must identify the client."* |
| `buyer_pin` | `kra_pin` (`string`) | Required | Matches `^[A-Z]\d{9}[A-Z]$`. *"Client (Buyer) KRA PIN is missing or invalid — required to claim input VAT."* |
| `invoice_number` | `string` | Required | Non-empty supplier invoice number. *"Supplier invoice number is missing."* |
| `cu_invoice_number` | `string` | Required | Non-empty supplier eTIMS CU invoice number. *"Missing supplier eTIMS Control Unit (CU) invoice number."* |
| `invoice_date` | `iso_date` (`YYYY-MM-DD`) | Required | Valid calendar date, not in the future, and within the 6-month statutory input VAT claim window. *"Invoice date is missing, in the future, or older than the 6-month input VAT claim window."* |
| `currency` | `currency_code` (`string`) | Required | 3-letter ISO currency code (e.g., `"KES"`). *"Currency code is missing or invalid."* |
| `vat_rate` | `"16%" \| "8%" \| "0%" \| "exempt"` | Required | Valid KRA VAT rate category. *"VAT rate could not be recognized (expected 16%, 8%, 0%, or Exempt)."* |
| `total_taxable` | `number` | Required | Finite number; negative strictly for `credit_note`. *"Taxable amount is missing or invalid."* |
| `total_tax` | `number` | Required | Finite number; `total_taxable × vat_rate ≈ total_tax` (`±1.00 KES`). *"VAT amount does not match the expected VAT rate on the taxable value."* |
| `total_gross` | `number` | Required | Finite number; `total_taxable + total_tax ≈ total_gross` (`±1.00 KES`). *"Total invoice amount does not equal taxable amount plus VAT."* |

### 6.2 Validation Data Models (`src/types/validation.ts`)
```typescript
export type ValidationInvoiceKind = "sales_etims" | "purchase";

export type ValidationStatus =
  | "idle"
  | "validating"
  | "passed"
  | "failed"
  | "skipped";

export type ValidationFieldType =
  | "string"
  | "number"
  | "iso_date"
  | "kra_pin"
  | "vat_rate"
  | "currency_code"
  | "url";

export interface FieldValidationFailure {
  field: string;
  expectedType: ValidationFieldType;
  ruleCode: string;
  userMessage: string; // Plain, non-technical explanation of what failed
}

export interface InvoiceValidationResult {
  fileId: string;
  fileName: string;
  invoiceNumber?: string;
  invoiceKind: ValidationInvoiceKind; // "sales_etims" | "purchase"
  status: "passed" | "failed";
  summaryMessage: string;             // Concise user-friendly reason (or "Passed all checks")
  failures: FieldValidationFailure[];
  validatedAt: string;
}

export interface InvoiceValidationCategoryStats {
  total: number;
  passed: number;
  failed: number;
  summaryText: string; // e.g., "Validated 30 sales eTIMS invoices · 1 with errors"
}

export interface ProjectValidationSummary {
  totalEvaluated: number;
  sales: InvoiceValidationCategoryStats;
  purchases: InvoiceValidationCategoryStats;
  passedInvoices: InvoiceValidationResult[];
  failedInvoices: InvoiceValidationResult[]; // Rendered as error list tiles in Tasks & Issues
}
```

### 6.3 Step 2 & 3: Sequential Validation Loop & `Tasks & Issues` Presentation
1. **Sequential Loop Execution**:
   * Automatically runs across extracted PDF documents (`extractionStatus === "completed"`) as extraction completes, and re-runs whenever the user clicks **`Run Reconciliation`** on the `Tasks & Issues` tab.
   * For each invoice in the loop:
     1. Determines `invoiceKind` (`"sales_etims"` vs. `"purchase"`) from seller/buyer identity relative to the client (with filename fallback).
     2. Runs the corresponding Zod & arithmetic validator (`validateSalesEtimsInvoice` or `validatePurchaseInvoice`) plus cross-file duplicate checks.
     3. Collects all field/type failures for that invoice into `failures[].userMessage` (so multiple errors on the same invoice appear together on a single list tile without technical jargon).
     4. Persists `validationStatus` (`"passed"` | `"failed"`), `validationResult`, and `validatedAt` onto `users/{userId}/clients/{clientId}/projects/{projectId}/documents/{docId}`.
2. **UI Output Inside `Tasks & Issues` Tab**:
   * **Quiet Validation Summary Lines**: Displays concise per-type validation status lines at the top of `Tasks & Issues`, such as:
     * `"Validated 30 sales eTIMS invoices · 1 with errors"`
     * `"Validated 18 purchase invoices · All passed"`
   * **Error Invoice List Tiles**: Passed invoices are summarized quietly in the count lines; each failed invoice renders as a clean, uniform list tile/row inside `Tasks & Issues` displaying its badge (`SALES ERROR` or `PURCHASE ERROR`), document/invoice title, all user-friendly error messages (`failures[].userMessage`), and a **`View`** action to preview the PDF.

---

## 7. Post-Extraction KRA & Invoice Normalization, Bidirectional Matching & Simple Reconciliation Report (`src/lib/reconciliation/`)

Immediately after PDF invoice extraction (and per-invoice validation) completes, the next stage in the pipeline normalizes both the **KRA Excel records** and the **extracted invoices info** for the Excel sheet comparison, keeps **Sales** and **Purchases** strictly separated, checks whether every KRA record has a matching invoice and whether every extracted invoice has a matching KRA record, and produces a **Simple Reconciliation Report** alongside actionable `Tasks & Issues` items.

### 7.1 Stage 1: Unified Canonical VAT Normalization & Sales/Purchases Separation (`src/types/reconciliation.ts`)
Both extracted PDF invoices (`source: "invoice_pdf"`) and KRA prepopulated Excel rows (`source: "kra_excel"`) are normalized into a single Excel-ready schema (`NormalizedVatRecord`) and partitioned into isolated **Sales** (`direction: "sales"`) and **Purchases** (`direction: "purchases"`) sets:

```typescript
export type VatDirection = "sales" | "purchases";
export type VatRateCategory = "16%" | "8%" | "0%" | "exempt" | "unknown";
export type VatDocType = "invoice" | "credit_note";

export interface NormalizedVatRecord {
  id: string;                        // Source fileId or Excel row ID
  source: "invoice_pdf" | "kra_excel";
  sourceFileId: string;
  sourceFileName: string;
  direction: VatDirection;           // "sales" | "purchases" (strictly separated, never mixed)
  counterpartyPin: string;           // Supplier PIN (purchases) or Buyer PIN (sales) — uppercase, trimmed, stripped of spaces/dashes
  counterpartyName: string;
  invoiceNo: string;                 // Normalized invoice / CU invoice number (leading zeros normalized)
  rawInvoiceNo: string;              // Original unnormalized invoice number for display
  traderInvoiceNo?: string;          // Optional trader invoice number from PDF
  cuInvoiceNo?: string;              // Optional eTIMS Control Unit invoice number
  invoiceDate: string;               // ISO YYYY-MM-DD
  taxableValue: number;              // Negative for credit_note
  vatRate: VatRateCategory;          // "16%" | "8%" | "0%" | "exempt"
  vatAmount: number;                 // Negative for credit_note
  totalAmount: number;               // Negative for credit_note
  docType: VatDocType;               // "invoice" | "credit_note"
}

export interface PartitionedNormalizedData {
  sales: {
    invoices: NormalizedVatRecord[];
    kraRecords: NormalizedVatRecord[];
  };
  purchases: {
    invoices: NormalizedVatRecord[];
    kraRecords: NormalizedVatRecord[];
  };
}
```

### 7.2 Stage 2: Supplier PIN + Invoice Number Matching & 4-Way Classification
Within each isolated direction (**Purchases** and **Sales** separately), the engine checks whether each KRA record has a matching invoice and whether each extracted invoice has a matching KRA record:

1. **Step 1 — Match KRA Supplier/Counterparty PIN with Invoice Supplier/Counterparty PIN**:
   * Candidate pairs must share the exact normalized `counterpartyPin` (`invoice.counterpartyPin === kra.counterpartyPin`).
2. **Step 2 — Match Invoice Number with KRA Invoice Number**:
   * Within matching PIN records, matches the transaction's normalized invoice number (`invoiceNo`, `cuInvoiceNo`, or `traderInvoiceNo`) against the KRA record's normalized `invoiceNo` / `cuInvoiceNo`.
   * Includes a secondary fallback probable-match pass on `direction + counterpartyPin + invoiceDate + totalAmount (±1.00 KES)` to catch transactions where the trader invoice number on the PDF differs in format from the KRA Control Unit (CU) invoice number.
3. **Step 3 — Four-Way Transaction Classification (`KraMatchClassification`)**:
   * Every transaction across extracted invoices and KRA Excel rows is classified into one of four outcomes:
     * **`matched`**: Supplier PIN and invoice number match, and `taxableValue`, `vatAmount`, and `totalAmount` match within `±1.00 KES`.
     * **`amount_mismatch`**: Supplier PIN and invoice number match, but one or more amounts (`taxableValue`, `vatAmount`, or `totalAmount`) differ beyond `±1.00 KES` (emits a `mismatch` issue showing the exact KES variance).
     * **`missing_in_kra`**: Extracted PDF invoice has no matching record in the KRA Excel sheet (emits a `missing_in_kra` issue).
     * **`missing_in_invoices` (*Missing Invoice, but in KRA*)**: KRA Excel record has no matching uploaded PDF invoice (emits a `missing_in_invoices` issue).

### 7.3 Stage 3: Simple Reconciliation Report Model (`KraReconciliationSummary`)
After matching and classification complete, the pipeline generates a concise, plain-language report summarizing what was done across Sales, Purchases, and overall:

```typescript
export type KraMatchClassification =
  | "matched"
  | "amount_mismatch"
  | "missing_in_kra"
  | "missing_in_invoices";

export interface DirectionReconciliationReport {
  direction: VatDirection;
  totalInvoices: number;
  totalKraRecords: number;
  matchedCount: number;              // e.g., 20 matched invoices
  missingInKraCount: number;         // e.g., 3 missing in KRA
  amountMismatchCount: number;       // e.g., 1 amount mismatch
  missingInvoicesInKraCount: number; // e.g., 2 missing invoices but in KRA
  probableMatchCount?: number;
  summaryText: string;               // e.g., "Matched 20 invoices · 3 missing in KRA · 1 amount mismatch · 2 missing invoices but in KRA."
}

export interface KraReconciliationSummary {
  hasKraWorkbook: boolean;
  overall: DirectionReconciliationReport;
  sales: DirectionReconciliationReport;
  purchases: DirectionReconciliationReport;
  reconciledAt: string;
}
```

* **Quiet Report Display in `Tasks & Issues`**:
  * Rendered at the top of the project's **`Tasks & Issues`** tab as clean, scannable summary lines (e.g., *"Matched 20 invoices · 3 missing in KRA · 1 amount mismatch · 2 missing invoices but in KRA"*), broken down by **Purchases** and **Sales** without bloated dashboard cards.
  * Followed immediately by the uniform list of actionable `ReconciliationIssue` rows for any validation errors, amount mismatches, missing in KRA records, or missing invoices in KRA.

### 7.4 `ReconciliationIssue` Model
```typescript
export type ReconciliationTaskType =
  | "validation"
  | "mismatch"
  | "probable_match"
  | "missing_in_invoices"
  | "missing_in_kra";

export type IssueStatus = "open" | "resolved" | "ignored";

export interface ReconciliationIssue {
  id: string;
  clientId: string;
  monthProjectId: string;
  taskType: ReconciliationTaskType;
  direction: VatDirection;
  status: IssueStatus;
  badge: string;                     // e.g., "INVALID", "MISMATCH", "MISSING PDF", "NOT IN KRA", "PROBABLE"
  title: string;                     // Primary scannable row label (e.g., "INV-1049 · P051234567A")
  description: string;               // Concise explanation (e.g., "VAT differs by KES 1,200.00 (PDF: 16,000 vs KRA: 14,800)")
  varianceAmount?: number;           // Optional numeric difference in KES for tabular display
  invoiceFileId?: string;            // Linked PDF FileItem ID (for instant preview)
  excelFileId?: string;              // Linked Excel FileItem ID
  createdAt: string;
}
```

---

## 8. Service Abstraction Contract (`src/lib/services/accounting-service.ts`)

The existing `IAccountingService` contract continues to power both `MockAccountingService` and `FirebaseAccountingService`:
* **Clients**: `getClients()`, `getClientById(id)`, `createClient(input)`, `deleteClient(id)`
* **Projects**: `getMonthProjects(clientId?)` (returns all projects for the **Projects** tab when `clientId` is omitted, or a single client's projects when `clientId` is passed), `getMonthProjectById(id)`, `createMonthProject(input)`, `deleteMonthProject(id)`
* **Files**: `getFiles(clientId, projectId)` (returns the flat list of files in the project), `uploadFile(input, onProgress?)`, `deleteFile(fileId, clientId?, projectId?)`
* **Extraction**: `extractDocument(fileId, clientId, projectId)` and batch runner `processProjectDocumentExtractions(clientId, projectId)` to run the sequential loop, update Firestore status, and automatically trigger validation and KRA normalization/reconciliation next.
* **Invoice Validation Engine**: `validateDocument(fileId, clientId, projectId)` and sequential loop runner `validateProjectInvoices(clientId, projectId, onProgress?)` returning `ProjectValidationSummary` and persisting per-document `validationStatus` / `validationResult`.
* **KRA Normalization, Bidirectional Matching & Reconciliation Issues**: `getProjectIssues(clientId, projectId)`, `runProjectReconciliation(clientId, projectId)` (normalizes KRA Excel & extracted invoices with Sales and Purchases separated, matches PIN + invoice number, classifies records, and builds `KraReconciliationSummary`), and `updateIssueStatus(clientId, projectId, issueId, status)`.

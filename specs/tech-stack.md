# Technical Stack & System Architecture

## 1. Overview
This repository hosts the **frontend web application** for the accounting workspace. It is built with **Next.js 16 (App Router)**, **React 19**, **TypeScript**, and **Tailwind CSS v4**, using a clean service abstraction layer (`src/lib/services/`) backed by both a local reactive mock store (`MockAccountingService`) and a Firebase Cloud Firestore / Storage adapter (`FirebaseAccountingService`).

```text
┌────────────────────────────────────────────────────────┐
│                   Next.js 16 (App Router)              │
│        React 19 • Tailwind CSS v4 • Lucide Icons       │
│        Two-Tab Workspace: [ Projects ]  [ Clients ]    │
│        Quiet Progress Display (e.g. "1/10 extracted")   │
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
                                               ▼
                                 ┌───────────────────────────┐
                                 │ Document Extraction API   │
                                 │ Kaunty Run App (Cloud Run)│
                                 │ 1-by-1 sequential loop    │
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
    * **Nested Project Page — `Tasks & Issues` Tab (`/clients/[clientId]/months/[monthId]`)**: `Run Reconciliation`
  * **Lists & Deletion**: Uniform, single-column list rows for Clients, Projects, Documents, and Reconciliation Tasks/Issues, with quiet, accessible row actions.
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
                          │    └── {docId} (Document: { name, url, storagePath, extractionData, ... })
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

## 6. VAT Reconciliation Pipeline & `Tasks & Issues` Engine (`src/lib/reconciliation/`)

Once PDF invoices are extracted into `ETIMSInvoiceCanonical` payloads and the KRA prepopulated Excel workbook (`.xlsx`, `.xlsm`, `.xls`, `.csv`) is uploaded to the project, the reconciliation engine executes a 4-Task pipeline and populates the project's **`Tasks & Issues`** tab.

### Step 0: Unified Canonical VAT Schema (`src/types/reconciliation.ts`)
Both extracted PDF invoices and KRA prepopulated Excel rows are normalized into a single schema (`NormalizedVatRecord`), strictly separated by `direction` (`"sales"` vs. `"purchases"`):

```typescript
export type VatDirection = "sales" | "purchases";
export type VatRateCategory = "16%" | "8%" | "0%" | "exempt" | "unknown";
export type VatDocType = "invoice" | "credit_note";

export interface NormalizedVatRecord {
  id: string;                        // Source fileId or Excel row ID
  source: "invoice_pdf" | "kra_excel";
  sourceFileId: string;
  sourceFileName: string;
  direction: VatDirection;           // "sales" | "purchases" (never mixed)
  counterpartyPin: string;           // Uppercase, trimmed, stripped of spaces/dashes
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
```

### The 4-Task Reconciliation Pipeline
1. **Task 1 — Invoice Schema & Rule Validation (`taskType: "validation"`)**:
   * **PIN Format**: Must match `^[A-Z]\d{9}[A-Z]$` (e.g., `P051234567A`).
   * **Dates**: Valid calendar date, not in the future, and within the valid filing / claim window for the project period.
   * **Amounts**: Numeric values; negative values permitted strictly for `credit_note`.
   * **VAT Rate**: Must resolve to `16%`, `8%`, `0%`, or `exempt`.
   * **Arithmetic**: `taxableValue × rate ≈ vatAmount` and `taxableValue + vatAmount ≈ totalAmount` within a `±1.00 KES` rounding tolerance.
   * **Required Fields**: `invoiceNo`, `counterpartyPin`, and eTIMS control unit fields (`cuInvoiceNo`).
   * **Duplicates**: Flags duplicate `direction + counterpartyPin + invoiceNo` across uploaded invoices.
   * *Output*: Emits one `ReconciliationIssue` per failed rule without mutating the underlying invoice.
2. **Task 2 — Field-by-Field Excel vs. Invoice Matching (`taskType: "mismatch"`)**:
   * Joins `invoice_pdf` and `kra_excel` records on `direction + counterpartyPin + invoiceNo`.
   * Compares `invoiceDate` (exact match), `taxableValue`, `vatAmount`, and `totalAmount` (`±1.00 KES` tolerance), and `vatRate` category.
   * Classifies matched pairs as `exact_match` (no issue created) or `match_with_differences` (creates an actionable issue listing which fields differ and the exact KES variance).
3. **Fallback Probable-Match Pass (`taskType: "probable_match"`)**:
   * Before declaring unmatched rows missing, compares remaining `left_only` and `right_only` records on `direction + counterpartyPin + invoiceDate + totalAmount (±1.00 KES)`.
   * Pairs that match are linked and flagged as **"Probable Match (Invoice Number Differs)"** so formatting differences between trader invoice numbers and KRA CU numbers do not cause false missing-record alarms.
4. **Tasks 3 & 4 — Missing Records on Either Side (`taskType: "missing_in_invoices" | "missing_in_kra"`)**:
   * **Task 3 (`right_only` — In KRA Prepopulated, Missing Invoice PDF)**: Emits a `missing_in_invoices` issue prompting the accountant to obtain/upload the missing tax invoice.
   * **Task 4 (`left_only` — In Uploaded Invoices, Missing in KRA Prepopulated)**: Emits a `missing_in_kra` issue alerting the accountant that an uploaded invoice is absent from the KRA eTIMS prepopulated schedule.

### `ReconciliationIssue` Model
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

## 7. Service Abstraction Contract (`src/lib/services/accounting-service.ts`)

The existing `IAccountingService` contract continues to power both `MockAccountingService` and `FirebaseAccountingService`:
* **Clients**: `getClients()`, `getClientById(id)`, `createClient(input)`, `deleteClient(id)`
* **Projects**: `getMonthProjects(clientId?)` (returns all projects for the **Projects** tab when `clientId` is omitted, or a single client's projects when `clientId` is passed), `getMonthProjectById(id)`, `createMonthProject(input)`, `deleteMonthProject(id)`
* **Files**: `getFiles(clientId, projectId)` (returns the flat list of files in the project), `uploadFile(input, onProgress?)`, `deleteFile(fileId, clientId?, projectId?)`
* **Extraction**: `extractDocument(fileId, clientId, projectId)` and batch runner `processProjectDocumentExtractions(clientId, projectId)` to run the sequential loop and update Firestore status.
* **VAT Reconciliation & Issues**: `getProjectIssues(clientId, projectId)`, `runProjectReconciliation(clientId, projectId)`, and `updateIssueStatus(clientId, projectId, issueId, status)`.

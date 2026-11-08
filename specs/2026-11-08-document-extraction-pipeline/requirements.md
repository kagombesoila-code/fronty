# Requirements: Document Extraction Pipeline & Minimalist Progress Tracking (Phase 8)

## 1. Context & Background

This specification defines **Phase 8: Document Extraction Pipeline & Minimalist Progress Tracking** on `specs/roadmap.md`, guided by `specs/mission.md`, `specs/tech-stack.md`, and `specs/constitution.md`.

In Phases 6 and 7, the workspace was simplified into a two-tab architecture (**Projects** and **Clients**) backed by user-scoped Firestore subcollections (`users/{userId}/clients/{clientId}/projects/{projectId}/documents/{docId}`) and Firebase Cloud Storage (`users/{userId}/projects/{projectId}/docs/{docId}_{fileName}`).

Phase 8 introduces an automated, zero-friction **Document Extraction Pipeline** for PDF invoices:
1. **Format-Driven Eligibility (Zero Manual Classification)**: All `.pdf` files added to a project are treated as invoices and queued for extraction (`extractionStatus: "pending"`). All non-PDF files—such as prefilled Excel workbooks (`.xlsx`, `.xlsm`, `.xls`, `.xlsb`, `.csv`), Word documents (`.docx`, `.doc`), and images—are marked `extractionStatus: "skipped"` with zero manual classification prompts.
2. **Sequential Background Loop (`1-by-1`)**: Once files land in a project (or when a project is opened with pending `.pdf` files), a sequential processing queue sends each `.pdf` invoice one document at a time to the Kaunty eTIMS Extraction API (`https://kaunty-api-72527471091.us-central1.run.app/extract`).
3. **Colocated Firestore Persistence**: The normalized extraction payload (`ETIMSInvoiceCanonical`) is saved directly inside the existing Firestore document (`users/{userId}/clients/{clientId}/projects/{projectId}/documents/{docId}`) under `extractionData`, alongside `extractionStatus`, `extractedAt`, and `extractionError`.
4. **Radical Display Discipline**: Raw extracted invoice fields (line items, tax breakdowns, KRA PINs, JSON blobs) are **never** rendered in the UI. Instead, a single quiet counter (`{completed}/{totalPdfs} extracted`, e.g., `1/10 extracted`) is displayed in the project view header when the project contains one or more PDF files.

---

## 2. Key Architectural Decisions (From User Consultation & API Discovery)

### Decision 1: Kaunty API Contract (`POST /extract` via `multipart/form-data`) & Auto-Resume
- **Discovery from OpenAPI Spec (`https://kaunty-api-72527471091.us-central1.run.app/openapi.json`)**:
  - Service: `kauntyBack — eTIMS Extraction API` (`v0.1.0`).
  - Extraction Endpoint: `POST https://kaunty-api-72527471091.us-central1.run.app/extract`
  - Health Check Endpoint: `GET https://kaunty-api-72527471091.us-central1.run.app/health`
  - Request Body: `multipart/form-data` with required field `file` (`application/octet-stream` binary).
  - Response `200 OK`: `ETIMSInvoiceCanonical` JSON object containing `seller_name`, `seller_pin`, `seller_address`, `buyer_name`, `buyer_pin`, `trader_invoice_number`, `cu_serial_number`, `cu_invoice_number`, `qr_url`, `invoice_date`, `invoice_datetime`, `total_gross`, `total_taxable`, `total_tax`, `currency`, `discount`, `payment_method`, `items` (`LineItem[]`), `tax_breakdown` (`TaxItem[]`), and `matching_key`.
- **Decision**:
  - Send the PDF binary as `multipart/form-data` (`file` field) to `/extract`.
  - Support both in-memory `File` objects (immediately on upload) and remote Firebase Storage `url` / `downloadUrl` resolution (fetched server-side by the Next.js proxy route when auto-resuming pending PDFs on project load).
  - Automatically trigger the sequential queue both when new files land in a project and when a project view mounts with `pending` (or unextracted) `.pdf` documents.

### Decision 2: Service Queue + Next.js API Proxy Architecture
- **Decision**: Orchestrate the `1-by-1` sequential extraction loop in the service/context layer (`IAccountingService` / `AccountingProvider`) and route live HTTP extraction calls through a Next.js App Router API proxy (`src/app/api/extract/route.ts`).
- **Rationale**: User selected *"Service Queue + API Proxy (Recommended)"*. Routing through `/api/extract` avoids browser CORS blocks when downloading PDF binaries from Firebase Storage download URLs or posting `multipart/form-data` to the Cloud Run endpoint, while keeping Firestore state updates cleanly managed inside the user-authenticated client service layer.

### Decision 3: Dual-Mode Verification & PDF-Only Minimalist Counter
- **Decision**:
  - Render the quiet progress indicator (`{completedCount}/{totalPdfCount} extracted`) in the project view only when `totalPdfCount > 0`. When a project has zero PDFs (e.g., only Excel workbooks), no counter is shown.
  - Strictly hide raw `extractionData` from document rows and file preview modals.
  - Support full parity across `MockAccountingService` (simulated sequential latency + deterministic `ETIMSInvoiceCanonical` payload generation) and `FirebaseAccountingService` (live `/api/extract` forwarding to Kaunty Cloud Run + Firestore document updates).
- **Rationale**: User selected *"Dual-Mode + PDF-Only Counter (Recommended)"*. Preserves the anti-slop design constitution and ensures verifiable behavior in both offline mock and live Firebase environments.

---

## 3. Scope & Objectives

### In-Scope
1. **Format-Driven Eligibility & Domain Types (`src/types/file-item.ts`)**:
   - Define `ExtractionStatus`: `"idle" | "pending" | "extracting" | "completed" | "failed" | "skipped"`.
   - Define `ETIMSLineItem`, `ETIMSTaxItem`, and `ETIMSInvoiceCanonical` interfaces matching the Kaunty OpenAPI 3.1.0 schema.
   - Extend `FileItem` with `extractionStatus`, `extractionData`, `extractedAt`, and `extractionError`.
   - Add a format helper (`isPdfInvoiceFile(fileName, mimeType)`) that returns `true` strictly for `.pdf` / `application/pdf` files and `false` for Excel (`.xlsx`, `.xlsm`, `.xls`, `.xlsb`, `.csv`), Word (`.docx`, `.doc`), and image files.
2. **Next.js Extraction Proxy Route & Client Adapter**:
   - Create `src/app/api/extract/route.ts` accepting either:
     - `multipart/form-data` containing `file` (File/Blob), or
     - `application/json` containing `{ fileUrl, fileName, mimeType }` (which fetches the PDF bytes server-side from `fileUrl`).
   - Forward the PDF binary as `multipart/form-data` (`file`) to `https://kaunty-api-72527471091.us-central1.run.app/extract` (configurable via `KAUNTY_EXTRACTION_API_URL`).
   - Create client helper `src/lib/services/kaunty-extraction-client.ts` to invoke `/api/extract` and parse the `ETIMSInvoiceCanonical` response.
3. **Sequential Extraction Queue & Colocated Persistence**:
   - Extend `IAccountingService` with:
     - `extractDocument(fileId: string, clientId: string, monthProjectId: string, userId?: string): Promise<FileItem>`
     - `processProjectDocumentExtractions(clientId: string, monthProjectId: string, onFileUpdated?: (file: FileItem) => void, userId?: string): Promise<void>`
   - Ensure per-project sequential execution lock (1 document at a time, no duplicate parallel loops for the same project).
   - Upon upload (`uploadFile`):
     - Set `extractionStatus: "pending"` for `.pdf` files and `extractionStatus: "skipped"` for all non-PDF files.
     - Retain an in-memory reference to the uploaded `File` object when available so immediate extraction can send the binary directly without an extra download round-trip.
   - Write extraction status transitions (`pending` → `extracting` → `completed` | `failed`) and `extractionData` directly to `users/{userId}/clients/{clientId}/projects/{projectId}/documents/{docId}` in Firestore (and in-memory/localStorage in Mock mode).
4. **Minimalist Project Extraction Progress UI**:
   - Display `{completedPdfCount}/{totalPdfCount} extracted` (using `tabular-nums` and quiet secondary typography) in the nested project view (`/clients/[clientId]/months/[monthId]`) whenever `totalPdfCount > 0`.
   - Dynamically increment the counter as each `.pdf` transitions to `completed` in the background loop.
   - Keep raw `extractionData` hidden from the UI.

### Out-of-Scope
- Manual file classification dropdowns or invoice tagging forms during upload.
- Rendering extracted line-item tables, KRA PIN forms, or JSON viewers in the frontend UI.
- Parallel multi-document batch firing (extractions must remain strictly sequential 1-by-1).

---

## 4. Domain & Data Architecture

### Extended `FileItem` & `ETIMSInvoiceCanonical` Schema (`src/types/file-item.ts`)

```typescript
export type ExtractionStatus =
  | "idle"
  | "pending"
  | "extracting"
  | "completed"
  | "failed"
  | "skipped";

export interface ETIMSLineItem {
  description: string;
  quantity?: number;
  unit_price: number;
  total_amount: number;
  tax_rate?: string | number | null;
}

export interface ETIMSTaxItem {
  tax_rate_label: string;
  taxable_amount: number;
  tax_amount: number;
}

export interface ETIMSInvoiceCanonical {
  seller_name?: string | null;
  seller_pin?: string | null;
  seller_address?: string | null;
  buyer_name?: string | null;
  buyer_pin?: string | null;
  trader_invoice_number?: string | null;
  cu_serial_number?: string | null;
  cu_invoice_number?: string | null;
  qr_url?: string | null;
  invoice_date?: string | null;
  invoice_datetime?: string | null;
  total_gross?: number | null;
  total_taxable?: number | null;
  total_tax?: number | null;
  currency?: string;
  discount?: number | null;
  payment_method?: string | null;
  items?: ETIMSLineItem[];
  tax_breakdown?: ETIMSTaxItem[];
  matching_key: string;
  [key: string]: unknown;
}

export interface FileItem {
  id: string;
  userId?: string;
  clientId: string;
  monthProjectId: string;
  name: string;
  url?: string;
  downloadUrl: string;
  storagePath: string;
  category: FileCategory;
  sizeBytes: number;
  mimeType: string;
  uploadedBy: string;
  uploadedAt: string;
  notes?: string;
  // Phase 8 Extraction Lifecycle Fields
  extractionStatus?: ExtractionStatus;
  extractionData?: ETIMSInvoiceCanonical | Record<string, unknown>;
  extractedAt?: string;
  extractionError?: string;
}
```

### Colocated Firestore Document Structure
Path: `users/{userId}/clients/{clientId}/projects/{projectId}/documents/{docId}`

```json
{
  "id": "doc_1762600000_abc123",
  "userId": "uid_987654",
  "clientId": "client-acme",
  "monthProjectId": "proj-oct-2026",
  "name": "Vendor_Invoice_INV-1049.pdf",
  "url": "https://firebasestorage.googleapis.com/v0/b/...",
  "downloadUrl": "https://firebasestorage.googleapis.com/v0/b/...",
  "storagePath": "users/uid_987654/projects/proj-oct-2026/docs/doc_1762600000_abc123_Vendor_Invoice_INV-1049.pdf",
  "sizeBytes": 860160,
  "mimeType": "application/pdf",
  "uploadedBy": "CPA Workspace",
  "uploadedAt": "2026-11-08T09:00:00.000Z",
  "extractionStatus": "completed",
  "extractedAt": "2026-11-08T09:00:04.250Z",
  "extractionData": {
    "seller_name": "Acme Industrial Supplies Ltd",
    "seller_pin": "P051234567Z",
    "cu_invoice_number": "0110498821",
    "invoice_date": "2026-10-14",
    "total_gross": 116000,
    "total_taxable": 100000,
    "total_tax": 16000,
    "currency": "KES",
    "items": [
      {
        "description": "Freight & Customs Handling",
        "quantity": 1,
        "unit_price": 100000,
        "total_amount": 100000,
        "tax_rate": "16%"
      }
    ],
    "tax_breakdown": [
      {
        "tax_rate_label": "16% Standard",
        "taxable_amount": 100000,
        "tax_amount": 16000
      }
    ],
    "matching_key": "P051234567Z:0110498821:2026-10-14"
  }
}
```

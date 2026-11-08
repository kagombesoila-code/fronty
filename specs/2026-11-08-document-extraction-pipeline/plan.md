# Implementation Plan: Document Extraction Pipeline & Minimalist Progress Tracking (Phase 8)

This plan outlines the numbered task groups to implement the automated PDF invoice extraction pipeline and minimalist progress tracking, fulfilling `requirements.md` and guided by `specs/roadmap.md`, `specs/mission.md`, `specs/tech-stack.md`, and `specs/constitution.md`.

---

## Task Group 1: Format-Driven Eligibility & Domain Model Extension
- [x] **1.1 Extend `FileItem` & Extraction Schema (`src/types/file-item.ts`)**
  - Add `ExtractionStatus` (`"idle" | "pending" | "extracting" | "completed" | "failed" | "skipped"`).
  - Add `ETIMSLineItem`, `ETIMSTaxItem`, and `ETIMSInvoiceCanonical` interfaces matching the Kaunty OpenAPI 3.1.0 schema (`/extract`).
  - Extend `FileItem` with `extractionStatus`, `extractionData`, `extractedAt`, and `extractionError`.
  - Re-export the new extraction types from `src/types/index.ts`.
- [x] **1.2 Implement Format-Driven Eligibility Helpers (`src/lib/utils/file-format.ts`)**
  - Create `isPdfInvoiceFile(name: string, mimeType?: string): boolean` returning `true` when the file has a `.pdf` extension or `application/pdf` MIME type.
  - Create `getInitialExtractionStatus(name: string, mimeType?: string): ExtractionStatus` returning `"pending"` for `.pdf` files and `"skipped"` for Excel (`.xlsx`, `.xlsm`, `.xls`, `.xlsb`, `.csv`), Word (`.docx`, `.doc`), and image files.
  - Create `getProjectExtractionProgress(files: FileItem[]): { completed: number; totalPdfs: number; isExtracting: boolean; failed: number }` to compute PDF extraction progress cleanly.

---

## Task Group 2: Kaunty Extraction API Proxy & Client Adapter
- [x] **2.1 Create Next.js API Proxy Route (`src/app/api/extract/route.ts`)**
  - Target `process.env.KAUNTY_EXTRACTION_API_URL || "https://kaunty-api-72527471091.us-central1.run.app"`.
  - Support `POST /api/extract` accepting either:
    1. `multipart/form-data` with a `file` binary blob, OR
    2. `application/json` with `{ fileUrl, fileName, mimeType }` (server-side fetches the PDF bytes from `fileUrl` and wraps them in a `Blob` / `FormData`).
  - Forward `multipart/form-data` (`file`) to `POST https://kaunty-api-72527471091.us-central1.run.app/extract`.
  - Return the parsed `ETIMSInvoiceCanonical` JSON on `200 OK`, or a structured `{ error, detail }` JSON response on `400`/`422`/`502` or network errors.
- [x] **2.2 Create Extraction Client Adapter (`src/lib/services/kaunty-extraction-client.ts`)**
  - Implement `extractPdfWithKaunty(options: { file?: File; fileUrl?: string; fileName: string; mimeType?: string }): Promise<ETIMSInvoiceCanonical>`.
  - Send `FormData` when an in-memory `File` object is present, or JSON `{ fileUrl, fileName, mimeType }` when extracting an existing persisted document via its Firebase Storage `url` / `downloadUrl`.
  - Implement deterministic mock extraction generator `buildMockETIMSExtraction(file: FileItem): ETIMSInvoiceCanonical` for `MockAccountingService` parity.

---

## Task Group 3: Service Contract, Sequential Queue & Colocated Firestore Persistence
- [x] **3.1 Extend `IAccountingService` (`src/lib/services/accounting-service.ts`)**
  - Add `extractDocument(fileId: string, clientId: string, monthProjectId: string, userId?: string): Promise<FileItem>`.
  - Add `processProjectDocumentExtractions(clientId: string, monthProjectId: string, onFileUpdated?: (file: FileItem) => void, userId?: string): Promise<void>`.
- [x] **3.2 Update `FirebaseAccountingService` (`src/lib/services/firebase-accounting-service.ts`)**
  - In `uploadFile`:
    - Set initial `extractionStatus: getInitialExtractionStatus(input.name, input.mimeType)` (`"pending"` for `.pdf`, `"skipped"` for Excel and other formats).
    - Cache the in-memory `File` object temporarily in a short-lived `Map<string, File>` keyed by `docId` so the subsequent extraction call can upload the binary directly without re-downloading from Storage, then release it once extracted.
    - Persist `extractionStatus` in Firestore at `users/{userId}/clients/{clientId}/projects/{projectId}/documents/{docId}`.
  - Implement `extractDocument`:
    - Skip immediately if `!isPdfInvoiceFile(doc.name, doc.mimeType)`.
    - Update the Firestore document at `users/{userId}/clients/{clientId}/projects/{projectId}/documents/{docId}` with `{ extractionStatus: "extracting" }`.
    - Call `extractPdfWithKaunty(...)`.
    - On success, update the exact same Firestore document with `{ extractionStatus: "completed", extractionData: payload, extractedAt: new Date().toISOString(), extractionError: deleteField() }`.
    - On failure, update the Firestore document with `{ extractionStatus: "failed", extractionError: message }`.
  - Implement `processProjectDocumentExtractions`:
    - Guard with an active per-project queue lock (`Set<string>`) so concurrent uploads or mounts for the same `projectId` never run parallel extraction loops.
    - Re-check for newly landed `pending` `.pdf` documents in a `while` loop until all pending PDFs in the project have been processed one by one.
- [x] **3.3 Update `MockAccountingService` & Seed Data (`src/lib/services/mock-accounting-service.ts` & `src/lib/mock-data/seed.ts`)**
  - Populate `extractionStatus` (`"completed"` with sample `extractionData` or `"pending"` for `.pdf` seed files; `"skipped"` for `.xlsm`/`.xlsx` seed files).
  - In `MockAccountingService.uploadFile`: set `extractionStatus` to `"pending"` for `.pdf` and `"skipped"` for non-PDF files.
  - Implement `extractDocument` and `processProjectDocumentExtractions` in `MockAccountingService` with a realistic sequential delay (`~600ms` per PDF) and deterministic `ETIMSInvoiceCanonical` data saved to the local mock store.

---

## Task Group 4: Context Orchestration & Minimalist Progress UI
- [x] **4.1 Integrate Background Queue Trigger in `AccountingProvider` / Project View**
  - Ensure that uploading one or multiple documents to a project automatically triggers `processProjectDocumentExtractions(clientId, projectId)` in the background without blocking the upload modal from closing.
  - Ensure that opening a project view with any `pending` (or legacy unextracted `.pdf`) documents automatically runs `processProjectDocumentExtractions(clientId, projectId)` and streams row state updates into the view.
- [x] **4.2 Render Quiet Extraction Progress Counter (`/clients/[clientId]/months/[monthId]`)**
  - In the Nested Project View header (alongside the project title / toolbar and the single primary CTA `+ New Documents`), display the quiet progress indicator when `totalPdfs > 0`:
    - Format: `{completed}/{totalPdfs} extracted` (e.g., `1/10 extracted`, `3/3 extracted`) in quiet secondary text (`13px–14px`, `tabular-nums`, `--text-secondary`, subtle `1px` border pill or inline metadata matching `specs/constitution.md`).
  - Strictly omit any raw extracted data tables, JSON dumps, or noisy per-field invoice cards from the document list and preview modal.

---

## Task Group 5: Verification & Quality Gates
- [x] **5.1 Static Type, Lint & Production Build Verification**
  - Run `npx tsc --noEmit` to confirm zero TypeScript errors.
  - Run `npm run lint` to verify zero ESLint errors.
  - Run `npm run build` to verify clean Next.js 16 production compilation including `/api/extract`.
- [x] **5.2 End-to-End Extraction & UI Discipline Verification**
  - Verify `.pdf` upload triggers `pending` → `extracting` → `completed` sequentially one document at a time.
  - Verify `.xlsx` / `.xlsm` upload is immediately marked `skipped` and excluded from the extraction counter denominator.
  - Verify the project view displays `{completed}/{totalPdfs} extracted` and hides raw `extractionData`.
  - Check off Phase 8 items in `specs/roadmap.md`.

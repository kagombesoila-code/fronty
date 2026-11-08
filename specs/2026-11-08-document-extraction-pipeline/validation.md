# Validation & Acceptance Criteria: Document Extraction Pipeline & Minimalist Progress Tracking (Phase 8)

## 1. Verification Strategy & Objectives

This document defines the validation criteria required to verify that **Phase 8: Document Extraction Pipeline & Minimalist Progress Tracking** satisfies all functional, architectural, and visual restraint requirements in `requirements.md`, `specs/roadmap.md`, `specs/mission.md`, `specs/tech-stack.md`, and `specs/constitution.md`, and is ready to be merged.

Verification covers:
1. **Format-Driven Eligibility (Zero Manual Classification)**: Confirming `.pdf` files are automatically queued as invoices (`pending`) while Excel (`.xlsx`, `.xlsm`, `.xls`, `.csv`) and other non-PDF formats are marked `skipped` with zero user prompts.
2. **Kaunty API Integration (`POST /extract`)**: Confirming the Next.js API proxy (`/api/extract`) and extraction client send `multipart/form-data` (`file`) to `https://kaunty-api-72527471091.us-central1.run.app/extract` and parse the `ETIMSInvoiceCanonical` response.
3. **Sequential 1-by-1 Processing Queue**: Confirming multiple PDFs dropped into a project are processed sequentially one document at a time in the background without blocking the UI, and auto-resume if a project is opened with `pending` PDFs.
4. **Colocated Firestore Persistence**: Confirming `extractionData`, `extractionStatus`, `extractedAt`, and `extractionError` are written directly to `users/{userId}/clients/{clientId}/projects/{projectId}/documents/{docId}`.
5. **Minimalist Progress UI & Anti-Slop Discipline**: Confirming the project header displays `{completed}/{totalPdfs} extracted` when `totalPdfs > 0`, hides the counter when `totalPdfs === 0`, and never renders raw extracted JSON or invoice line-item tables in the UI.

---

## 2. Acceptance Criteria Matrix

| ID | Criterion | Validation Method | Expected Result | Pass/Fail |
|:---|:---|:---|:---|:---|
| **AC-1** | Format-Driven Eligibility | Upload a batch containing `.pdf` invoices and `.xlsm`/`.xlsx` Excel workbooks | `.pdf` files initialize with `extractionStatus: "pending"`; Excel files initialize with `extractionStatus: "skipped"`. No classification prompt is shown. | [x] |
| **AC-2** | Sequential 1-by-1 Loop Execution | Upload 3 `.pdf` documents simultaneously into a project | Queue processes files strictly one at a time (`doc 1` completes before `doc 2` transitions to `extracting`). | [x] |
| **AC-3** | Kaunty API Proxy & Multipart Transport | Invoke `POST /api/extract` with a PDF binary or storage `fileUrl` | Route forwards `multipart/form-data` (`file`) to `https://kaunty-api-72527471091.us-central1.run.app/extract` and returns normalized `ETIMSInvoiceCanonical` JSON (or structured error). | [x] |
| **AC-4** | Colocated Firestore Persistence | Inspect `users/{userId}/clients/{clientId}/projects/{projectId}/documents/{docId}` after extraction | The exact same document record contains `extractionStatus: "completed"`, `extractedAt`, and `extractionData` (`ETIMSInvoiceCanonical`). | [x] |
| **AC-5** | Minimalist Progress Counter (`1/10 extracted`) | Observe the Nested Project View header while PDFs are extracting | Counter displays `{completed}/{totalPdfs} extracted` (e.g., `1/3 extracted` → `2/3 extracted` → `3/3 extracted`), counting only `.pdf` documents in the denominator. | [x] |
| **AC-6** | PDF-Only Counter Visibility | Open a project containing only `.xlsm` / `.xlsx` or `.docx` files (`0` PDFs) | Extraction counter is hidden (never displays `0/0 extracted`). | [x] |
| **AC-7** | Anti-Slop Raw Data Concealment | Inspect project file list rows and open the File Preview Modal for an extracted `.pdf` | Raw extracted fields (line items, tax breakdown tables, KRA PINs, raw JSON) are not displayed anywhere in the UI. | [x] |
| **AC-8** | Auto-Resume Pending PDFs on Mount | Open a project that already has `.pdf` files with `extractionStatus: "pending"` | Background loop automatically starts on project load and processes remaining `pending` PDFs sequentially. | [x] |
| **AC-9** | Graceful Failure Handling | Simulate an extraction error (corrupt PDF or upstream `400`/`502`) | Document transitions to `extractionStatus: "failed"` with `extractionError` persisted on the document, and the queue continues to the next `.pdf` without crashing. | [x] |
| **AC-10** | Dual-Mode Parity (`Mock` & `Firebase`) | Run workflow in both `NEXT_PUBLIC_DATA_SOURCE=mock` and `firebase` | Both adapters execute the sequential loop, persist `extractionData` on `FileItem`, and incrementally update the `{completed}/{totalPdfs} extracted` counter. | [x] |

---

## 3. Automated & Static Quality Gates

All static checks and production builds must pass with zero errors before merging:

### 3.1 TypeScript Strict Check
```bash
npx tsc --noEmit
```
- **Expected Result**: Zero TypeScript errors across `src/types`, `src/lib/services`, `src/app/api/extract`, and UI components.

### 3.2 ESLint Verification
```bash
npm run lint
```
- **Expected Result**: Zero ESLint errors or warnings.

### 3.3 Next.js Production Build
```bash
npm run build
```
- **Expected Result**: Clean Next.js 16 production build with `/api/extract` and all workspace routes compiling cleanly.

---

## 4. Manual Verification Walkthrough

1. **Open Nested Project View**:
   - Navigate to a project (`/clients/[clientId]/months/[monthId]`).
   - Confirm that if PDFs exist in the project, the subtle `{completed}/{totalPdfs} extracted` indicator appears in the project header next to the title/toolbar, while `+ New Documents` remains the single primary CTA.
2. **Upload Mixed Format Batch (`+ New Documents`)**:
   - Click `+ New Documents` and upload 1 Macro-Enabled Excel workbook (`PreFilled_Template_2026.xlsm`) and 2 PDF invoices (`Vendor_Invoice_INV-1049.pdf`, `Client_Billing_092026.pdf`).
   - Verify the upload modal closes cleanly without asking for document categories or classification tags.
3. **Observe Sequential Progress Updates**:
   - Watch the header counter increment sequentially as each PDF finishes extraction (`0/2 extracted` → `1/2 extracted` → `2/2 extracted`), confirming the `.xlsm` file is excluded from the denominator.
4. **Verify UI Restraint & File Preview**:
   - Confirm document rows remain uniform and uncluttered (showing only icon, file name, file type label, file size, and Delete button).
   - Click an extracted PDF row to open the File Preview Modal and confirm it displays the clean PDF preview without raw JSON or extracted field tables.
5. **Verify Colocated Persistence**:
   - Inspect the document record in Firestore (`users/{userId}/clients/{clientId}/projects/{projectId}/documents/{docId}`) or local storage (`MockAccountingService`) and verify `extractionStatus: "completed"`, `extractedAt`, and `extractionData` are stored directly on the document.

---

## 5. Merge Readiness Checklist

- [x] Branch `feat/document-extraction-pipeline` created and active.
- [x] Specification files committed in `specs/2026-11-08-document-extraction-pipeline/` (`requirements.md`, `plan.md`, `validation.md`).
- [x] All numbered task groups in `plan.md` implemented and checked off.
- [x] Quality gates pass (`npx tsc --noEmit`, `npm run lint`, `npm run build`).
- [x] All Acceptance Criteria (`AC-1` through `AC-10`) verified.

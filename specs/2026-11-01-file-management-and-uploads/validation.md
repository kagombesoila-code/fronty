# Validation & Acceptance Criteria: File Management & Upload Interface (Firebase Storage & Cloud Firestore)

## 1. Verification Strategy & Objectives
This document defines the validation criteria required to verify that **Phase 4: File Management & Upload Interface** (backed by **Firebase Cloud Storage** and **Cloud Firestore**) is complete, meets all functional and UX specifications in `requirements.md`, and is ready to be merged.

Verification covers:
1. **Firebase Cloud Storage & Firestore Persistence**: Real binary uploads via `uploadBytesResumable` to `clients/{clientId}/{monthProjectId}/{category}/{fileId}_{fileName}`, metadata persistence in Firestore `clients/{clientId}/monthProjects/{monthProjectId}/files/{fileId}`, and atomic updates to `monthProject.fileCounts`.
2. **Inline & Modal Drag-and-Drop Uploads**: Multi-file selection, extension/size validation, and real-time upload progress bars.
3. **Cross-Category Search & Filter View**: Instant filtering by filename/notes and category quick-filter pills, switching smoothly between the unified results table and the Windows-style collapsible folder tree.
4. **File Actions (Preview, Download, Delete)**: Document preview modal (rendering live Firebase Storage images/PDFs + structured spreadsheet views), Firebase Storage file downloads, and delete confirmation modal (`deleteObject` + `deleteDoc`).
5. **Closed Period Lock**: Disabling file uploads and deletions when a month project is in the `Closed` status while keeping preview and download accessible.

---

## 2. Acceptance Criteria Matrix

| ID | Criterion | Validation Method | Expected Result | Pass/Fail |
|:---|:---|:---|:---|:---|
| **AC-1** | Inline Category Dropzone Upload (Firebase Storage + Firestore) | Expand any category folder in an Open month project and drop/select valid files (`.pdf`, `.xlsx`, `.csv`, `.png`, `.jpg`) | File uploads to Firebase Storage with a `0% -> 100%` progress bar, metadata and `downloadUrl` save to Firestore, file appears in the folder list, category & total file counters increment in Firestore & UI, and Sonner toast confirms upload. | [x] |
| **AC-2** | Global "+ Upload Files" Modal | Click `+ Upload Files` in workspace toolbar, choose a category, add notes, and select multiple files | Modal displays per-file Firebase upload progress bars, stores files in Firebase Storage & Firestore under the selected category, updates counters, and closes cleanly. | [x] |
| **AC-3** | File Type & Size Validation | Attempt to upload an unsupported file extension (e.g. `.exe` or `.mp4`) or a file > 25 MB | Upload is rejected before hitting Firebase Storage with a clear validation error message and toast. | [x] |
| **AC-4** | Document Preview Modal | Click the **Preview** action on an uploaded PDF, Spreadsheet (`.xlsx`/`.csv`), or Image file | Preview modal opens showing Firestore metadata, Firebase `storagePath`, notes, and a live preview (for uploaded images/PDFs) or structured preview sheet, with a working Download button. | [x] |
| **AC-5** | Firebase Storage File Download | Click **Download** on any file row or inside the preview modal | Browser downloads the file from Firebase Storage (or fallback blob for seed data) with `file.name` and displays a confirmation toast. | [x] |
| **AC-6** | Delete File (Storage + Firestore) & Counter Sync | Click **Delete** on a file row and confirm in the modal | File binary is deleted from Firebase Storage, metadata document is deleted from Firestore, category & workspace total counters decrement by 1, and toast confirms deletion. | [x] |
| **AC-7** | Cross-Category Instant Search | Type a filename or keyword into the workspace search bar | View switches to the Unified Categorized File Table showing matching files across all folders with category badges; clearing search returns to the collapsible folder tree. | [x] |
| **AC-8** | Category Quick-Filter Pills | Click a category filter pill (e.g., `Invoices` or `Bank Statements`) | View filters to show only files in that category; clicking `All Folders` returns to the collapsible category folder accordion. | [x] |
| **AC-9** | Closed Period Upload/Delete Lock | Change month project status to `Closed` (confirming Close Guard) | Status updates in Firestore; `+ Upload Files` button, inline folder dropzones, and file **Delete** buttons are disabled/locked with a clear indicator, while **Preview** and **Download** remain active. Reopening the period re-enables uploads and deletes. | [x] |

---

## 3. Automated & Static Quality Gates

All static analysis and production build checks must pass with zero errors before merging:

### 3.1 TypeScript Strict Verification
```bash
npx tsc --noEmit
```
- **Expected**: Zero TypeScript compilation or type errors.

### 3.2 ESLint Verification
```bash
npm run lint
```
- **Expected**: Zero lint errors or warnings.

### 3.3 Production Build Verification
```bash
npm run build
```
- **Expected**: Next.js 16 production build succeeds cleanly across all static and dynamic routes.

---

## 4. Manual Verification Walkthrough

Run `npm run dev` and open `http://localhost:3000/clients/client-acme/months/mp-acme-2026-10` (Acme Logistics LLC — October 2026):

1. **Test Inline Category Upload to Firebase Storage & Firestore**:
   - In the expanded **Bank Statements** folder, click the inline dropzone or drag a `.pdf`, `.png`, or `.csv` file into it.
   - Verify the upload progress bar reaches 100%, the new file is uploaded to Firebase Storage and saved in Firestore, appears at the top of **Bank Statements**, and the folder badge count increases.
   - Refresh the browser page to confirm the uploaded file and updated counter persist from Cloud Firestore.
2. **Test "+ Upload Files" Modal**:
   - Click `+ Upload Files` in the Explorer toolbar.
   - Select **Invoices** as the target category, enter a note (e.g., *"Q4 freight vendor batch"*), and select 1–2 files.
   - Click Upload, watch the progress bars complete, and verify the **Invoices** counter increments.
3. **Test Search & Category Quick-Filter**:
   - Type `"Chase"` (or the name of the file you just uploaded) into the search bar. Verify the Unified File Explorer Table renders matching files with their category badge.
   - Clear the search bar and click the **Receipts & Expenses** filter pill. Verify only receipt files are shown.
   - Click **All Folders** to return to the Windows-style collapsible category folder tree.
4. **Test Preview, Download, and Delete**:
   - Click **Preview** (eye icon) on your newly uploaded file; verify the preview modal renders the live Firebase Storage file (and metadata/storage path).
   - Click **Download** inside the modal or on the row; verify the browser downloads the file.
   - Click **Delete** (trash icon) on the uploaded test file, confirm in the dialog, and verify the file is removed from Firebase Storage and Firestore and the folder count decrements.
5. **Test Closed Period Lock**:
   - Use the Month Status Dropdown in the workspace header to set the status to **Closed** (confirm in the Close Guard dialog).
   - Verify the `+ Upload Files` button and inline dropzone indicate that the period is closed and cannot accept new uploads, and file delete buttons are disabled.
   - Switch status back to **Open** or **In Review** and verify upload and delete controls are immediately re-enabled.

---

## 5. Merge Readiness Checklist
- [ ] Branch `feat/file-management-and-uploads` created and active.
- [ ] Specification files created and updated for Firebase Storage & Firestore in `specs/2026-11-01-file-management-and-uploads/` (`requirements.md`, `plan.md`, `validation.md`).
- [ ] All task groups in `plan.md` implemented and checked off.
- [ ] `npx tsc --noEmit`, `npm run lint`, and `npm run build` pass with zero errors.
- [ ] All Acceptance Criteria (`AC-1` through `AC-9`) verified against Firebase Storage & Cloud Firestore.

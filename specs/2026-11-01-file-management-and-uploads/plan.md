# Implementation Plan: File Management & Upload Interface (Firebase Storage & Cloud Firestore)

This implementation plan details the step-by-step execution of **Phase 4: File Management & Upload Interface**, backed by **Firebase Cloud Storage** and **Cloud Firestore** (`src/lib/firebase.ts`), organized into numbered task groups.

---

## Task Group 1: Firebase Storage & Firestore Service Layer + File Utilities
- [x] **1.1 Domain Contract Updates for Real File Uploads & Progress**
  - Update `UploadFileInput` in `src/types/file-item.ts` to include the raw browser `file?: File` object alongside metadata fields.
  - Update `IAccountingService` in `src/lib/services/accounting-service.ts` so `uploadFile(input: UploadFileInput, onProgress?: (percentage: number) => void): Promise<FileItem>` and `deleteFile(fileId: string, clientId?: string, monthProjectId?: string): Promise<void>` support real-time progress callbacks and hierarchical Firestore lookups.
- [x] **1.2 Firebase Accounting Service (`Firestore` + `Firebase Storage`)**
  - Create `src/lib/services/firebase-accounting-service.ts` implementing `IAccountingService` using `db` and `storage` from `src/lib/firebase.ts`:
    - **Firestore Hierarchy**: `clients/{clientId}`, `clients/{clientId}/monthProjects/{monthProjectId}`, and `clients/{clientId}/monthProjects/{monthProjectId}/files/{fileId}`.
    - **Auto-Seeding**: If Firestore has no clients on initial load (or when `resetToSeed()` is called), batch-seed `INITIAL_CLIENTS`, `INITIAL_MONTH_PROJECTS`, and `INITIAL_FILES` into Firestore.
    - **Firebase Cloud Storage Upload (`uploadFile`)**:
      - Build storage reference at `clients/{clientId}/{monthProjectId}/{category}/{fileId}_{sanitizedFileName}`.
      - Upload the binary `File` via `uploadBytesResumable(storageRef, file, { contentType: input.mimeType })`, reporting real-time progress `(snapshot.bytesTransferred / snapshot.totalBytes) * 100` to `onProgress`.
      - Retrieve the live `downloadUrl` via `getDownloadURL(uploadTask.snapshot.ref)`.
      - Persist the `FileItem` document in Cloud Firestore and atomically increment `fileCounts[category]` and `fileCounts.total` on the parent `monthProject` document.
    - **Firebase Cloud Storage & Firestore Delete (`deleteFile`)**:
      - Delete the underlying binary object in Firebase Storage via `deleteObject(ref(storage, file.storagePath))` (ignoring `storage/object-not-found` for seed records).
      - Delete the Firestore `FileItem` document and decrement `fileCounts[category]` and `fileCounts.total` on the parent `monthProject` document.
  - Wire `AccountingProvider` in `src/lib/context/accounting-context.tsx` to use `firebaseAccountingService` as the active service and expose `uploadFile(input, onProgress)` and `deleteFile(fileId, clientId, monthProjectId)`.
- [x] **1.3 File Validation & Download Helpers**
  - Create `src/lib/file-utils.ts`:
    - Define allowed extensions (`.pdf`, `.xlsx`, `.xls`, `.csv`, `.png`, `.jpg`, `.jpeg`, `.docx`), MIME type inference, and max file size (`25 MB`).
    - Implement `validateFileForUpload(file: File, category?: FileCategory)` returning validation status and clear error messages.
  - Create `src/lib/file-download.ts`:
    - Implement `triggerFileDownload(file: FileItem)` that downloads from the live Firebase Storage `file.downloadUrl` (or synthesizes a fallback `Blob` for seed records without a live URL) and triggers a native browser download with `file.name`.

---

## Task Group 2: Drag-and-Drop File Uploader & Upload Modal
- [x] **2.1 Reusable Drag-and-Drop File Dropzone Component**
  - Create `src/components/files/file-dropzone.tsx`:
    - Interactive dropzone supporting drag-enter, drag-over, drag-leave, drop, and click-to-browse via a hidden `<input type="file" multiple />`.
    - Accepts `category: FileCategory`, `clientId`, `monthProjectId`, `disabled?: boolean` (for closed periods), and `onUploadComplete` callback.
    - Streams real-time upload progress (`0% - 100%`) from Firebase Storage's `uploadBytesResumable` for each queued file.
    - Validates file extensions and sizes with immediate inline feedback and Sonner toasts.
- [x] **2.2 Global "+ Upload Files" Modal**
  - Create `src/components/files/upload-files-modal.tsx`:
    - Accessible modal dialog triggered from the Month Project Workspace header/toolbar.
    - Category selector dropdown (`bank_statements`, `invoices`, `receipts`, `payroll`, `tax`, `general`) defaulting to the currently active/expanded category.
    - Optional accountant notes input field saved with the Firestore `FileItem` metadata.
    - Multi-file drag-and-drop selection with real-time Firebase Storage transfer progress bars and batch upload execution.

---

## Task Group 3: File Actions (Preview, Firebase Download, Delete Confirmation)
- [x] **3.1 Live + Rich Document Preview Modal**
  - Create `src/components/files/file-preview-modal.tsx`:
    - Displays file metadata header (filename, category badge, formatted file size, upload timestamp, uploader, Firebase `storagePath`, and notes).
    - Renders live content from Firebase Storage `downloadUrl` when available (native `<img>` preview for uploaded images, embedded `<iframe />` / `"Open Original"` for PDFs) and rich structured financial/spreadsheet previews for `.xlsx`/`.csv` and seed items.
    - Includes direct **Download File** button and **Delete File** button (if period is not closed).
- [x] **3.2 Delete File Confirmation Dialog**
  - Create `src/components/files/delete-file-modal.tsx`:
    - Destructive confirmation modal displaying the target file's name, category, and size.
    - Warns that deleting the file permanently removes it from Firebase Cloud Storage and Cloud Firestore and decrements the folder file count.
    - Calls `deleteFile` on confirmation, triggers a Sonner toast, and refreshes the workspace file state.

---

## Task Group 4: Unified Search, Cross-Category Filter & Explorer Integration
- [x] **4.1 Search & Category Filter Toolbar**
  - Create `src/components/files/file-explorer-toolbar.tsx`:
    - Instant search input filtering by file name, notes, or uploader.
    - Category quick-filter pills (`All Folders` + the 6 standardized `FileCategory` pills with live counts).
    - `+ Upload Files` primary action button (disabled with lock badge if `monthProject.status === "closed"`).
- [x] **4.2 Unified Categorized File Explorer Table**
  - Create `src/components/files/categorized-file-table.tsx`:
    - Rendered when a search query is active or a specific category filter pill is selected.
    - Columns: File Name & Type Icon, Category Badge, Size, Uploaded Date & Uploader, and Actions (Preview, Download, Delete).
    - Empty search/filter state with a 1-click `"Reset to Folder Tree"` button.
- [x] **4.3 Enhance Collapsible Category Folder Explorer & File List**
  - Update `src/components/folders/category-file-list.tsx`:
    - Add row action buttons (**Preview**, **Download**, **Delete**) to every file item.
    - Respect `isPeriodClosed` by disabling delete when the period is marked `closed`.
  - Update `src/components/folders/category-empty-folder.tsx` and `src/components/folders/category-folder-explorer.tsx`:
    - Integrate the inline `<FileDropzone />` inside the expanded category folder panel (or display a locked period notice when `monthProject.status === "closed"`).
    - Wire up `<FileExplorerToolbar />`, `<CategorizedFileTable />`, `<UploadFilesModal />`, `<FilePreviewModal />`, and `<DeleteFileModal />` into the Month Workspace flow.

---

## Task Group 5: Quality Gates & End-to-End Verification
- [x] **5.1 Static Type & Lint Verification**
  - Run `npx tsc --noEmit` to confirm zero TypeScript errors across all new and updated files.
  - Run `npm run lint` to verify clean code formatting and React 19 / Next.js 16 compliance.
- [x] **5.2 Production Build Check**
  - Run `npm run build` to verify clean Next.js production compilation.
- [x] **5.3 End-to-End Functional Verification (Firestore & Firebase Storage)**
  - Verify inline drag-and-drop file upload and global "+ Upload Files" modal upload files to Firebase Storage (`clients/{clientId}/{monthProjectId}/{category}/...`) and save metadata to Cloud Firestore.
  - Verify live category and workspace file counter updates in Firestore and UI on upload and delete.
  - Verify cross-category search and category filter pills switch cleanly between the unified table and the collapsible folder tree.
  - Verify preview modal, file download from Firebase Storage, delete confirmation modal (removing from Storage & Firestore), and closed period lock behavior.

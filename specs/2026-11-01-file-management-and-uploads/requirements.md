# Requirements: File Management & Upload Interface (Firebase Storage & Cloud Firestore)

## 1. Context & Background
This feature represents **Phase 4** of the Accounting Firm Document Management Platform workspace as outlined in `specs/roadmap.md`.

In Phase 1–3, the design system, domain contracts, Client Directory CRUD, Month Project workspace (`/clients/[clientId]/months/[monthId]`), and the Windows file system-inspired collapsible category folder explorer were built. The project now includes the Firebase SDK (`firebase` v13) and initialized `db` (Cloud Firestore) and `storage` (Firebase Cloud Storage) instances in `src/lib/firebase.ts`.

Phase 4 delivers the complete **File Management & Upload Interface** backed by **Firebase Cloud Storage** and **Cloud Firestore**. Accountants can drag and drop working papers directly into any expanded category folder or upload via a global modal, track real-time Firebase Storage transfer progress (`uploadBytesResumable`), persist file metadata and category file counts in Cloud Firestore (`clients/{clientId}/monthProjects/{monthProjectId}/files/{fileId}`), search and filter across all 6 financial categories, preview live uploaded documents (PDFs, images, spreadsheets), download files via their Firebase Storage `downloadUrl`, and delete files from both Firebase Storage (`deleteObject`) and Firestore (`deleteDoc`)—all while enforcing period close locks when a month project is marked `Closed`.

---

## 2. Scope & Objectives

### In-Scope
1. **Firebase Cloud Storage & Firestore Service Integration**:
   - **Firebase Service Implementation (`FirebaseAccountingService` / Service Layer)**:
     - Connects `IAccountingService` to Cloud Firestore (`db`) and Firebase Cloud Storage (`storage`) from `src/lib/firebase.ts`.
     - **Storage Path Convention**: Stores uploaded binaries at `clients/{clientId}/{monthProjectId}/{category}/{fileId}_{sanitizedFileName}`.
     - **Resumable Upload & Progress (`uploadBytesResumable`)**: Streams real-time byte transfer progress (`bytesTransferred / totalBytes * 100`) to the UI progress bars and retrieves the permanent `getDownloadURL` upon completion.
     - **Firestore Metadata & Atomic Counter Sync**: Writes the `FileItem` document to `clients/{clientId}/monthProjects/{monthProjectId}/files/{fileId}` (or synced collection) and atomically updates `monthProject.fileCounts[category]` and `monthProject.fileCounts.total` in Firestore.
     - **Storage & Firestore Deletion**: Deletes the binary object from Firebase Storage (`deleteObject(ref(storage, file.storagePath))`), removes the Firestore metadata document (`deleteDoc`), and decrements the parent month project's `fileCounts`.
2. **Dual-Entry Drag-and-Drop File Upload System**:
   - **Inline Category Dropzone**: Embedded directly inside each expanded category folder section in `<CategoryFolderExplorer />` (and integrated into empty folder states), pre-bound to that folder's `FileCategory`.
   - **Global "+ Upload Files" Modal**: Triggered from the Month Workspace Header / Explorer toolbar, allowing accountants to select target category (`bank_statements`, `invoices`, `receipts`, `payroll`, `tax`, `general`), add optional accountant notes, and drop multiple files at once.
   - **Multi-File Validation**: Enforces allowed extensions (`.pdf`, `.xlsx`, `.xls`, `.csv`, `.png`, `.jpg`, `.jpeg`, `.docx`) and maximum file size limit (`25 MB` per file) with clear inline error feedback before initiating Firebase Storage uploads.
   - **Real-Time Upload Progress Bars**: Visual progress bars (`0% → 100%`) per file driven by Firebase Storage's `uploadBytesResumable` state observer (`state_changed`), with fallback support if offline/seed data is viewed.
3. **Unified Search Bar & Cross-Category Filter View**:
   - **Search & Filter Toolbar**: Placed at the top of the Month Project Workspace explorer.
   - **Instant Search Input**: Filters files in real time by filename, notes, or uploader name.
   - **Category Quick-Filter Pills**: `"All Folders"`, `"Bank Statements"`, `"Invoices"`, `"Receipts & Expenses"`, `"Payroll Records"`, `"Tax & Compliance"`, and `"General / Working Papers"`.
   - **Adaptive View Switching**:
     - When no search query is active and `"All Folders"` is selected, displays the **Windows File System-Inspired Collapsible Category Folder Accordion**.
     - When a search query is typed or a specific category filter pill is selected, smoothly transitions to a **Unified Categorized File Explorer Table** showing all matching files across the period with category badges, file sizes, timestamps, and action buttons, plus a 1-click `"Reset to Folder Tree"` button.
4. **Categorized File Row & Explorer Table Enhancements**:
   - Displays file type icon & color badge (PDF, Spreadsheet, Image, Document), filename, optional notes, category badge (in unified view), formatted size (KB/MB), upload date, and uploader name.
   - Action toolbar on each file row: **Preview**, **Download**, and **Delete**.
5. **File Actions (Live + Rich Document Preview, Firebase Download, Delete Confirmation)**:
   - **Document Preview Modal**:
     - **Live Firebase Storage Preview**: When a file has a live `https://firebasestorage.googleapis.com/...` `downloadUrl`, renders native in-browser previews (`<iframe>` / `<object>` for PDFs, `<img>` for PNG/JPG images) alongside rich structured previews for spreadsheets (`.xlsx`, `.csv`) and seed documents.
     - Includes full file metadata (Firestore ID, Firebase Storage path, MIME type, size, uploader, timestamp) and a direct **Download** button.
   - **File Download**: Downloads the file directly from its Firebase Cloud Storage `downloadUrl` (or synthesizes a fallback `Blob` for seed data) and triggers a native browser file save with a Sonner toast confirmation.
   - **Delete File Confirmation Modal**: Prompts the accountant before permanently deleting the file from Firebase Cloud Storage and Cloud Firestore, warning that category and period file counters will be decremented.
6. **Closed Period Lock Enforcement**:
   - When a Month Project has status `closed` in Firestore, file uploads and file deletions are locked/disabled across the header upload button, inline folder dropzones, and file row delete actions.
   - Displays a clear lock indicator banner/tooltip informing the CPA that the period is finalized (re-opening the period via the status dropdown updates Firestore and immediately restores upload/delete capabilities).

### Out-of-Scope
- AI OCR extraction or automated document classification (Excluded per `specs/mission.md`).

---

## 3. Key Architectural & UX Decisions

### Decision 1: Firebase Cloud Storage + Cloud Firestore Persistence
- **Decision**: Use the initialized `storage` and `db` instances in `src/lib/firebase.ts` to upload real `File` binaries to Firebase Cloud Storage (`uploadBytesResumable`, `getDownloadURL`, `deleteObject`) and store/query `Client`, `MonthProject`, and `FileItem` documents in Cloud Firestore (`clients/{clientId}/monthProjects/{monthProjectId}/files/{fileId}`).
- **Rationale**: User explicitly specified that Phase 4 will use **Firebase Storage and Firestore**. Passing the raw browser `File` object into `UploadFileInput` allows `uploadBytesResumable` to stream real bytes to `bonga-fad5d.firebasestorage.app` and persist the resulting `downloadUrl` and `storagePath` in Firestore.

### Decision 2: Inline Category Dropzone + Top-Level Upload Modal
- **Decision**: Provide both an inline drag-and-drop zone inside the currently expanded category folder and a `+ Upload Files` button in the workspace header/toolbar that opens an upload modal with a category selector.
- **Rationale**: User selected *"Inline Dropzone + Upload Modal (Recommended)"*. Dropping files directly into an expanded folder (e.g., *Bank Statements*) requires zero extra clicks, while the header `+ Upload Files` modal supports rapid batch uploads to any category.

### Decision 3: Unified Search & Filter View with Automatic Tree/Table Switching
- **Decision**: Place a search bar and category filter pills above the Explorer. When searching or filtering by a specific category pill, display matching files in a unified Categorized File Explorer Table; when search/filters are cleared, display the Windows-style collapsible category folder tree.
- **Rationale**: User selected *"Unified Search Bar & Filter View (Recommended)"*. Preserves the Windows Explorer single-expanded accordion for browsing folders while providing a flat, high-density table when searching across categories.

### Decision 4: Live + Rich Document Preview, Storage Download & Closed Period Lock
- **Decision**: Support live previews for Firebase Storage URLs (native image and PDF rendering plus structured table previews for spreadsheets/seed files), download files from Firebase Storage, require confirmation before deleting files from Storage + Firestore, and lock uploads/deletions when a month project is marked `closed`.
- **Rationale**: User selected *"Rich Mock Preview + Closed Period Lock (Recommended)"* updated for Firebase Storage & Firestore. Combining live Firebase `downloadUrl` rendering with rich fallback previews ensures both newly uploaded cloud files and any initial seed records preview and download seamlessly.

---

## 4. Detailed Functional Specifications

### 4.1 Firebase Storage & Firestore Data Flow (`src/lib/services/firebase-accounting-service.ts`)
- **Firestore Hierarchy**:
  - `clients/{clientId}`
  - `clients/{clientId}/monthProjects/{monthProjectId}`
  - `clients/{clientId}/monthProjects/{monthProjectId}/files/{fileId}`
- **Firebase Storage Path**:
  - `clients/{clientId}/{monthProjectId}/{category}/{fileId}_{sanitizedFileName}`
- **Upload Flow**:
  1. `UploadFileInput` accepts the browser `file?: File` object alongside `clientId`, `monthProjectId`, `category`, `name`, `sizeBytes`, `mimeType`, and optional `notes`.
  2. Uploads `input.file` to Firebase Storage using `uploadBytesResumable(storageRef, input.file, { contentType: input.mimeType })`.
  3. Emits real-time progress percentages (`0–100%`) via `onProgress?.(pct)`.
  4. Retrieves the signed/public download URL via `getDownloadURL(uploadTask.snapshot.ref)`.
  5. Writes the `FileItem` document to Firestore under `clients/{clientId}/monthProjects/{monthProjectId}/files/{fileId}` and increments `fileCounts[category]` and `fileCounts.total` on the parent `monthProject` document in Firestore.
- **Delete Flow**:
  1. Looks up the target `FileItem` in Firestore.
  2. Deletes the binary file from Firebase Storage via `deleteObject(ref(storage, file.storagePath))` (gracefully handling cases where the storage object was already removed).
  3. Deletes the Firestore document `clients/{clientId}/monthProjects/{monthProjectId}/files/{fileId}` and decrements `fileCounts[category]` and `fileCounts.total` on the parent `monthProject` document.
- **Initial Seed Hydration**:
  - If the `clients` collection in Firestore is empty on first load (or when `resetToSeed()` is invoked), automatically seeds Firestore with the initial accounting firm sample clients, month projects, and file metadata so the workspace is immediately populated and testable.

### 4.2 File Uploader & Progress (`src/components/files/file-dropzone.tsx` & `upload-files-modal.tsx`)
- **Supported Formats**: `.pdf`, `.xlsx`, `.xls`, `.csv`, `.png`, `.jpg`, `.jpeg`, `.docx`.
- **Validation Rules**:
  - Reject unsupported file extensions with an immediate Sonner error toast and inline error alert.
  - Reject files exceeding `25 MB` (`25 * 1024 * 1024` bytes).
- **Real-Time Upload Progress**:
  - Selecting or dropping 1 or more valid files creates an active upload queue item per file.
  - Progress bar tracks the Firebase Storage `uploadBytesResumable` percentage (`0%` → `100%`).
  - Displays a Sonner toast notification upon completion: *"Uploaded [N] file(s) to [Category Label]"*.

### 4.3 Unified Search & Category Filter Toolbar (`src/components/files/file-explorer-toolbar.tsx`)
- **Search Input**:
  - Placeholder: `"Search files by name, notes, or uploader..."`
  - Includes a clear (`X`) button when non-empty.
- **Category Filter Pills**:
  - `"All Folders"` (default) plus pills for each of the 6 `FileCategory` items with live file counts.
- **View Behavior**:
  - Default (`searchQuery === ""` and `selectedCategory === "all"`): Renders the collapsible `<CategoryFolderExplorer />`.
  - Filtered (`searchQuery !== ""` or `selectedCategory !== "all"`): Renders `<CategorizedFileTable />` showing matching rows with a header summary (`"Showing X of Y files"`) and a `"Reset to Folder Tree"` action.

### 4.4 File Actions: Preview, Download, Delete
- **Preview Modal (`src/components/files/file-preview-modal.tsx`)**:
  - Displays filename, category badge, file size, uploader, upload timestamp, Firebase `storagePath`, and notes.
  - If `file.downloadUrl` is a live Firebase Storage URL:
    - **Images (`.png`, `.jpg`, `.jpeg`, `.webp`)**: Renders the actual uploaded image from Firebase Storage.
    - **PDFs (`.pdf`)**: Renders the actual PDF via an embedded viewer frame with an `"Open in New Tab"` option, or falls back to a structured document preview for seed entries.
    - **Spreadsheets (`.xlsx`, `.csv`) / Other**: Renders a structured accounting ledger preview sheet with direct download access.
- **Download Handler (`src/lib/file-download.ts`)**:
  - For files uploaded to Firebase Cloud Storage (`downloadUrl` starting with `http`), fetches the binary blob from `downloadUrl` (or triggers a direct anchor download) so the browser saves the exact file with `file.name`. Falls back to synthesized `Blob` generation for seed placeholder records.
- **Delete Confirmation Modal (`src/components/files/delete-file-modal.tsx`)**:
  - Displays the file name, category badge, and size.
  - Warns that deleting the file permanently removes it from Firebase Storage and Cloud Firestore and updates the category file counter.
  - On confirm, calls `deleteFile`, updates both Firestore and local workspace state, and shows a success toast.

### 4.5 Closed Period Lock
- When `monthProject.status === "closed"`:
  - The `+ Upload Files` button is disabled with a lock icon and badge (`"Period Closed"`).
  - Inline dropzones inside expanded category folders are replaced with a locked notice (`"This accounting period is closed. Reopen the period to upload or delete working papers."`).
  - File row **Preview** and **Download** actions remain fully enabled for audit inspection, while **Delete** buttons are disabled.

---

## 5. Non-Functional Requirements
- **Reactive Counter Synchronization**: Uploading or deleting a file must immediately update:
  1. The Cloud Firestore `monthProject.fileCounts` document fields.
  2. The expanded category folder counter badge.
  3. The Month Workspace Header total file counter.
- **Accessibility**:
  - Dropzones support both mouse drag-and-drop and keyboard-accessible file input (`Enter` / `Space` to open native file dialog).
  - Preview and Delete modals trap focus and close on `Escape`.
- **Strict TypeScript & Build Cleanliness**: Zero errors under `npx tsc --noEmit`, `npm run lint`, and `npm run build`.

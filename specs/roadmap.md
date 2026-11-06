# Implementation Roadmap (Frontend)

This roadmap tracks the evolution of the accounting workspace. Phases 1–5 established the Next.js 16, React 19, Tailwind CSS v4, and Firebase/Mock service foundation. **Phase 6** streamlines the over-engineered interface into a high-fidelity, minimalist two-tab workspace governed by `specs/constitution.md`.

---

## Completed Foundation (Phases 1–5)

* [x] **Phase 1: Frontend Foundation & Service Contracts** (`IAccountingService`, `MockAccountingService`, `AccountingProvider`)
* [x] **Phase 2: Client CRUD Infrastructure**
* [x] **Phase 3: Project Container Routing & State**
* [x] **Phase 4: File Upload & Download Infrastructure**
* [x] **Phase 5: Firebase Firestore & Cloud Storage Integration** (`FirebaseAccountingService`)

---

## Phase 6: Workspace Simplification & High-Fidelity Redesign (Completed)

**Goal**: Strip away overdone dashboard chrome, aggregate file/tax widgets, lengthy client descriptions, and nested category mazes. Replace them with a clean, high-fidelity interface built around two top-level tabs (**Projects** and **Clients**) and a direct drill-down flow: **Client → Projects List → Project Files List → File Preview**.

### 6.1 Navigation Shell & Two-Tab Architecture
* [x] **Two-Tab Header (`Projects` | `Clients`)**
  * Replace complex multi-section navigation with a crisp top bar featuring two primary tabs: **Projects** and **Clients**.
  * Apply `@high-fidelity-frontend` and `@design-taste-frontend` rules: generous whitespace, equal outer margins, quiet `1px` borders, and zero gradients/shadows.
* [x] **De-bloat Per-Page Chrome**
  * Remove aggregate file count banners, aggregate tax payable widgets, multi-card KPI bars (`client-metrics-bar`), and lengthy client description headers (`client-profile-header`).

### 6.2 Projects Tab & "New Project" Flow
* [x] **All Projects List View (`/`)**
  * Display all projects in a clean, uniform list showing **Project Type**, **Project Time**, and **Client Name**.
  * **Single Main CTA**: **`+ New Project`**.
  * **Delete Project Option**: Every project row has a delete action with confirmation.
* [x] **Create New Project Modal**
  * Simple, straightforward modal triggered by **`+ New Project`** on the Projects tab or inside a Client view.
  * Captures the three essential fields for every project:
    1. **Client Name** (select existing client or pre-filled when inside a client)
    2. **Project Time** (e.g., `"October 2026"`, `"Q4 2026"`, `"2026-10"`)
    3. **Project Type** (e.g., `"Tax Filing"`, `"Monthly Bookkeeping"`, `"Payroll"`, `"Audit"`, `"Advisory"`)

### 6.3 Clients Tab & Client Drill-Down
* [x] **Simplified Clients List (`/clients`)**
  * Show clients as a clean, uniform list of client names without lengthy descriptions, tax ID grids, or status filter clutter.
  * **Single Main CTA**: **`+ New Client`**.
  * **Delete Client Option**: Every client row has a delete action with confirmation (cascading cleanup of its projects and documents).
* [x] **Client Detail View (`/clients/[clientId]`)**
  * Opening a client displays only the client's name, the **single main CTA `+ New Project`** (scoped to that client), and the **list of projects** belonging to that client (each with a delete project action).
  * Clicking any project opens that project's document list.

### 6.4 Nested Project View: Documents List, "+ New Documents" CTA & Preview
* [x] **Direct Project Documents List (`/clients/[clientId]/months/[monthId]`)**
  * Opening a project displays a flat, clean list of all documents/files in that project (removing the intermediate 6-category folder tree and complex status guard workflows).
  * **Single Main CTA**: **`+ New Documents`**.
  * **Delete Document Option**: Every document row includes a delete action with confirmation.
* [x] **Add Documents to a Project (`+ New Documents`)**
  * Triggered by the **`+ New Documents`** main CTA button (opening a clean upload modal / dropzone).
  * Support and validate the expected file types:
    * **Images**: `.png`, `.jpg`, `.jpeg`, `.webp`, `.gif`
    * **PDFs**: `.pdf`
    * **Excel & Macro-Enabled Excel**: `.xlsx`, `.xlsm`, `.xls`, `.xlsb`, `.csv`
    * **Word Documents (Docs)**: `.docx`, `.doc`
* [x] **File Preview View / Modal**
  * Clicking any file row opens a clean preview of that file:
    * Inline image preview for images (`.png`, `.jpg`, `.jpeg`, `.webp`, `.gif`)
    * Embedded PDF viewer / document preview for `.pdf`
    * Structured workbook / macro-sheet preview summary + download action for Excel & Macro-Enabled Excel (`.xlsx`, `.xlsm`, `.xls`, `.csv`) and Word Documents (`.docx`, `.doc`)

### Deliverables & Acceptance Criteria
* User can switch effortlessly between the **Projects** tab and **Clients** tab.
* User can create a new project with **Project Time**, **Project Type**, and **Client Name**.
* Opening a client shows a clean list of its projects with no lengthy descriptions or aggregate metrics.
* Opening a project shows a clean list of its files and allows adding Images, PDFs, Macro Excel (`.xlsm`/`.xlsx`), and Docs (`.docx`/`.doc`).
* Opening a file displays a preview of that file right there.

---

## Phase 7: User-Scoped Firestore Collections & Firebase Storage Architecture (Completed)

**Goal**: Transition data persistence and file storage to a user-scoped **Collection → Document** Firestore hierarchy (`users/clients/documents` & `users/clients/projects/documents`) paired with **Firebase Cloud Storage** at `users/{userId}/projects/{projectId}/docs/{docId}_{fileName}`, where each document record primarily tracks the file's `name` and display `url`.

### 7.1 Firestore Collection & Document Hierarchy (`users/clients/.../documents`)
* [x] **User-Scoped Firestore Paths**
  * Organize Firestore paths around the authenticated (or active default) `userId`:
    * Clients: `users/{userId}/clients/{clientId}`
    * Projects: `users/{userId}/clients/{clientId}/projects/{projectId}`
    * Documents: `users/{userId}/clients/{clientId}/projects/{projectId}/documents/{docId}` (with support for client-scoped `users/{userId}/clients/{clientId}/documents/{docId}`)
* [x] **Streamlined Document Metadata (`name` & `url` First)**
  * Ensure every document in the `documents` subcollection stores:
    * `name`: The file name to display in the list and preview header.
    * `url` (and `downloadUrl`): The Firebase Storage URL used to render/preview the file.
    * `storagePath`: The exact Firebase Storage path for deleting or replacing the file.
    * Supporting metadata (`id`, `clientId`, `monthProjectId`, `mimeType`, `sizeBytes`, `uploadedAt`).

### 7.2 Firebase Cloud Storage Structure (`users/project/docs/thatSpecificDoc`)
* [x] **Storage Path Refactor (`FirebaseAccountingService`)**
  * Store uploaded files in Firebase Storage at:
    `users/{userId}/projects/{projectId}/docs/{docId}_{sanitizedFileName}`
* [x] **Upload → `getDownloadURL` → Firestore Document Write**
  * Upload the selected file to Firebase Storage using `uploadBytesResumable`.
  * Resolve the file's display URL via `getDownloadURL`.
  * Save the Firestore document containing `{ id, name, url, downloadUrl, storagePath, ... }` inside the `documents` subcollection.
* [x] **Preview & Cascading Delete Synchronization**
  * Render document previews directly from the stored `url` / `downloadUrl`.
  * When deleting a document, project, or client, delete both the Firestore document(s) and the corresponding file object(s) at `users/{userId}/projects/{projectId}/docs/...` in Firebase Storage.

### 7.3 Security Rules & Verification
* [x] **Firestore & Storage Security Rules**
  * Scope Firestore and Firebase Storage rules under `/users/{userId}/**` so users only read and write their own clients, projects, and documents.
* [x] **End-to-End Upload, Display & Delete Verification**
  * Verify uploading a file stores the binary at `users/{userId}/projects/{projectId}/docs/{docId}_{fileName}`, writes `name` and `url` to Firestore, and displays the file preview from that URL.

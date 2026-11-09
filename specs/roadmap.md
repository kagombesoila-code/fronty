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

---

## Phase 8: Document Extraction Pipeline & Minimalist Progress Tracking (Completed)

**Goal**: Automatically extract information from PDF invoices via the Kaunty extraction API (`https://kaunty-api-72527471091.us-central1.run.app`) one document at a time in a background loop once files land into a project. All `.pdf` files are treated as invoices; Excel files (`.xlsx`, `.xlsm`, etc.) are prefilled working files and skipped. Persist the structured payload in the exact same Firestore document path, keeping the raw data hidden while displaying a quiet progress indicator (e.g., `1/10 extracted`).

### 8.1 Format-Driven Eligibility & Model Update
* [x] **Format-Driven Detection (Zero Manual Classification)**
  * Treat all `.pdf` documents as invoices eligible for extraction.
  * Treat Excel files (`.xlsx`, `.xlsm`, `.xls`, `.csv`) as prefilled files and mark them `skipped`.
  * Avoid any manual document classification step, tagging form, or user-facing category prompts.
* [x] **File Item Model Extension**
  * Add extraction fields to `FileItem` (`extractionStatus`: `pending` | `extracting` | `completed` | `failed` | `skipped`, `extractionData`, `extractedAt`, `extractionError`).

### 8.2 Extraction Service Client & Sequential Processing Loop
* [x] **Kaunty Extraction API Integration**
  * Create extraction client adapter targeting `https://kaunty-api-72527471091.us-central1.run.app`.
  * Send document one-by-one to the endpoint and parse structured JSON responses.
* [x] **Sequential Extraction Queue / Loop**
  * Automatically trigger the processing loop once files land in a project.
  * Process `.pdf` documents one document at a time.
  * Immediately mark non-PDF files (e.g. prefilled Excel) as `skipped`.
  * Track status transitions (`pending` → `extracting` → `completed` | `failed`).

### 8.3 Colocated Firestore Document Persistence
* [x] **Store Payload in Existing Document Path**
  * Write extraction output directly to `users/{userId}/clients/{clientId}/projects/{projectId}/documents/{docId}` under `extractionData`.
  * Update `extractionStatus`, `extractedAt`, and any `extractionError` on the document.
  * Ensure full compatibility across both Firebase and Mock accounting service adapters.

### 8.4 Minimalist Progress UI & Anti-Slop Display Discipline
* [x] **Hide Raw Extraction Data from UI**
  * Strictly avoid rendering complex line-item tables, parsed field forms, or raw JSON in document rows or previews.
* [x] **Quiet Project Extraction Indicator**
  * Display a subtle progress cue (e.g., `1/10 extracted`) in the project header or file toolbar based on completed vs. total PDF invoices.
  * Dynamically update the count as each document extraction completes in the background.

---

## Phase 9: Project `Tasks & Issues` Tab & 4-Task VAT Reconciliation Pipeline (Completed)

**Goal**: Introduce a two-tab workspace inside each project (**`Documents`** | **`Tasks & Issues`**) and implement the unified **4-Task VAT Reconciliation Pipeline** that normalizes extracted PDF invoices (`sales` and `purchases`) and KRA prepopulated Excel workbooks (`.xlsx`, `.xlsm`, `.xls`, `.csv`) into a single canonical schema, validates every invoice, performs an outer join with fallback probable matching, and surfaces actionable tasks and issues cleanly.

### 9.1 Step 0: Canonical VAT Normalization & KRA Excel Parser
* [x] **Unified Canonical Schema (`NormalizedVatRecord`)**
  * Define a shared schema for both extracted PDF invoices and KRA prepopulated Excel rows:
    `direction (sales | purchases) | counterparty_pin | counterparty_name | invoice_no | invoice_date | taxable_value | vat_rate | vat_amount | total | doc_type (invoice | credit_note)`
  * Enforce strict separation between `sales` and `purchases` (never mixing directions).
  * Normalize `counterparty_pin` and `invoice_no` (uppercase, trim, strip spaces/dashes, normalize leading zeros), parse dates into ISO `YYYY-MM-DD`, and represent credit notes with negative amounts.
* [x] **KRA Prepopulated Excel / Macro Workbook Parser**
  * Parse uploaded `.xlsx`, `.xlsm`, `.xls`, and `.csv` files into `NormalizedVatRecord[]` (detecting Sales vs. Purchases sheets/sections and mapping KRA eTIMS columns automatically).

### 9.2 Task 1: Per-Invoice Schema & Rule Validation
* [x] **Automated Rule Checks Before Matching**
  * **PIN Format**: Verify counterparty PIN matches `^[A-Z]\d{9}[A-Z]$` (e.g., `P051234567A`).
  * **Date Validity**: Verify `invoice_date` is a valid date, not in the future, and within the valid return period / input VAT claim window.
  * **Amount & Credit Note Rules**: Ensure amounts are numeric and only negative when `doc_type === "credit_note"`.
  * **VAT Rate Category**: Validate rate is one of KRA's valid categories (`16%` standard, `8%` fuel, `0%` zero-rated, or `exempt`).
  * **Arithmetic Check**: Verify `taxable_value × vat_rate ≈ vat_amount` and `taxable_value + vat_amount ≈ total` within `±1.00 KES` rounding tolerance.
  * **Required Fields & Duplicates**: Check required fields (`invoice_no`, `counterparty_pin`, eTIMS CU number) and flag duplicate `counterparty_pin + invoice_no` combinations.
  * Emit one validation issue per failed rule without silently altering invoice data.

### 9.3 Task 2, Task 3 & Task 4: Outer-Join Matching & Fallback Resolution
* [x] **Task 2: Primary Key Join & Field-by-Field Comparison**
  * Join normalized invoices (`left`) and KRA prepopulated Excel records (`right`) on `direction + counterparty_pin + normalized_invoice_no` (matching against both CU invoice number and trader invoice number).
  * Compare `invoice_date` (exact), `taxable_value`, `vat_amount`, and `total` (`±1.00 KES` tolerance), and `vat_rate` category.
  * Classify pairs into `exact_match` or `match_with_differences` (surfacing an issue with the exact differing fields and KES variance).
* [x] **Fallback Probable-Match Pass (Eliminating False Positives)**
  * On remaining unmatched rows, run a secondary join on `direction + counterparty_pin + invoice_date + total (±1.00 KES)`.
  * Flag matched pairs as **`Probable Match (Invoice Number Differs)`** so formatting differences between trader invoice numbers and KRA CU numbers are caught cleanly.
* [x] **Task 3 & Task 4: Missing Records on Either Side**
  * **Task 3 (`right_only` — In KRA, Missing Invoice PDF)**: Flag records present in the KRA prepopulated Excel sheet that have no corresponding uploaded PDF invoice.
  * **Task 4 (`left_only` — In Invoices, Missing in KRA)**: Flag uploaded PDF invoices that do not appear in the KRA prepopulated Excel workbook.

### 9.4 Project Workspace Sub-Tabs (`Documents` | `Tasks & Issues`)
* [x] **Two-Tab Project Switcher**
  * Add a clean sub-tab bar inside `/clients/[clientId]/months/[monthId]` to toggle between **`Documents`** and **`Tasks & Issues`** (with a quiet count pill, e.g., `Tasks & Issues (4)`).
  * Preserve single primary CTA discipline: **`+ New Documents`** when viewing `Documents`, and **`Run Reconciliation`** when viewing `Tasks & Issues`.
* [x] **Uniform `Tasks & Issues` List & Document Linking**
  * Render each validation error, field discrepancy, probable match, or missing record as a clean, uniform list row adhering to `specs/constitution.md` (no KPI card bloat).
  * Allow clicking any issue row to inspect the comparison details, preview the linked PDF invoice in place, or mark the task resolved/ignored.
  * Persist generated `ReconciliationIssue` items under `users/{userId}/clients/{clientId}/projects/{projectId}/issues/{issueId}` (with full Mock & Firebase parity).

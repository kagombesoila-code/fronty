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

---

## Phase 10: Invoice Validation Engine in `Tasks & Issues` — Sales eTIMS & Purchase Schemas, Validation Loop & Error List Tiles (Completed)

**Goal**: Build a dedicated **Invoice Validation Engine** (`src/lib/validation/`) integrated directly into the existing **`Tasks & Issues`** project tab. First define explicit validation fields, data types, and business rules separately for **Sales eTIMS Invoices** and **Purchase Invoices**; then run a sequential validation loop across every extracted invoice in the project; and display concise validation summary lines inside `Tasks & Issues` (e.g., *"Validated 30 sales invoices · 1 error"*, *"Validated 18 purchase invoices · All passed"*) with uniform list tiles for only the failed invoices showing clear, user-friendly error message(s) on why each failed.

### 10.1 Step 1: Validation Fields & Types Registry (Sales eTIMS vs. Purchase Invoices)
* [x] **Sales eTIMS Invoice Schema (`sales_etims`)**
  * Define explicit required/conditional fields and expected types (`src/lib/validation/schemas.ts`):
    * `seller_name` (`string`, required) & `seller_pin` (`kra_pin` matching `^[A-Z]\d{9}[A-Z]$`, required)
    * `cu_invoice_number` (`string`, required) & `cu_serial_number` (`string`, required eTIMS Control Unit serial)
    * `trader_invoice_number` (`string`, required) & `qr_url` (`url | null`, optional verification link)
    * `buyer_pin` (`kra_pin | null`, optional for B2C; validated when provided for B2B) & `buyer_name` (`string | null`, required when `buyer_pin` is present)
    * `invoice_date` (`iso_date` `YYYY-MM-DD`, required, valid calendar date, not in the future)
    * `currency` (`currency_code`, required, e.g. `"KES"`) & `vat_rate` (`"16%" | "8%" | "0%" | "exempt"`, required)
    * `total_taxable`, `total_tax`, `total_gross` (`number`, required; negative only for credit notes; verified within `±1.00 KES` arithmetic tolerance)
* [x] **Purchase Invoice Schema (`purchase`)**
  * Define explicit required fields and expected types for supplier / Input VAT invoices:
    * `seller_name` (`string`, required supplier name) & `seller_pin` (`kra_pin` matching `^[A-Z]\d{9}[A-Z]$`, required)
    * `buyer_name` (`string`, required client name) & `buyer_pin` (`kra_pin` matching `^[A-Z]\d{9}[A-Z]$`, strictly required on purchase invoices to claim Input VAT)
    * `invoice_number` (`string`, required) & `cu_invoice_number` (`string`, required eTIMS Control Unit invoice number for deductible expenses)
    * `invoice_date` (`iso_date` `YYYY-MM-DD`, required, not in the future, and within the 6-month statutory Input VAT claim window)
    * `currency` (`currency_code`, required) & `vat_rate` (`"16%" | "8%" | "0%" | "exempt"`, required)
    * `total_taxable`, `total_tax`, `total_gross` (`number`, required; negative only for credit notes; verified within `±1.00 KES` arithmetic tolerance)
* [x] **Plain-Language Error Formatter (`src/lib/validation/messages.ts`)**
  * Map every missing field, invalid type, malformed KRA PIN, out-of-window date, or arithmetic discrepancy to concise, jargon-free error message(s) written for accountants (never raw regex patterns or schema keys).

### 10.2 Step 2: Per-Invoice Validation Loop & Colocated Persistence
* [x] **Sequential Invoice Validation Loop (`runInvoiceValidationLoop`)**
  * Iterate over every extracted PDF invoice (`extractionStatus === "completed"`) in the project one by one.
  * Automatically classify each invoice as `sales_etims` or `purchase` using client identity (seller vs. buyer name/PIN) and document metadata.
  * Validate all fields, data types, arithmetic rules, and cross-invoice duplicate checks (`direction + counterparty_pin + normalized_invoice_no`) without mutating extracted values.
  * Produce a structured `InvoiceValidationResult` per invoice (`passed` vs. `failed` with all friendly error messages grouped on that invoice) and an aggregate `ProjectValidationSummary` broken down by Sales eTIMS vs. Purchase invoices.
* [x] **Automatic & On-Demand Execution + Firestore Persistence**
  * Trigger the validation loop automatically as PDF invoices complete extraction (even before a KRA Excel sheet is uploaded), and re-evaluate whenever **`Run Reconciliation`** is clicked in `Tasks & Issues`.
  * Persist `validationStatus` (`idle` | `validating` | `passed` | `failed` | `skipped`), `validationResult`, and `validatedAt` directly on `users/{userId}/clients/{clientId}/projects/{projectId}/documents/{docId}` across both Firebase and Mock adapters.

### 10.3 Step 3: Validation Summary & Error List Tiles Inside `Tasks & Issues`
* [x] **Preserve Two-Tab Project Workspace (`Documents` | `Tasks & Issues`)**
  * Keep the clean two-tab project header (`Documents` and `Tasks & Issues`) with no extra tab clutter.
* [x] **Quiet Validation Summary Lines in `Tasks & Issues`**
  * At the top of `Tasks & Issues`, display simple, scannable validation status lines by invoice type—e.g., *"Validated 30 sales eTIMS invoices · 1 with errors"* and *"Validated 18 purchase invoices · All passed"* (adhering strictly to anti-slop rules: zero multi-card KPI grids).
* [x] **Error Invoice List Tiles / Rows**
  * For every invoice that failed validation, render a clean, uniform list tile/row inside `Tasks & Issues` showing its badge (`SALES ERROR` / `PURCHASE ERROR`), invoice/file title, all plain-language error message(s) explaining why it failed, and a direct **`View`** action to preview the PDF invoice in place (alongside Mark Resolved / Reopen).

### 10.4 Unified Pipeline with VAT Reconciliation
* [x] **Single Source of Truth in `Tasks & Issues`**
  * Replace Phase 9's fragmented Task 1 rule checks with the Phase 10 `src/lib/validation/` engine so per-invoice validation errors (grouped cleanly per failed invoice with all its error messages) and Tasks 2–4 KRA Excel comparison issues coexist seamlessly inside `Tasks & Issues`.

### Deliverables & Acceptance Criteria
* [x] Explicit field and data-type definitions exist for both **Sales eTIMS Invoices** and **Purchase Invoices**.
* [x] A sequential validation loop verifies every extracted PDF invoice in a project automatically after extraction or during reconciliation.
* [x] Inside the **`Tasks & Issues`** tab, users immediately see concise validation summary lines (e.g., *"Validated 30 sales invoices"* / *"Validated 18 purchase invoices"*), and for any invoices with errors, clean list tiles displaying the failed invoices and user-friendly error message(s) explaining why.
* [x] Clicking any error invoice list tile previews its source PDF right in place.

---

## Phase 11: Post-Extraction KRA & Invoice Normalization, Bidirectional Matching & Simple Reconciliation Report (Completed)

**Goal**: Immediately after invoice extraction (and per-invoice validation), automatically normalize both the **KRA Excel file records** and the **extracted invoices info** into a unified Excel-ready structure with **Sales** and **Purchases** strictly separated. Check whether every record in KRA has a matching invoice and whether each extracted invoice has a matching KRA record by matching the **KRA supplier/counterparty PIN** with the **invoice supplier/counterparty PIN** and the **invoice number** with the **KRA invoice number**. Classify every transaction as **`matched`**, **`missing_in_kra`**, **`amount_mismatch`**, or **`missing_in_invoices`** (*missing invoice, but in KRA*), and present a **simple plain-language reconciliation report** (e.g., *"Matched 20 invoices. 3 missing in KRA. 1 amount mismatch. 2 missing invoices but in KRA."*) inside the **`Tasks & Issues`** tab.

### 11.1 Stage 1: Normalizing KRA Excel Records & Extracted Invoices (Sales & Purchases Separated)
* [x] **KRA Excel Record Normalization (`normalizeKraExcelRecords`)**
  * Parse and normalize the uploaded KRA prepopulated Excel workbook (`.xlsx`, `.xlsm`, `.xls`, `.csv`) into clean, Excel-ready `NormalizedVatRecord` rows.
  * Standardize supplier/customer KRA PINs (uppercase, stripped of spaces/punctuation), normalize KRA invoice / Control Unit (CU) numbers (trimmed, punctuation stripped, leading zeros normalized), standardize dates (`YYYY-MM-DD`), and parse numeric `taxableValue`, `vatAmount`, and `totalAmount`.
* [x] **Extracted Invoice Info Normalization (`normalizeExtractedInvoices`)**
  * Immediately after PDF extraction completes, transform every extracted invoice's `extractionData` into the exact same canonical Excel-ready schema (`NormalizedVatRecord`).
  * Extract and normalize supplier/buyer PINs, both Trader Invoice Numbers and eTIMS Control Unit (CU) Invoice Numbers, invoice dates, taxable values, VAT rates, VAT amounts, and gross totals.
* [x] **Strict Sales vs. Purchases Separation (`PartitionedNormalizedData`)**
  * Partition both normalized KRA Excel records and normalized extracted invoices into two strictly isolated buckets before any matching occurs:
    * **Purchases Bucket (`direction: "purchases"`)**: Input VAT supplier invoices vs. KRA Purchases schedule rows.
    * **Sales Bucket (`direction: "sales"`)**: Output VAT sales invoices vs. KRA Sales schedule rows.
  * Persist or expose the normalized tables so both datasets are structured consistently for Excel sheet comparison and export.

### 11.2 Stage 2: Supplier PIN & Invoice Number Matching + 4-Way Classification
* [x] **Step 1 — Match KRA Supplier/Counterparty PIN with Invoice PIN**
  * Within each separate bucket (`purchases` and `sales`), group and pair candidate transactions where `invoice.counterpartyPin === kra.counterpartyPin`.
* [x] **Step 2 — Match Invoice Number with KRA Invoice Number**
  * For records with a matching supplier/counterparty PIN, match the transaction's normalized invoice number across `invoiceNo`, `cuInvoiceNo`, and `traderInvoiceNo` against the KRA record's `invoiceNo` / `cuInvoiceNo` (plus fallback date + total probable matching when trader vs. CU numbers differ in format).
* [x] **Step 3 — Bidirectional Verification & 4-Way Transaction Classification (`KraMatchClassification`)**
  * Verify whether each KRA record has a matching invoice and whether each extracted invoice has a matching KRA record, classifying every item into one of four explicit categories:
    1. **Matched (`matched`)**: Supplier PIN and invoice number match between the invoice and KRA record, and amounts (`taxableValue`, `vatAmount`, `totalAmount`) agree within `±1.00 KES`.
    2. **Amount Mismatch (`amount_mismatch`)**: Supplier PIN and invoice number match, but the invoice amount and KRA amount differ beyond tolerance (recording the exact KES variance across taxable, VAT, and total).
    3. **Missing in KRA (`missing_in_kra`)**: The extracted invoice exists in the project, but no matching record was found in the KRA Excel file.
    4. **Missing Invoice, But in KRA (`missing_in_invoices`)**: The transaction exists in the KRA Excel file, but no corresponding PDF invoice was found among the uploaded project documents.

### 11.3 Stage 3: Simple Reconciliation Summary Report & Automatic Post-Extraction Trigger
* [x] **Simple Reconciliation Report Model (`KraReconciliationSummary` / `DirectionReconciliationReport`)**
  * Compute exact counts for **Sales**, **Purchases**, and **Total** across all four classifications:
    * `matchedCount`: Number of matched invoices
    * `missingInKraCount`: Number of uploaded invoices missing in KRA
    * `amountMismatchCount`: Number of matched invoices with an amount mismatch
    * `missingInvoicesInKraCount`: Number of records in KRA missing a supporting invoice PDF
  * Generate a concise, plain-language report string for immediate accountant review, e.g.:
    * *"Matched 20 invoices · 3 missing in KRA · 1 amount mismatch · 2 missing invoices but in KRA."* (with per-direction breakdown for **Purchases** and **Sales**).
* [x] **Automatic Execution Next After Extraction**
  * Automatically trigger normalization, bidirectional matching, and report generation right after the document extraction and validation loop finishes (whenever a KRA Excel sheet is present in the project, or immediately when a KRA Excel sheet is uploaded), as well as when clicking **`Run Reconciliation`**.
* [x] **Calm Presentation in `Tasks & Issues` Tab**
  * Display the simple reconciliation report cleanly at the top of the project's **`Tasks & Issues`** tab alongside the validation summary lines (following `specs/constitution.md` anti-slop rules—clean typographic summary lines, zero bloated multi-card KPI dashboards).
  * Render actionable uniform list rows below the report for every `amount_mismatch`, `missing_in_kra`, and `missing_in_invoices` finding so the accountant can inspect the variance or preview the linked invoice PDF in one click.

### Deliverables & Acceptance Criteria
* [x] Both KRA Excel records and extracted PDF invoice records are normalized into a unified Excel-ready structure with **Sales** and **Purchases** strictly separated.
* [x] Immediately after extraction completes (when a KRA Excel file is present), the pipeline matches KRA supplier PINs with invoice supplier PINs and matches invoice numbers with KRA invoice numbers.
* [x] Every transaction is classified accurately as **Matched**, **Missing in KRA**, **Amount Mismatch**, or **Missing Invoice (but in KRA)**.
* [x] A simple, scannable report is generated and shown in `Tasks & Issues` (e.g., *"Matched 20 invoices. 3 missing in KRA. 1 amount mismatch. 2 missing invoices but in KRA."*), backed by actionable list items for every discrepancy or missing record.

---

## Phase 12: Resilient Background Pipeline & Status Continuation for Extraction, Validation & Reconciliation (Completed)

**Goal**: Ensure document extraction, invoice validation, and KRA VAT reconciliation run reliably in the background across page navigations, track status at every step in Firestore, automatically resume any incomplete stage (`Extraction → Validation → Reconciliation`) when a project is loaded or returned to, and remove legacy mock data fallbacks.

### 12.1 Remove Mock Data & Consolidate on Firebase Service
* [x] **Remove Legacy Mock Seed Data & Fallback Service**
  * Remove `src/lib/mock-data/seed.ts`, `src/lib/services/seed-data.ts`, and `src/lib/services/mock-accounting-service.ts`.
  * Consolidate `AccountingProvider` and `FirebaseAccountingService` directly on user-scoped Firestore and Firebase Storage without `fallbackService` indirection.

### 12.2 Incomplete-Step Detection & Per-Stage Status Tracking
* [x] **Pipeline Status Checkpoints (`extractionStatus`, `validationStatus`, `pipelineStatus`)**
  * Track per-document `extractionStartedAt` and `validationStartedAt` alongside project-level `pipelineStatus` (`idle` | `extracting` | `validating` | `reconciling` | `completed` | `failed`) and `lastReconciledAt`.
* [x] **Automatic Incomplete Work Detector (`detectIncompletePipelineWork`)**
  * Detect pending or interrupted (`"extracting"` without an active worker) PDF extractions.
  * Detect completed PDF extractions (`extractionStatus === "completed"`) whose validation (`validationStatus`) is missing, `"idle"`, or interrupted in `"validating"`.
  * Detect projects where validation completed or a KRA workbook exists, but KRA reconciliation is missing or older than the latest validated document / KRA workbook upload.

### 12.3 Background Pipeline Runner & Multi-Subscriber Event Bus
* [x] **Root-Level `ProjectPipelineRunner` (`src/lib/pipeline/project-pipeline-runner.ts`)**
  * Run the 3-stage sequence (`1. Sequential PDF Extraction` → `2. Project Invoice Validation` → `3. KRA Normalization & Bidirectional Reconciliation`) in a background coordinator detached from route component unmounts.
  * Support multi-subscriber pub/sub (`subscribeProjectPipeline`) so navigating away and returning to a project page immediately re-attaches to live progress without spawning duplicate workers.
  * Queue follow-up passes (`rerunRequested`) automatically when additional files are uploaded mid-run.
* [x] **Durable KRA Workbook Loading Across Navigation**
  * Cache uploaded KRA workbook buffers and fetch from Firebase Storage `downloadUrl`/`url` when in-memory `File` references are no longer present after navigation or reload.


# Product & Frontend Design Constitution

This constitution governs all product, UX, and engineering decisions for the workspace. Every screen, component, and data model must adhere strictly to these principles.

---

## 1. Core Product Philosophy: Radical Simplicity

1. **Do Fewer Things, Better**: The application exists to let users navigate **Clients**, **Projects**, and **Files** with zero cognitive friction. If a UI element does not directly help the user browse a client, open or create a project, add a file, or preview a file, remove it.
2. **No Vanity Metrics or Aggregate Clutter**:
   * Do **not** display aggregate file counters across the firm, aggregate tax payable widgets, multi-card KPI summary bars, or synthetic analytics banners.
   * Do **not** clutter client or project headers with lengthy descriptions, multi-field metadata grids, or redundant status badges.
3. **Predictable Drill-Down Hierarchy & Single Primary CTA Rule**:
   * Every screen has **strictly one primary Call-To-Action (CTA)** in the top-right of the page header, and every entity (Client, Project, Document) supports a clean **Delete** action:
     * **Projects Tab (`/`)**: Lists all projects. Single primary CTA: **`+ New Project`**. Each project row includes an option to delete the project.
     * **Clients Tab (`/clients`)**: Lists all clients. Single primary CTA: **`+ New Client`**. Each client row includes an option to delete the client.
     * **Client View (`/clients/[clientId]`)**: Lists that client's projects. Single primary CTA: **`+ New Project`**. Each project row includes an option to delete the project.
     * **Nested Project View (`/clients/[clientId]/months/[monthId]`)**: Features two clean workspace tabs—**`Documents`** and **`Tasks & Issues`**:
       * **`Documents` Tab**: Lists that project's documents/files. Single primary CTA: **`+ New Documents`**. Each document row includes an option to delete the file.
       * **`Tasks & Issues` Tab**: Houses both the **Invoice Validation Engine** output and **VAT Reconciliation** findings in one unified view:
         * **Quiet Validation Summary Lines**: Displays simple, scannable validation status lines by invoice kind (e.g., *"Validated 30 sales eTIMS invoices · 1 error"* and *"Validated 18 purchase invoices · All passed"*).
         * **Uniform Error & Issue List Rows**: For any invoice that fails validation, renders a clean list row/tile showing the invoice and its simple, user-friendly error message(s), followed by cross-source KRA Excel discrepancies and missing-record issues.
         * **Single Primary CTA**: **`Run Checks`** / **`Run Reconciliation`** (alongside automatic validation and evaluation as files finish extracting).
     * **File View / Preview**: Opening a file displays a clean preview of that document (Images, PDFs, Excel / Macro-enabled Excel `.xlsm`/`.xlsx`, and Word Docs `.doc`/`.docx`).
4. **Quiet Document Extraction, Plain-Language Validation & Actionable Reconciliation (Anti-Clutter Principle)**:
   * PDF files (`.pdf`) represent sales and purchase invoices and undergo automated background extraction followed immediately by a per-invoice validation loop.
   * Excel files (`.xlsx`, `.xlsm`, `.xls`, `.csv`) represent KRA prepopulated VAT schedules / macro workbooks and are parsed locally/server-side into canonical comparison records rather than sent to the PDF extraction API.
   * No manual document classification tagging or category forms are required—format determines role (`.pdf` = invoice to extract and validate; `.xlsx`/`.xlsm`/`.csv` = prepopulated KRA workbook to parse and reconcile).
   * **Do not expose raw extracted JSON dumps or developer stack traces**: Keep the `Documents` tab calm with a subtle extraction progress indicator (`1/10 extracted`), and surface validation counts (e.g., *"Validated 30 sales invoices"*), failed invoice list tiles with plain-language error messages, and KRA reconciliation discrepancies cleanly inside the **`Tasks & Issues`** tab.

---

## 2. High-Fidelity Visual Hierarchy & Whitespace Rules

Guided by `@high-fidelity-frontend` and `@design-taste-frontend` (App Screen guidelines):

### 2.1 Spacing, Rhythm & Whitespace
* **Whitespace as Structure**: Use open space, clean alignment, and subtle surface tone steps to separate groups rather than wrapping every element in nested bordered boxes.
* **Strict Spacing Scale**: Maintain consistent spacing multiples (`16px`, `24px`, `32px`, `48px`) between page headers, action bars, and list containers.
* **Equal Outer Margins**: Every view shares a single, balanced max-width container and uniform horizontal padding so content never huddles awkwardly on one side.

### 2.2 Typographic Discipline
* **Scannable Contrast**: Use two to three deliberate type sizes per screen—a clear page title (`h1`), a primary row title (`font-medium` / `font-semibold`), and quiet secondary metadata (`14px`–`15px`).
* **No AI Typography Tells**:
  * No tiny uppercase tracked-out eyebrow labels above headings.
  * No decorative monospace captions outside actual technical identifiers.
  * No multi-colored or italic-accented single words inside headings.
  * Headlines and page titles must remain two lines or fewer at every viewport width.

### 2.3 Component Uniformity & Anti-Slop House Rules
* **List Over Card Grids**: Clients, Projects, and Files are presented as uniform, full-width list rows—never as icon-topped feature cards or multi-column marketing grids.
* **Identical Row Treatment**: Every list item (Client row, Project row, File row) shares consistent height, padding, hover state, typography, and right-aligned metadata/actions.
* **Zero Ornamentation**:
  * **No gradients** on backgrounds, buttons, or text.
  * **No resting drop shadows or glows** on list items or panels; use subtle 1px structural dividers (`#E4E4E7` / `zinc-200`) or quiet surface tone steps (`#FAFAFA` vs `#FFFFFF`).
  * **No glassmorphism** or floating pill navigation bars.
  * **No emoji icons** in navigation or folder lists; use crisp, consistent `lucide-react` stroke icons only where they communicate file type or action.

---

## 3. Domain Rules & Constraints

1. **Client Entity**:
   * Kept lightweight and focused primarily on the Client Name (with optional basic contact fields kept unobtrusive). No lengthy client description blocks on the page.
2. **Project Entity**:
   * Every project requires three core attributes at creation:
     1. **Client Name** (`clientId` + `clientName`)
     2. **Project Time** (e.g., `"October 2026"`, `"2026-10"`, `"Q4 2026"`)
     3. **Project Type** (e.g., `"Monthly Bookkeeping"`, `"Tax Filing"`, `"Payroll"`, `"Audit"`, `"Advisory"`)
3. **File Entity & Format-Driven Roles**:
   * Files belong directly to a Project (no mandatory multi-tier sub-folder maze required to view or add files).
   * **Format-Driven Roles (No Manual Classification Required)**:
     * **PDF Invoices (`.pdf`)**: All `.pdf` files are treated as invoices and are eligible for automatic info extraction.
     * **Prefilled Excel Files (`.xlsx`, `.xlsm`, `.xls`, `.csv`)**: Formats for prefilled schedules and spreadsheets; excluded from extraction.
     * Other project files (images, word documents) are stored and previewed normally without extraction.
   * First-class support and preview handling for:
     * **PDF Documents**: `.pdf`
     * **Spreadsheets & Macro-Enabled Excel**: `.xlsx`, `.xlsm`, `.xls`, `.csv`
     * **Images**: `.png`, `.jpg`, `.jpeg`, `.webp`, `.gif`
     * **Word Documents**: `.docx`, `.doc`
4. **Document Extraction Pipeline & UI Restraint**:
   * **Automated Sequential Loop**: When documents land into a project, an extraction loop processes `.pdf` invoice files one by one using the extraction API (`https://kaunty-api-72527471091.us-central1.run.app`). Excel and non-PDF files are skipped by the PDF extractor.
   * **Colocated Persistence**: The extracted payload is stored directly in the same Firestore document path (`users/{userId}/clients/{clientId}/projects/{projectId}/documents/{docId}`) alongside the document metadata.
   * **No Raw Data Display**: Extracted data is purposefully hidden from the `Documents` list view to prevent interface bloat.
   * **Subtle Progress Cue**: Display only a clean, minimal counter (e.g., `1/10 extracted`) in the project header/toolbar so the accountant knows progress without visual noise.
5. **Invoice Validation Engine (Integrated into `Tasks & Issues` Tab)**:
   * Every extracted PDF invoice is verified by a dedicated **Invoice Validation Engine** governed by a strict two-stage design and surfaced directly inside the project's **`Tasks & Issues`** tab:
   * **Stage 1 — Explicit Validation Fields & Types by Invoice Kind**:
     * **Sales eTIMS Invoice (`sales_etims`)**: Validates required output-tax fields and types—`seller_name` (`string`), `seller_pin` (`kra_pin` matching `^[A-Z]\d{9}[A-Z]$`), mandatory eTIMS Control Unit identifiers (`cu_invoice_number` and `cu_serial_number` as `string`), `trader_invoice_number` (`string`), `invoice_date` (`iso_date`, not in the future), conditional B2B `buyer_pin` (`kra_pin`) and `buyer_name` (`string` when `buyer_pin` is present), optional `qr_url` (`url`), `currency` (`currency_code`), valid KRA `vat_rate` (`16%`, `8%`, `0%`, `exempt`), numeric `total_taxable`, `total_tax`, and `total_gross` (negative strictly for credit notes), and `±1.00 KES` arithmetic consistency.
     * **Purchase Invoice (`purchase`)**: Validates required input-VAT claim fields and types—supplier `seller_name` (`string`) and `seller_pin` (`kra_pin`), mandatory client `buyer_name` (`string`) and `buyer_pin` (`kra_pin` required on tax invoices to claim input VAT), supplier `invoice_number` and eTIMS `cu_invoice_number` (`string`), `invoice_date` (`iso_date`, not in the future and within the 6-month statutory input VAT claim window), `currency` (`currency_code`), valid KRA `vat_rate` (`16%`, `8%`, `0%`, `exempt`), numeric amounts, and `±1.00 KES` arithmetic consistency.
   * **Stage 2 — Per-Invoice Validation Loop & Colocated Persistence**:
     * Once invoices are extracted, a sequential loop iterates through each invoice, classifies it as `sales_etims` or `purchase`, validates all required fields, types, arithmetic rules, and cross-file duplicates without mutating invoice figures, and saves `validationStatus` (`passed` | `failed`) and `validationResult` directly on the same Firestore document.
   * **Plain-Language Presentation inside `Tasks & Issues` (Quiet Summary + Error List Tiles)**:
     * **Simple Validation Summary Lines**: At the top of `Tasks & Issues`, displays concise status lines per invoice category—for example, *"Validated 30 sales invoices · 1 error"* and *"Validated 18 purchase invoices · All passed"* (never bloated multi-card KPI dashboards).
     * **Error Invoice List Tiles / Rows**: Passed invoices stay quietly counted in the summary line without cluttering the list; each invoice with one or more errors renders as a uniform list row/tile showing the invoice type badge (`Sales eTIMS` or `Purchase`), invoice/file name, all plain-language error messages explaining why it failed (zero regexes, field keys, or raw schema errors), and a direct `[View]` action to preview the PDF.
6. **Post-Extraction KRA & Invoice Normalization, Bidirectional Matching & Simple Reconciliation Report (`Tasks & Issues` Tab)**:
   * Inside every project (`/clients/[clientId]/months/[monthId]`), the workspace maintains strictly two quiet sub-tabs: **`Documents`** and **`Tasks & Issues`**.
   * **Stage 1 — Normalize KRA Excel Records & Extracted Invoices (Sales & Purchases Strictly Separate)**:
     * Immediately after PDF invoice extraction completes, both extracted `.pdf` invoices and parsed KRA prepopulated `.xlsx`/`.xlsm`/`.csv` records are normalized into a unified canonical Excel-ready schema and partitioned into separate **Sales** (`sales`) and **Purchases** (`purchases`) datasets:
       `direction | counterparty_pin | counterparty_name | invoice_no | invoice_date | taxable_value | vat_rate | vat_amount | total | doc_type (invoice | credit_note)`
   * **Stage 2 — Supplier PIN + Invoice Number Matching & 4-Way Classification**:
     * Checks whether every record in KRA has a matching invoice and whether each extracted invoice has a matching KRA record (within `sales` and `purchases` separately):
       1. **Match KRA Supplier/Counterparty PIN with Invoice Supplier/Counterparty PIN** (`counterparty_pin`).
       2. **Match Invoice Number with KRA Invoice Number** (`invoice_no` / `cu_invoice_no` / `trader_invoice_no`, with fallback probable matching on `PIN + date + total ± 1 KES`).
       3. **Classify Every Transaction**:
          * **Matched (`matched`)**: Supplier PIN, invoice number, and amounts match within `±1 KES`.
          * **Amount Mismatch (`amount_mismatch`)**: Supplier PIN and invoice number match, but taxable, VAT, or total amounts differ beyond `±1 KES`.
          * **Missing in KRA (`missing_in_kra`)**: Extracted PDF invoice has no matching record in the KRA Excel sheet.
          * **Missing Invoice, But in KRA (`missing_in_invoices`)**: KRA Excel record has no matching uploaded PDF invoice.
   * **Stage 3 — Simple Reconciliation Report + Uniform List Presentation**:
     * At the top of `Tasks & Issues` (alongside the validation summary lines), displays a simple, plain-language reconciliation report summarizing what was done—e.g., *"Matched 20 invoices · 3 missing in KRA · 1 amount mismatch · 2 missing invoices but in KRA"* (never bloated multi-card KPI dashboards).
     * Below the summary, every failed validation invoice tile, amount mismatch, probable match, missing in KRA invoice, or missing invoice in KRA is rendered as a clean, uniform list row with a clear issue badge, concise description, tabular-numeral variance, and a direct action to preview the source document or mark resolved.

---

## 4. Two-Pass UI Design Standard

### Pass 1: Intentional Plan & Token Registry
* **Aesthetic Direction**: *Quiet Editorial Utility* — crisp paper-white surfaces, high-contrast ink typography, subtle hairline row separators, and a single solid dark ink primary action button.
* **Color Tokens**:
  * `--bg-canvas`: `#FAFAFA` (Warm neutral ground)
  * `--bg-surface`: `#FFFFFF` (List and preview surface)
  * `--bg-subtle`: `#F4F4F5` (Row hover and quiet pill surface)
  * `--text-primary`: `#18181B` (Full ink for headings, client names, project titles, file names)
  * `--text-secondary`: `#71717A` (Secondary metadata: project time, project type, file size, dates)
  * `--border-quiet`: `#E4E4E7` (Subtle structural row dividers)
  * `--accent-primary`: `#18181B` (Primary solid action fill)
* **Typography Roles**:
  * **Page Title (`h1`)**: `24px–28px`, `font-semibold`, tracking `-0.02em`, line-height `1.2`
  * **List Row Primary**: `15px–16px`, `font-medium`, color `--text-primary`
  * **List Row Metadata**: `13px–14px`, `font-normal`, color `--text-secondary`, tabular numerals (`tabular-nums`)

### Pass 2: ASCII Structural Layout Blueprint

```text
1. Projects Tab (/) — Single Main CTA: [ + New Project ]
+-----------------------------------------------------------------------------------+
|  LedgerFlow                        [ Projects ]   [ Clients ]                     |
+-----------------------------------------------------------------------------------+
|                                                                                   |
|  Projects                                                      [ + New Project ]  |
|                                                                                   |
|  -------------------------------------------------------------------------------  |
|  Acme Logistics LLC · Tax Filing                        Oct 2026      [Delete] -> |
|  -------------------------------------------------------------------------------  |
|  BrightWave Technologies · Monthly Bookkeeping          Oct 2026      [Delete] -> |
|  -------------------------------------------------------------------------------  |
|  Summit Peak Advisory · Payroll                         Sep 2026      [Delete] -> |
|  -------------------------------------------------------------------------------  |
+-----------------------------------------------------------------------------------+

2. Clients Tab (/clients) — Single Main CTA: [ + New Client ]
+-----------------------------------------------------------------------------------+
|  LedgerFlow                        [ Projects ]   [ Clients ]                     |
+-----------------------------------------------------------------------------------+
|                                                                                   |
|  Clients                                                        [ + New Client ]  |
|                                                                                   |
|  -------------------------------------------------------------------------------  |
|  Acme Logistics LLC                                     2 projects    [Delete] -> |
|  -------------------------------------------------------------------------------  |
|  BrightWave Technologies Inc.                           2 projects    [Delete] -> |
|  -------------------------------------------------------------------------------  |
+-----------------------------------------------------------------------------------+

3. Drill-down 1: Open Client (/clients/[clientId]) — Single Main CTA: [ + New Project ]
+-----------------------------------------------------------------------------------+
|  <- Clients                                                                       |
|  Acme Logistics LLC                                            [ + New Project ]  |
|                                                                                   |
|  -------------------------------------------------------------------------------  |
|  Tax Filing                                             Oct 2026      [Delete] -> |
|  -------------------------------------------------------------------------------  |
|  Monthly Bookkeeping                                    Sep 2026      [Delete] -> |
|  -------------------------------------------------------------------------------  |
+-----------------------------------------------------------------------------------+

4a. Drill-down 2: Open Project — Documents Tab (/clients/[clientId]/months/[monthId])
+-----------------------------------------------------------------------------------+
|  <- Acme Logistics LLC                                                            |
|  Tax Filing · Oct 2026                 [ 2/3 extracted ]      [ + New Documents ] |
|                                                                                   |
|  [ Documents (4) ]   [ Tasks & Issues (3) ]                                       |
|  -------------------------------------------------------------------------------  |
|  [XLSM]  KRA_Prepopulated_Oct2026.xlsm        Macro Excel      1.4 MB  [Delete]   |
|  -------------------------------------------------------------------------------  |
|  [PDF]   Vendor_Invoice_INV-1049.pdf          PDF Document     840 KB  [Delete]   |
|  -------------------------------------------------------------------------------  |
|  [PDF]   Client_Billing_092026.pdf            PDF Document     520 KB  [Delete]   |
|  -------------------------------------------------------------------------------  |
|  [PDF]   Office_Supplies_Receipt.pdf          PDF Document     210 KB  [Delete]   |
|  -------------------------------------------------------------------------------  |
+-----------------------------------------------------------------------------------+

4b. Drill-down 2: Open Project — Tasks & Issues Tab (/clients/[clientId]/months/[monthId])
+-----------------------------------------------------------------------------------+
|  <- Acme Logistics LLC                                                            |
|  Tax Filing · Oct 2026                 [ 2/3 extracted ]   [ Run Reconciliation ] |
|                                                                                   |
|  [ Documents (4) ]   [ Tasks & Issues (3) ]                                       |
|                                                                                   |
|  Validated 30 sales eTIMS invoices · 1 with errors                                |
|  Validated 18 purchase invoices · All passed                                      |
|  KRA Reconciliation: Matched 20 invoices · 3 missing in KRA · 1 amount mismatch   |
|                      · 2 missing invoices but in KRA                              |
|  -------------------------------------------------------------------------------  |
|  [SALES ERROR]  Client_Billing_092026.pdf                                [View] ->|
|                 • Missing eTIMS Control Unit (CU) serial number                   |
|                 • VAT amount does not match 16% of taxable value                  |
|  -------------------------------------------------------------------------------  |
|  [MISMATCH]     INV-1049 · P051234567A       VAT differs by KES 1,200    [View] ->|
|  -------------------------------------------------------------------------------  |
|  [MISSING PDF]  CU-01109921 · P059876543B    In KRA, missing PDF         [Open] ->|
|  -------------------------------------------------------------------------------  |
+-----------------------------------------------------------------------------------+
```

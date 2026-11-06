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
     * **Nested Project View (`/clients/[clientId]/months/[monthId]`)**: Lists that project's documents/files. Single primary CTA: **`+ New Documents`**. Each document row includes an option to delete the file.
     * **File View / Preview**: Opening a file displays a clean preview of that document (Images, PDFs, Excel / Macro-enabled Excel `.xlsm`/`.xlsx`, and Word Docs `.doc`/`.docx`).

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
3. **File Entity & Supported Formats**:
   * Files belong directly to a Project (no mandatory multi-tier sub-folder maze required to view or add files).
   * First-class support and preview handling for:
     * **Images**: `.png`, `.jpg`, `.jpeg`, `.webp`, `.gif`
     * **PDF Documents**: `.pdf`
     * **Spreadsheets & Macro-Enabled Excel**: `.xlsx`, `.xlsm`, `.xls`, `.csv`
     * **Word Documents**: `.docx`, `.doc`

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

4. Drill-down 2: Open Project (/clients/[clientId]/months/[monthId]) — Single Main CTA: [ + New Documents ]
+-----------------------------------------------------------------------------------+
|  <- Acme Logistics LLC                                                            |
|  Tax Filing · Oct 2026                                       [ + New Documents ]  |
|                                                                                   |
|  -------------------------------------------------------------------------------  |
|  [XLSM]  Q3_Tax_Macro_Workbook.xlsm          Macro Excel      1.4 MB  [Delete]    |
|  -------------------------------------------------------------------------------  |
|  [PDF]   IRS_Form_1120_Draft.pdf             PDF Document     840 KB  [Delete]    |
|  -------------------------------------------------------------------------------  |
|  [DOCX]  Client_Notes_Summary.docx           Word Document    120 KB  [Delete]    |
|  -------------------------------------------------------------------------------  |
|  [IMG]   Signed_Authorization_Scan.png       Image            2.1 MB  [Delete]    |
|  -------------------------------------------------------------------------------  |
+-----------------------------------------------------------------------------------+
```

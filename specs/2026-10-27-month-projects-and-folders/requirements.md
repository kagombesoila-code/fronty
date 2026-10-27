# Requirements: Month Projects & Hierarchical Folder System UI

## 1. Context & Background
This feature represents **Phase 3** of the Accounting Firm Document Management Platform frontend workspace as outlined in `specs/roadmap.md`. 

Per `specs/mission.md` and `specs/tech-stack.md`, accounting firm workflows are inherently calendar-driven. Reconciliations, payroll summaries, sales tax filings, and financial closes recur every month. Standard cloud drives (such as Google Drive or Dropbox) organize files arbitrarily, creating chaotic folder sprawl and forcing accountants to hunt across disjointed directories.

In Phase 1, the foundational layout, design system primitives, TypeScript domain models, and persistent mock service store were built. In Phase 2, the Client Directory and client CRUD workflows were completed.

Phase 3 introduces the **hierarchical period structure** and **Windows file system-inspired categorized folder explorer**, enabling accountants to:
1. Navigate from any client into their chronological monthly accounting cycles.
2. Create new month project containers with duplicate period guards.
3. Access a dedicated month workspace featuring a Windows Explorer-inspired, collapsible category folder system for all 6 standardized accounting classifications.
4. Seamlessly transition month cycle statuses (`Open`, `In Review`, `Reconciled`, `Closed`) backed by a protective Close Guard.

---

## 2. Scope & Objectives

### In-Scope
1. **Client Detail Dashboard (`/clients/[clientId]`)**:
   - Client profile summary banner displaying business name, primary contact, email, phone, Tax ID (EIN), fiscal year end, and CPA internal notes.
   - Header actions: `+ Add Month Project` and `Edit Client`.
   - Chronological list view of all monthly accounting cycles (sorted descending, newest first).
   - Minimalist, high-signal month row elements: month/year label (e.g., "October 2026"), status badge, target reconciliation date, and total file count badge.
   - 1-click navigation into any month project workspace.
   - Empty state when a client has zero month projects, with a direct trigger to create the first monthly cycle.
2. **"Add Month Project" Modal & Validation**:
   - Modal dialog overlay for creating a new monthly accounting cycle for the client.
   - Inputs:
     - Year selector (current year, previous year, next year).
     - Month selector (January through December).
     - Initial Status selector (`open` default, `in_review`).
     - Target Close Date (optional date picker).
   - Real-time duplicate period validation: prevents adding a month project for a period that already exists for that client (e.g. error: *"October 2026 already exists for this client"*).
   - Successful submission adds the month project via `IAccountingService.createMonthProject`, triggers an optimistic update, shows a Sonner success toast, and lists the new period immediately.
3. **Month Project Workspace (`/clients/[clientId]/months/[monthId]`)**:
   - Workspace header presenting Client Business Name, Month Label (e.g. "October 2026"), and active status badge.
   - Status switcher dropdown allowing transition between `open`, `in_review`, `reconciled`, and `closed`.
   - **Close Guard**: A confirmation dialog triggered when selecting `closed`, warning the CPA that the period will be marked closed.
   - Dynamic 3-level breadcrumb navigation: `Clients > [Client Name] > [Month Label]` with 1-click return to Client Detail or Client Directory.
4. **Windows File System-Inspired Collapsible Category Folder Explorer**:
   - Structured list of the 6 standardized accounting categories:
     1. 🏦 **Bank Statements** (`bank_statements`)
     2. 🧾 **Invoices** (`invoices`)
     3. 💳 **Receipts & Expenses** (`receipts`)
     4. 👥 **Payroll Records** (`payroll`)
     5. 📑 **Tax & Compliance Documents** (`tax`)
     6. 📁 **General / Working Papers** (`general`)
   - **Accordion Expansion Behavior**: List-based category folders inspired by Windows Explorer. Clicking a category expands its folder section to reveal contained files, while automatically collapsing any previously open category folder section (accordion mode).
   - Each category row displays:
     - Folder icon (closed/open state indicator).
     - Category name & brief description.
     - Live file count badge (e.g. "4 files").
     - Chevron indicator demonstrating expansion state.
   - Expanded category view presents:
     - List of files currently stored in that category (file name, size, type icon, upload date).
     - Clean empty state when no files exist yet, displaying an informational placeholder ready for Phase 4 drag-and-drop upload integration.

### Out-of-Scope (Deferred to Later Phases)
- Drag-and-drop upload dropzones, file transfer progress bars, and file deletion modals (Scheduled for Phase 4).
- In-browser file previewers (PDF/image modal viewers) and download handlers (Scheduled for Phase 4).
- Direct Firebase/Firestore SDK live cloud authentication and cloud storage sync (Scheduled for Phase 5).
- External client portal uploads or permissions (Internal accounting firm workspace only).

---

## 3. Key Architectural & UX Decisions

### Decision 1: Clean Month List View Presentation
- **Decision**: On the Client Detail page (`/clients/[clientId]`), present month projects in a clean chronological list format (newest first). Each row highlights the month name (e.g. "October 2026"), status badge, target reconciliation date, and total file count, with a click target opening that month's workspace.
- **Rationale**: User explicitly requested a simple list format ("list of months like january thing and stuff, with just few info maybe file count. when clicked we get to see list of files in there"). This avoids visual clutter, offers rapid scannability, and provides an immediate mental map of the client's accounting timeline.

### Decision 2: Windows File System-Inspired Collapsible Category Folders
- **Decision**: In the Month Project Workspace (`/clients/[clientId]/months/[monthId]`), present the 6 standardized financial categories as a vertical list of collapsible folder sections styled like Windows Explorer. When one category is clicked, it expands to show its files, and all other category sections collapse.
- **Rationale**: User explicitly directed: *"Be inspired by like windows file system. Be in list form section for each but collapsible. when one section is expanded the other sections collapse"*. This provides a familiar desktop-like hierarchical navigation model, prevents vertical scrolling fatigue, and keeps the accountant focused on one document classification at a time.

### Decision 3: Flexible Status Transitions with Close Guard
- **Decision**: Provide an interactive status dropdown allowing accountants to switch between `open`, `in_review`, `reconciled`, and `closed`. Transitioning to `closed` triggers a confirmation prompt ("Close Period?") to prevent accidental closeouts.
- **Rationale**: User selected *"Flexible with Close Guard"*. Real accounting workflows require flexibility (e.g., an accountant might need to review documents before reconciling, or adjust status flexibly), but closing a fiscal month is a significant milestone that warrants confirmation.

### Decision 4: Period Uniqueness & Duplicate Prevention
- **Decision**: The "Add Month Project" modal checks existing client month projects before submission. If a project with the same year and month already exists, the submit button is disabled and a clear validation warning is shown.
- **Rationale**: In accounting, having two separate "October 2026" containers for the same client would fragment financial records and cause reconciliation confusion.

### Decision 5: Deep Route Structure & Breadcrumbs
- **Decision**: Follow standard Next.js App Router nested routes:
  - Client Directory: `/clients`
  - Client Detail: `/clients/[clientId]`
  - Month Workspace: `/clients/[clientId]/months/[monthId]`
  The top breadcrumb bar dynamically tracks the hierarchy: `Clients > [Client Name] > [Month Label]` and supports 1-click back navigation.
- **Rationale**: Conforms to standard RESTful nested URL design, ensures every client and month view is directly linkable and bookmarkable, and coordinates with `AccountingContext`.

---

## 4. Detailed Functional Specifications

### 4.1 Client Detail Dashboard (`/clients/[clientId]`)
- **Profile Header Card**:
  - Client Business Name, status badge (`Active` / `Archived`).
  - Contact Person, clickable Email (`mailto:`), Phone (`tel:`).
  - Tax ID (EIN) badge, Fiscal Year End badge.
  - Internal CPA notes box (collapsible or styled callout).
  - Quick action buttons: `+ New Month Project` (primary) and `Edit Client` (secondary, opens edit modal).
- **Month Projects Section**:
  - Section Title: "Monthly Accounting Cycles" with count badge.
  - Quick summary: Open periods count, Reconciled periods count.
  - **Month List Item Layout**:
    - Left: Calendar icon, Month Period Label (e.g., "October 2026"), Fiscal Year pill.
    - Center: Target close date indicator (e.g., "Target: Nov 15, 2026"), status badge.
    - Right: Total files counter badge (e.g., "12 documents"), "Open Workspace →" action button.
    - Entire row is clickable to navigate to `/clients/[clientId]/months/[monthId]`.
  - **Empty State**:
    - Displayed when the client has 0 month projects.
    - Prompt: "No monthly cycles created yet. Start by creating the first month project for this client."
    - Action button: `+ Create Month Project`.

### 4.2 Add Month Project Modal
- **Trigger**: Click `+ Add Month Project` on Client Detail page header or empty state.
- **Fields**:
  - **Year**: Select dropdown (e.g., 2027, 2026, 2025, 2024), defaults to current year.
  - **Month**: Select dropdown (January – December), defaults to current or upcoming month.
  - **Status**: Select dropdown (`open`, `in_review`), defaults to `open`.
  - **Target Close Date**: Date input (optional, defaults to 15th of the following month).
- **Validation**:
  - Period collision check: If `year` and `month` match an existing month project for `clientId`, display inline warning: *"A month project for [Month Year] already exists for this client."* Disable submission.
- **Actions**:
  - `Cancel`: Closes modal without saving.
  - `Create Period`: Submits to `IAccountingService.createMonthProject`, triggers success toast, and lists the new period immediately.

### 4.3 Month Project Workspace (`/clients/[clientId]/months/[monthId]`)
- **Workspace Header**:
  - Client name link (returns to `/clients/[clientId]`).
  - Month Label heading (e.g. "October 2026 Workspace").
  - Status switcher dropdown with current status badge.
  - Target close date chip and total document counter.
- **Status Switcher Dropdown**:
  - Options:
    - 🟢 `Open` (Active bookkeeping in progress)
    - 🟡 `In Review` (Under CPA review / reconciliation)
    - 🔵 `Reconciled` (Accounts balanced and reconciled)
    - 🟣 `Closed` (Period locked and finalized)
  - Selecting `Closed` opens the **Close Guard** confirmation dialog.
- **Close Guard Dialog**:
  - Title: "Close Accounting Period?"
  - Body: "Are you sure you want to mark **[Month Label]** as Closed for **[Client Name]**? This signifies that all reconciliations and financial statements for this period are complete."
  - Actions: `Cancel` (reverts status selection), `Confirm Close` (updates status to `closed`).

### 4.4 Windows File System Collapsible Category Folders
- Displays all 6 standard categories in an accordion list:
  1. `bank_statements` — Bank & Credit Card Statements
  2. `invoices` — Accounts Payable & Accounts Receivable
  3. `receipts` — Receipts & Expense Documentation
  4. `payroll` — Payroll Records & Tax Withholdings
  5. `tax` — Tax Returns, Forms & Compliance
  6. `general` — General Working Papers & Spreadsheets
- **Interactive Behavior**:
  - Clicking a category row toggles it open.
  - When a category opens, any currently open category section closes automatically.
  - The first category with files (or `bank_statements`) defaults to expanded on first load.
- **Category Row Elements**:
  - Folder icon (Folder Closed when collapsed, Folder Open when expanded).
  - Category label (e.g., "Bank Statements").
  - Description subtitle (e.g., "Checking, savings, and credit card monthly statements").
  - Badge with file count (e.g. `4 files`).
  - Chevron right (when closed) / Chevron down (when open).
- **Expanded Category Contents**:
  - Renders a clean list of files belonging to that category in that month project.
  - File columns/items:
    - File icon by type (PDF, spreadsheet, image, generic).
    - File name and original name.
    - File size (formatted KB/MB via helper).
    - Upload timestamp.
    - Uploaded by (e.g. "Accountant / Mock").
  - If category has 0 files:
    - Renders an empty folder state with icon, message ("No files uploaded to [Category Name] yet"), and placeholder indicator ("File upload capability available in Phase 4").

---

## 5. Non-Functional Requirements
- **Performance**: Instantaneous client-side navigation between clients and month projects (<50ms transition) leveraging Next.js client caching and reactive mock store state.
- **Accessibility**:
  - Accordion folder buttons include proper `aria-expanded="true|false"` and `aria-controls` attributes.
  - Modals include keyboard focus containment and `Escape` key listeners.
- **Visual Design & Layout Consistency**: Matches existing clean slate and indigo accounting firm aesthetic (Tailwind CSS v4, Lucide icons, Sonner toasts).
- **Strict Typing**: Full compliance with `MonthProject`, `FileItem`, `FileCategory`, `Client` domain interfaces without `any` casts.
- **Build Quality**: Clean compile with zero TypeScript errors under `npx tsc --noEmit` and production Next.js build (`npm run build`).
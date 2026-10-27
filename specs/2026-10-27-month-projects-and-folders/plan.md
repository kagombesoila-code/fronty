# Implementation Plan: Month Projects & Hierarchical Folder System UI

This implementation plan details the step-by-step development of **Phase 3: Month Projects & Hierarchical Folder System UI**, organized into numbered task groups following our progressive execution strategy.

---

## Task Group 1: Routing & Client Detail Dashboard (`/clients/[clientId]`)
- [ ] **1.1 Client Detail Page Route Setup**
  - Create `app/clients/[clientId]/page.tsx` with dynamic route parameter handling.
  - Fetch client and their month projects from `IAccountingService` via `AccountingContext`.
  - Handle client not found with a friendly missing-client fallback state and redirect option.
  - Synchronize active client state in `AccountingContext` so sidebar highlights the active client.
- [ ] **1.2 Client Profile Header Card Component**
  - Build `<ClientProfileHeader />` in `src/components/clients/client-profile-header.tsx`:
    - Display Business Name, status badge, Tax ID (EIN), contact person, email (with `mailto:`), phone (with `tel:`), fiscal year end, and internal notes.
    - Add header action buttons: `+ Add Month Project` (opens creation modal) and `Edit Client` (opens existing edit modal).
- [ ] **1.3 Chronological Month Projects List Component**
  - Build `<MonthProjectsList />` in `src/components/months/month-projects-list.tsx`:
    - Render a clean chronological list of month cycles sorted descending (newest month first).
    - Each month row displays:
      - Calendar icon and period label (e.g. "October 2026").
      - Status badge (`Open`, `In Review`, `Reconciled`, `Closed`).
      - Target reconciliation close date.
      - Total file count badge (e.g. "6 files").
      - Clickable row leading to `/clients/[clientId]/months/[monthId]`.
    - Provide an empty state component `<MonthProjectsEmptyState />` for clients with zero month projects, with a direct trigger to open the creation modal.
- [ ] **1.4 Breadcrumb Integration for Client Detail**
  - Update `src/components/layout/breadcrumbs.tsx` to resolve `/clients/[clientId]` dynamically as `Clients > [Client Business Name]`.

---

## Task Group 2: "Add Month Project" Modal & Validation
- [ ] **2.1 Modal Dialog Shell & Form Component**
  - Create `src/components/months/add-month-project-modal.tsx`:
    - Reusable modal dialog with focus trapping and backdrop dismissal.
    - Controlled inputs for Year (selector), Month (January – December selector), Initial Status (`open` default), and Target Close Date (date picker).
    - Intelligent defaults: current year and current or next month; target close date defaulted to 15th of following month.
- [ ] **2.2 Duplicate Period Prevention Logic**
  - Add client-side validation logic verifying that the selected `year` and `month` are not already present in the client's existing `monthProjects`.
  - If a duplicate period is detected:
    - Display an inline warning badge: *"A month project for [Month Year] already exists for this client."*
    - Disable the submission button.
- [ ] **2.3 Service Integration & Feedback**
  - Wire form submission to `createMonthProject` in `IAccountingService`.
  - Trigger Sonner success toast: *"Month project [Month Year] created successfully"*.
  - Immediately reflect the new month project in the list and auto-navigate or highlight the new period.

---

## Task Group 3: Month Project Workspace (`/clients/[clientId]/months/[monthId]`)
- [ ] **3.1 Workspace Page Route & Layout**
  - Create `app/clients/[clientId]/months/[monthId]/page.tsx`.
  - Load the specific client and month project using route parameters.
  - Handle invalid client or month project IDs gracefully with error boundary or redirection.
- [ ] **3.2 Workspace Header Bar**
  - Build `<MonthWorkspaceHeader />` in `src/components/months/month-workspace-header.tsx`:
    - Back link / button returning to client detail page (`/clients/[clientId]`).
    - Month period title (e.g. "October 2026 Workspace") and client name subtitle.
    - Quick metrics summary: total files, target close date.
    - Status switcher dropdown.
- [ ] **3.3 Status Switcher Dropdown & Close Guard Confirmation**
  - Build `<MonthStatusDropdown />` in `src/components/months/month-status-dropdown.tsx`:
    - Dropdown menu allowing selection of `open`, `in_review`, `reconciled`, or `closed`.
    - Selecting `open`, `in_review`, or `reconciled` immediately updates the status and shows a toast.
    - Build `<CloseMonthGuardModal />` in `src/components/months/close-month-guard-modal.tsx`:
      - Triggered when the user selects `closed`.
      - Prompts CPA to confirm closing the accounting period.
      - On confirmation, updates status via `updateMonthProjectStatus` in `IAccountingService` and displays confirmation toast.
- [ ] **3.4 Deep Breadcrumbs Integration**
  - Update `src/components/layout/breadcrumbs.tsx` to handle 3-level route: `Clients > [Client Name] > [Month Year]`.

---

## Task Group 4: Windows File System-Inspired Collapsible Category Folder Explorer
- [ ] **4.1 Category Constants & Domain Utilities**
  - Define category metadata helper in `src/lib/constants/categories.ts`:
    - Standard keys: `bank_statements`, `invoices`, `receipts`, `payroll`, `tax`, `general`.
    - Labels, accounting descriptions, and specific Lucide icons for each category.
- [ ] **4.2 Collapsible Category Folder Accordion Container**
  - Build `<CategoryFolderExplorer />` in `src/components/folders/category-folder-explorer.tsx`:
    - Vertical list of all 6 category folders inspired by Windows Explorer file tree.
    - Single-expanded accordion state management: when one category folder section expands, all other sections automatically collapse.
    - Default expansion state: automatically expands the first category containing files (or defaults to `bank_statements`).
- [ ] **4.3 Category Folder Row Header Primitive**
  - Build `<CategoryFolderRow />` in `src/components/folders/category-folder-row.tsx`:
    - Closed folder icon (`Folder`) when collapsed; Open folder icon (`FolderOpen`) when expanded.
    - Category name, description subtitle, and badge with live file count (e.g., "4 files").
    - Chevron toggle indicator (`ChevronRight` vs `ChevronDown`).
    - Windows-style hover state and active state styling.
- [ ] **4.4 Nested Category File List View**
  - Build `<CategoryFileList />` in `src/components/folders/category-file-list.tsx`:
    - Rendered inside the expanded category folder section.
    - List of files belonging to the category:
      - Document icon matching file extension (PDF, Spreadsheet, Image, Generic document).
      - Display name, original filename, file size (formatted via `formatFileSize`), upload date, and uploadedBy label.
    - Clean empty folder state `<CategoryEmptyFolder />` when 0 files exist in that category, with a friendly placeholder message preparing for Phase 4 upload integration.

---

## Task Group 5: Quality Gates, Testing & Acceptance Verification
- [ ] **5.1 Type Safety & Static Analysis Verification**
  - Run `npx tsc --noEmit` to verify strict TypeScript adherence across all new routes, components, and hooks.
  - Run `npm run lint` to enforce formatting and Next.js / React 19 standards.
- [ ] **5.2 Production Build Verification**
  - Run `npm run build` to confirm static rendering, Turbopack bundling, and route generation succeed without issues.
- [ ] **5.3 End-to-End Interactive Verification**
  - Verify client detail dashboard loads client metadata and chronological month list.
  - Verify "Add Month Project" prevents duplicate periods and successfully adds new periods.
  - Verify entering month workspace displays correct breadcrumbs, status dropdown, and Close Guard.
  - Verify Windows file system collapsible accordion expands one category at a time and collapses others.
  - Verify category file lists and zero-file empty states render accurately with sample seed data.
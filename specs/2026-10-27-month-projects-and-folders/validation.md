# Validation & Acceptance Criteria: Month Projects & Hierarchical Folder System UI

## 1. Verification Strategy & Objectives
This document specifies the validation plan and acceptance criteria required to certify that **Phase 3: Month Projects & Hierarchical Folder System UI** has been implemented successfully and is ready to merge into main.

The verification covers:
1. **Client Detail Dashboard**: Correct rendering of client information and chronological month list.
2. **Month Project Creation & Duplicate Guard**: Validating period creation and strict duplicate prevention.
3. **Workspace Navigation & Breadcrumbs**: Seamless deep-link routing and hierarchical navigation.
4. **Status Transitions & Close Guard**: Testing status switching (`open`, `in_review`, `reconciled`, `closed`) and the Close Guard modal.
5. **Windows File System-Inspired Collapsible Folders**: Verifying the single-expanded accordion behavior across all 6 categories.
6. **File Listing**: Ensuring categorized files render properly with size, type icon, and timestamp.

---

## 2. Acceptance Criteria Matrix

| ID | Criterion | Validation Method | Expected Result | Pass/Fail |
|:---|:---|:---|:---|:---|
| **AC-1** | Client Detail Navigation | Click any client in Directory (`/clients`) | Navigates to `/clients/[clientId]`; client profile header displays business name, contact info, EIN, fiscal year end, and notes. | [ ] |
| **AC-2** | Chronological Month List | Inspect month list on `/clients/[clientId]` | All month projects are listed in descending chronological order (newest first) with period label, status badge, target date, and total file count. | [ ] |
| **AC-3** | Add Month Project Modal | Click `+ Add Month Project` | Modal opens with Year, Month, Status, and Target Date fields. Pre-fills intelligent defaults. | [ ] |
| **AC-4** | Duplicate Period Prevention | Select existing Year and Month combination | UI warns *"A month project for [Month Year] already exists for this client"* and disables submit button. | [ ] |
| **AC-5** | Month Project Creation Flow | Submit new unique Year and Month | New month project is created, Sonner toast confirms success, modal closes, and new month appears in the list. | [ ] |
| **AC-6** | Month Workspace Navigation | Click any month row in list | Navigates to `/clients/[clientId]/months/[monthId]`; workspace header displays client name, month title, and status. | [ ] |
| **AC-7** | Dynamic Breadcrumbs | Verify breadcrumb trail | Shows `Clients > [Client Name] > [Month Label]` with working links back to previous levels. | [ ] |
| **AC-8** | Flexible Status Transitions | Change status to `In Review` or `Reconciled` | Status immediately updates in service store, badge updates color, and toast confirms change. | [ ] |
| **AC-9** | Close Guard Confirmation | Select `Closed` in status dropdown | Close Guard confirmation modal opens. Clicking Confirm marks period as Closed; clicking Cancel reverts status. | [ ] |
| **AC-10**| 6 Standard Category Folders | Inspect category folder explorer | All 6 standardized categories are displayed in vertical list form: Bank Statements, Invoices, Receipts, Payroll, Tax, and General. | [ ] |
| **AC-11**| Windows-Style Accordion Behavior | Click any collapsed category folder | Category expands to show contents; any previously expanded category automatically collapses (single-expanded accordion). | [ ] |
| **AC-12**| Category File List View | Inspect expanded category with files | Displays file icon (by MIME type), file name, formatted size (KB/MB), upload timestamp, and uploader. | [ ] |
| **AC-13**| Empty Category Folder State | Expand category with 0 files | Renders clean empty folder state with placeholder indicating readiness for Phase 4 uploads. | [ ] |

---

## 3. Automated & Static Quality Gates

Before declaring the feature complete and mergeable, all static and build checks must pass without warnings or errors:

### 3.1 Strict TypeScript Compilation
```bash
npx tsc --noEmit
```
- **Requirement**: Zero TypeScript errors. All props, domain models, service methods, and route parameters must be strictly typed.

### 3.2 ESLint Code Quality
```bash
npm run lint
```
- **Requirement**: Zero lint errors or warnings. All Next.js and React 19 rules adhered to.

### 3.3 Next.js Production Build
```bash
npm run build
```
- **Requirement**: Full static page generation and Turbopack compilation succeed cleanly. All dynamic routes (`/clients/[clientId]`, `/clients/[clientId]/months/[monthId]`) generate proper client/server artifacts.

---

## 4. Manual Verification Walkthrough

Follow these sequential steps in the running application (`npm run dev`) to verify end-to-end functionality:

### Step 1: Client Detail Navigation
1. Open the application at `http://localhost:3000/clients`.
2. Click on **Acme Logistics LLC**.
3. Verify the browser URL updates to `/clients/client-1` (or respective client ID).
4. Verify the top breadcrumb shows `Clients > Acme Logistics LLC`.
5. Verify the Client Profile Header displays:
   - Business Name: Acme Logistics LLC
   - Tax ID: 12-3456789
   - Contact: Jane Smith (jane@acmelogistics.com)
   - Status: Active
   - Fiscal Year End: 12-31

### Step 2: Month Project List & Empty State
1. Observe the chronological list of month projects.
2. Verify existing months (e.g., October 2026, September 2026) appear sorted newest first.
3. Check that each row displays the month title, status badge, target close date, and file count badge.

### Step 3: Duplicate Period Guard & Creation
1. Click `+ Add Month Project`.
2. Select Year: `2026` and Month: `October` (an existing period).
3. Verify that the duplicate warning appears and the "Create Period" button is disabled.
4. Change Month to an unused period (e.g., `November` or `August`).
5. Verify the warning disappears and the submit button is enabled.
6. Click "Create Period".
7. Verify success toast appears and the new month is immediately listed in the chronological list.

### Step 4: Month Workspace & Breadcrumbs
1. Click on **October 2026** in the month list.
2. Verify navigation to `/clients/[clientId]/months/2026-10`.
3. Verify breadcrumbs show `Clients > Acme Logistics LLC > October 2026`.
4. Click "Acme Logistics LLC" in the breadcrumb to verify it navigates back to the client detail page, then return to the month workspace.

### Step 5: Status Transitions & Close Guard
1. Click the status dropdown in the header (currently `open` or `in_review`).
2. Select `Reconciled`. Verify status badge turns blue and toast confirms update.
3. Click the status dropdown and select `Closed`.
4. Verify the **Close Guard** confirmation modal appears asking to confirm closing the period.
5. Click "Cancel". Verify status remains `Reconciled`.
6. Select `Closed` again and click "Confirm Close".
7. Verify status updates to `Closed` and confirmation toast appears.

### Step 6: Windows File System-Style Category Folders
1. View the category folder list in the workspace.
2. Verify all 6 categories are present:
   - Bank Statements
   - Invoices
   - Receipts & Expenses
   - Payroll Records
   - Tax & Compliance
   - General / Working Papers
3. Notice which category is initially expanded (e.g. Bank Statements).
4. Click on **Invoices**.
5. Verify that **Invoices** expands to show its file list, and **Bank Statements** automatically collapses.
6. Click on **Payroll Records**.
7. Verify **Payroll Records** expands and **Invoices** collapses.
8. Expand an empty category (e.g. General or Tax). Verify the empty folder state renders with an informative message.

---

## 5. Merge Readiness Checklist
- [ ] Feature branch created (`feat/phase-3-month-projects`).
- [ ] All 3 specification files authored under `specs/2026-10-27-month-projects-and-folders/`:
  - [ ] `requirements.md`
  - [ ] `plan.md`
  - [ ] `validation.md`
- [ ] User preferences incorporated into specs (list presentation, Windows-style collapsible folders, flexible status with Close Guard).
- [ ] TypeScript compilation passes cleanly (`npx tsc --noEmit`).
- [ ] Next.js build completes with 0 errors (`npm run build`).
- [ ] All acceptance criteria (AC-1 through AC-13) verified.
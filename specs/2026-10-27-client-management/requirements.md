# Requirements: Client (User) Management UI & CRUD

## 1. Context & Background
This feature represents **Phase 2** of the Accounting Firm Document Management Platform frontend workspace as outlined in `specs/roadmap.md`. 

Per `specs/mission.md` and `specs/tech-stack.md`, the platform is purpose-built for CPAs, bookkeepers, and controllers managing multiple corporate and individual accounts. In Phase 1, the foundational application shell, design system utilities, TypeScript domain models, and persistent mock service layer were established. 

Phase 2 builds the core **Client Management Workflows**, empowering accountants to browse, search, create, edit, archive, and delete client profiles with complete data integrity matching the target Cloud Firestore schema (`clients/{clientId}`).

---

## 2. Scope & Objectives

### In-Scope
1. **Client Directory Page (`/` or `/clients`)**:
   - Dual-view client presentation: structured data table view and visual client cards view, with a toggle persistent across visits.
   - Real-time search filter matching client business name, primary contact person, email, or Tax ID (EIN).
   - Status filtering pills (`All`, `Active`, `Archived`) with live badge counters.
   - Client portfolio KPI stats header (Total Clients, Active Clients, Archived Clients, Total Monthly Close Projects).
   - Empty and zero-result search states with direct action triggers.
2. **"Add Client" Modal & Form**:
   - Focus-trapped, accessible modal dialog overlay.
   - Comprehensive input fields:
     - Business Name (required)
     - Primary Contact Person (optional)
     - Email (required, format validated)
     - Phone (optional, formatted)
     - Tax ID / EIN (optional, formatted `XX-XXXXXXX`)
     - Fiscal Year End (optional, month-day picker e.g. `12-31`)
     - Operational Status (`active` default)
     - Internal Notes (optional textarea for CPA reference)
   - Real-time client-side validation with immediate feedback and error state styling.
   - Successful submission adds the client to the reactive mock store, triggers an optimistic UI update, displays a Sonner toast notification, and automatically highlights/selects the new client.
3. **"Edit Client" Modal**:
   - Pre-populated form initialized with the selected client's current data.
   - Capability to edit all metadata fields and switch operational status between `active` and `archived`.
   - Update timestamp handling (`updatedAt` ISO 8601 string).
   - Success toast confirmation upon saving modifications.
4. **"Delete Client" Destructive Action Dialog**:
   - Confirmation modal with explicit cautionary notice detailing cascading deletion of associated month close cycles and financial documents.
   - Display summary of impacted month projects and files before confirmation.
   - Confirmation trigger to execute deletion through `IAccountingService.deleteClient(id)` with cascading cleanup.
   - Success toast notification upon removal and automatic redirection/reset of active client selection.

### Out-of-Scope (Deferred to Later Phases)
- Detailed Month Project cycle management and period creation modals (Scheduled for Phase 3).
- Category folder drill-down and file explorer workspace (Scheduled for Phase 3).
- Real drag-and-drop file uploaders, progress bars, and document previews (Scheduled for Phase 4).
- Direct Firebase/Firestore SDK authentication, rules, and backend integration (Scheduled for Phase 5).
- Client portal / external client self-service login (Firm internal workspace only).

---

## 3. Key Architectural & UX Decisions

1. **Routing & Directory Structure**:
   - **Decision**: Provide the Client Directory at `/clients` with `/` seamlessly directing to the directory when no active client is selected, and updating the sidebar and breadcrumbs accordingly.
   - **Rationale**: Keeps routing modular and bookmarkable while ensuring landing on the application immediately presents the CPA with their client portfolio.

2. **Form Architecture & Validation**:
   - **Decision**: Build a modular, reusable `<ClientForm />` component shared between Create and Edit modes with controlled inputs and clear error state rendering.
   - **Rationale**: Guarantees identical validation rules, input masks (EIN formatting `XX-XXXXXXX`, fiscal year-end formatting `MM-DD`), and visual design across both creation and editing flows while minimizing code duplication.

3. **Primary View Presentation (List Cards with Quick Action Buttons)**:
   - **Decision**: Default to a responsive list card view displaying primary contact information, fiscal metadata, notes preview, and prominent quick-action buttons (Open Workspace, Edit, Delete). A toggle for dense table view is also provided.
   - **Rationale**: User preference favors card/list cards for immediate readability of client contacts and one-click access to core actions.

4. **Cascading Deletion Safety**:
   - **Decision**: The delete confirmation dialog explicitly queries and communicates the count of associated month projects and files that will be permanently purged, featuring standard secondary `Cancel` and destructive `Delete Client` actions.
   - **Rationale**: Accidental deletion in accounting software results in catastrophic loss of reconciliation records; clear impact metrics provide sufficient and friction-appropriate protection.

5. **Post-Creation Navigation**:
   - **Decision**: After successful client creation, the user remains on the Client Directory with the newly created client visible, highlighted, and accompanied by a Sonner success toast.
   - **Rationale**: Allows accountants who are batch-onboarding multiple clients to stay in flow without being forced into an empty client workspace.

6. **State Synchronization via `AccountingContext`**:
   - **Decision**: All CRUD operations dispatch through the `useAccounting()` context hook, which manages `IAccountingService` persistence and updates state reactively.
   - **Rationale**: UI updates immediately reflect across the sidebar client switcher, directory counters, and breadcrumbs without requiring manual page reloads.

---

## 4. Detailed Functional Specifications

### 4.1 Client Directory (`/clients`)
- **Header Section**:
  - Title: "Client Management" or "Client Portfolio".
  - Subtitle: "Manage client organizations, tax profiles, and fiscal metadata."
  - Primary Action: `+ Add Client` button (prominent brand styling).
- **KPI Summary Cards**:
  - Total Clients count.
  - Active Accounts count.
  - Archived Accounts count.
- **Search & Filters Toolbar**:
  - Instant search input with clear (`X`) button. Matches: `name`, `contactPerson`, `email`, `taxId`.
  - Filter segmented buttons: `All`, `Active`, `Archived`.
  - View switcher buttons: Table view (`LayoutList` icon) and Card view (`LayoutGrid` icon).
- **Table View Columns**:
  - Client / Business Name & Tax ID.
  - Primary Contact (Name & Email).
  - Phone Number.
  - Fiscal Year End (`MM-DD`).
  - Status Badge (`Active` [green] / `Archived` [slate]).
  - Actions dropdown / button group (`Edit`, `View Months`, `Delete`).
- **Card View Items**:
  - Business header with status badge.
  - Primary contact details with clickable email and phone links.
  - Metadata badges: Tax ID, Fiscal Year End.
  - Notes excerpt (truncated to 2 lines).
  - Footer action buttons: `Manage`, `Edit`, `Delete`.

### 4.2 Add Client Modal
- **Trigger**: Click `+ Add Client` in top bar, directory header, or empty state.
- **Fields & Constraints**:
  - Business Name: text, required, min 2 chars.
  - Primary Contact: text, optional.
  - Email: email, required, valid email regex pattern.
  - Phone: tel, optional.
  - Tax ID (EIN): text, optional, formatted as `XX-XXXXXXX`.
  - Fiscal Year End: text/selector, optional, formatted as `MM-DD` (e.g. `12-31`).
  - Status: radio or segmented switch (`active` / `archived`), defaults to `active`.
  - Internal Notes: textarea, optional, max 500 chars.
- **Actions**: `Cancel` (dismisses modal), `Create Client` (submits).

### 4.3 Edit Client Modal
- **Trigger**: Click `Edit` on any client card, table row, or action menu.
- **Behavior**: Same form component as Add Client, pre-populated with current client attributes.
- **Actions**: `Cancel`, `Save Changes`.

### 4.4 Delete Client Confirmation Dialog
- **Trigger**: Click `Delete` on any client card or table row.
- **Content**:
  - Warning icon (`AlertTriangle`).
  - Header: "Delete Client Profile?"
  - Message: "Are you sure you want to delete **[Client Name]**? This action will permanently remove this client along with **[X] month close cycles** and **[Y] uploaded financial documents**."
- **Actions**: `Cancel` (secondary), `Delete Client` (destructive red).

---

## 5. Non-Functional Requirements
- **Performance**: Client filtering and view toggling operate smoothly on lists of 100+ clients with sub-16ms render updates.
- **Accessibility**: Modals meet WCAG 2.1 AA guidelines with `Escape` key close, focus containment, and proper `aria-labelledby` and `role="dialog"` attributes.
- **TypeScript & Linting**: 100% strict typing without `any`, compliant with Next.js 16 and React 19 standards.

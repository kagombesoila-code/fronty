# Implementation Plan: Client (User) Management UI & CRUD

This implementation plan outlines the development of complete client management capabilities for Phase 2, organized into numbered task groups following our progressive execution strategy.

---

## Task Group 1: Routing & Client Directory UI Layout
- [ ] **1.1 Directory Page Route Setup (`/clients`)**
  - Create `app/clients/page.tsx` with responsive layout container.
  - Implement navigation redirects and links from `/` and the sidebar to seamlessly connect the Client Directory.
  - Update breadcrumbs component to support `/clients` path resolution.
- [ ] **1.2 Portfolio KPI Summary Cards**
  - Build `<ClientMetricsBar />` component calculating and rendering:
    - Total Clients.
    - Active Accounts.
    - Archived Accounts.
    - Total Month Projects across portfolio.
  - Ensure reactive updates as clients are added, updated, or removed.
- [ ] **1.3 Search, Filter & View Mode Controls**
  - Build `<ClientToolbar />` component:
    - Search input filtering against `name`, `contactPerson`, `email`, and `taxId`.
    - Status pill tabs: `All`, `Active`, `Archived`.
    - View toggle buttons: Table View (`LayoutList`) vs Card View (`LayoutGrid`).
    - Sync view preference with `localStorage` so user preference persists across sessions.

---

## Task Group 2: Client Presentation Components (Table & Card Views)
- [ ] **2.1 Client Table View Component**
  - Create `<ClientTableView />` with clean tabular data rendering:
    - Columns: Client Name & Tax ID, Primary Contact, Phone, Fiscal Year End, Status badge, Actions.
    - Sorting by name and status.
    - Row-level action buttons (Edit, Delete, View Detail).
- [ ] **2.2 Client Card View Component**
  - Create `<ClientCardView />` with responsive card grid:
    - Card header with status badge (`Active` green, `Archived` muted).
    - Contact person, email, and phone with interactive quick actions (mailto, tel).
    - Tax ID and Fiscal Year End pills.
    - Internal notes preview.
    - Footer action toolbar.
- [ ] **2.3 Empty & Zero-Results States**
  - Create `<ClientEmptyState />`:
    - Zero clients state with prompt to create the first client.
    - Zero search results state with clear filter reset action.

---

## Task Group 3: Modal Architecture & Shared Client Form Component
- [ ] **3.1 Accessible Modal Dialog Shell**
  - Create `src/components/ui/modal.tsx`:
    - Focus trapping, backdrop blur, and `Escape` key dismissal.
    - Responsive viewport containment with accessible labels (`role="dialog"`).
- [ ] **3.2 Reusable Client Form Component**
  - Create `src/components/clients/client-form.tsx`:
    - Inputs for Business Name, Contact Person, Email, Phone, Tax ID, Fiscal Year End, Status, and Notes.
    - Built-in validation rules (required business name, valid email format, EIN format helper).
    - Clear field-level error messages and red border highlights.
    - Loading/submitting state with spinner feedback.

---

## Task Group 4: Add & Edit Client Workflows
- [ ] **4.1 "Add Client" Modal Integration**
  - Create `src/components/clients/add-client-modal.tsx`:
    - Controlled modal trigger and dismissal.
    - Connect form submission to `createClient` from `useAccounting()`.
    - Dispatch success toast (`sonner`) with client name.
    - Auto-select the newly created client or highlight in directory.
- [ ] **4.2 "Edit Client" Modal Integration**
  - Create `src/components/clients/edit-client-modal.tsx`:
    - Initialize form state from existing client record.
    - Allow updating all fields and toggling status between `active` and `archived`.
    - Connect submission to `updateClient` from `useAccounting()`.
    - Dispatch success toast upon update.

---

## Task Group 5: Destructive Action & Cascading Deletion Workflow
- [ ] **5.1 "Delete Client" Confirmation Dialog**
  - Create `src/components/clients/delete-client-modal.tsx`:
    - Prominent warning modal with danger styling.
    - Calculate and display cascading impact: number of month projects and files that will be removed.
    - Confirmation action calling `deleteClient` from `useAccounting()`.
    - Reset active client selection if the deleted client was currently active.
    - Dispatch success toast confirming deletion.

---

## Task Group 6: Quality Gates, Testing & Acceptance Verification
- [ ] **6.1 Type Safety & Static Analysis Verification**
  - Run `npx tsc --noEmit` to ensure zero TypeScript errors across all new client components.
  - Run `npm run lint` to enforce formatting and accessibility standards.
- [ ] **6.2 Production Build Verification**
  - Run `npm run build` to confirm static generation and bundle optimization succeed.
- [ ] **6.3 End-to-End Interactive Verification**
  - Verify client creation, validation errors, editing, archiving, searching, filtering, and cascading deletion in local environment.

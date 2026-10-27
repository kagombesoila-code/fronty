# Validation & Acceptance Criteria: Client (User) Management UI & CRUD

This document specifies the validation criteria, automated test gates, and interactive QA checklist required to verify that Phase 2 implementation is complete, robust, and ready to merge into `main`.

---

## 1. Automated Quality Gates

All automated checks must exit with status `0` and zero errors or warnings before merging.

### 1.1 Strict TypeScript Compilation
Run type checking across all files:
```bash
npx tsc --noEmit
```
- **Success Criteria**:
  - Exits with code `0`.
  - Zero type errors or implicit `any` in client components, modals, hooks, and pages.

### 1.2 ESLint Validation
Run Next.js linter:
```bash
npm run lint
```
- **Success Criteria**:
  - Exits with code `0`.
  - No unused variables, accessibility warnings, or syntax errors.

### 1.3 Production Build Verification
Verify static route generation and production compilation:
```bash
npm run build
```
- **Success Criteria**:
  - Exits with code `0`.
  - Routes `/clients` and `/` compile successfully without hydration mismatches or client/server boundary issues.

---

## 2. Interactive QA & Functional Verification Checklist

Launch the local development server with `npm run dev` and execute the following manual tests in a desktop browser:

### 2.1 Client Directory & Presentation
- [ ] **Table View**:
  - Client rows display Business Name, Contact Person, Email, Phone, Fiscal Year End, Status badge, and Action buttons.
  - Clicking on a client row selects or navigates to that client's context.
- [ ] **Card View**:
  - Switching to Card View renders responsive client cards with clear hierarchy.
  - Contact links (`mailto:`, `tel:`) function as expected.
- [ ] **Search & Filtering**:
  - Typing in the search bar filters the displayed clients dynamically by Name, Contact Person, Email, or Tax ID.
  - Clicking `Active` or `Archived` pills correctly filters by client operational status.
  - Zero-result search displays a friendly empty state with an option to reset filters.
- [ ] **KPI Summary Bar**:
  - Total Clients, Active Clients, and Archived counts match the dataset accurately.

### 2.2 Add Client Workflow
- [ ] **Modal Trigger**:
  - Clicking `+ Add Client` opens the modal with backdrop overlay and focus trapped inside.
- [ ] **Form Validation**:
  - Submitting without a Business Name or with an invalid email shows red inline validation errors.
  - Tax ID format helper guides input to standard `XX-XXXXXXX` structure.
- [ ] **Successful Creation**:
  - Submitting valid data creates the client in `MockAccountingService` and `localStorage`.
  - Success toast (`sonner`) appears with the new client's name.
  - The new client immediately appears in both the directory and sidebar client list.

### 2.3 Edit Client Workflow
- [ ] **Form Pre-population**:
  - Opening the Edit modal for an existing client pre-populates all existing data accurately.
- [ ] **Status Toggling**:
  - Changing status between `active` and `archived` updates the badge and moves the client between filter tabs.
- [ ] **Submission**:
  - Saving changes updates the client in the store, fires a success toast, and reflects instantly on the UI without reloading.

### 2.4 Delete Client & Cascading Impact
- [ ] **Confirmation Prompt**:
  - Clicking `Delete Client` opens a danger modal detailing the warning.
  - Shows the exact count of month projects and files associated with the client that will be deleted.
- [ ] **Cascading Deletion Execution**:
  - Confirming deletion removes the client, all related month projects, and files from storage.
  - If the deleted client was active in the workspace, the active client indicator is cleanly reset.
  - Success toast confirms the client has been deleted.

### 2.5 Persistence & Resilience
- [ ] **Browser Refresh Persistence**:
  - Created or edited clients persist in `localStorage` across page reloads (F5).
  - Selected view mode (Table vs Card) persists across page reloads.

---

## 3. Merge Readiness Definition of Done (DoD)

A pull request for Phase 2 is considered ready for merging when:
1. `npx tsc --noEmit` exits with `0`.
2. `npm run build` succeeds cleanly.
3. Interactive QA confirms all checklist items pass.
4. All tasks in `specs/2026-10-27-client-management/plan.md` are marked complete `[x]`.
5. `specs/roadmap.md` has Phase 2 items checked off `[x]`.

# Validation & Acceptance Criteria: Frontend Foundation & Service Contracts

This document outlines the acceptance criteria and verification gates required to validate that Phase 1 implementation is complete, stable, and ready to merge into `main`.

---

## 1. Automated Quality Gates

To pass validation, all automated checks below must exit with return code `0` and zero warnings/errors.

### 1.1 Strict TypeScript Compilation
Run strict type checking across the entire repository:
```bash
npx tsc --noEmit
```
- **Success Criteria**:
  - Exits with code `0`.
  - All domain interfaces (`Client`, `MonthProject`, `FileItem`, `IAccountingService`) compile with no type mismatches or implicit `any`.

### 1.2 ESLint Validation
Run the Next.js linter:
```bash
npm run lint
```
- **Success Criteria**:
  - Exits with code `0`.
  - No unused imports, accessibility warnings, or syntax errors.

### 1.3 Next.js Production Build
Verify that the application packages cleanly for production:
```bash
npm run build
```
- **Success Criteria**:
  - Exits with code `0`.
  - All App Router routes (`app/layout.tsx`, `app/page.tsx`) compile without hydration mismatches or client/server component boundary errors.

---

## 2. Interactive QA & Functional Verification Checklist

Run `npm run dev` and perform the following manual checks in a browser (`http://localhost:3000`):

### 2.1 Layout Shell & Design System
- [ ] **Persistent Sidebar**:
  - Sidebar renders cleanly on the left side of the viewport.
  - Firm name ("LedgerFlow CPA Workspace") and icons (`lucide-react`) render crisply.
  - Active navigation item has distinct focus/selected styling.
- [ ] **Top Header & Breadcrumbs**:
  - Header is fixed/sticky at the top with a clean bottom border.
  - Breadcrumbs display hierarchical path correctly (e.g., `Clients`).
- [ ] **Toast Notification Test**:
  - Triggering a toast notification (e.g. via Sonner test button or hook) displays a cleanly styled floating toast and automatically dismisses.
- [ ] **Responsive Behavior**:
  - The viewport layout behaves predictably at 1440px desktop, 1024px laptop, and collapses or handles smaller widths gracefully.

### 2.2 Service Abstraction & Reactive Mock Store
- [ ] **Seed Data Hydration**:
  - Initial load pulls seed clients (at least 3 sample clients) from `MockAccountingService`.
  - Client names, tax IDs, and status badges render accurately.
- [ ] **Local Storage Persistence**:
  - Adding or modifying a test record through the service interface persists after a full browser refresh (F5).
  - Resetting or clearing local storage cleanly falls back to the initial seed dataset without throwing null exceptions.
- [ ] **Context Provider Stability**:
  - `AccountingProvider` wraps child components without causing unnecessary re-renders.
  - `useAccounting()` hook returns the active service instance and initial data state without hydration mismatch errors.

---

## 3. Merge Readiness Definition of Done (DoD)

A pull request for Phase 1 is considered ready for merging when:
1. `npx tsc --noEmit` exits with `0`.
2. `npm run build` generates a production build without errors.
3. Interactive QA confirms the application shell, breadcrumbs, toasts, and mock store are operating as specified.
4. All tasks in `specs/2026-10-27-frontend-foundation/plan.md` are marked complete.
5. `specs/roadmap.md` has Phase 1 items checked off.

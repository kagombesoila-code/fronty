# Implementation Plan: Frontend Foundation, Design System & Service Contracts

This plan follows the **UI Shell First** execution strategy. We first establish the core UI packages, helper utilities, and visual application shell with stub layout data, then author the TypeScript domain models, implement the persistent mock service store, and bind everything together.

---

## Task Group 1: UI Foundation, Dependencies & Utilities
- [ ] **1.1 Install UI & Icon Dependencies**
  - Install runtime dependencies: `lucide-react`, `clsx`, `tailwind-merge`, and `sonner`.
  - Verify `package.json` reflects clean dependencies compatible with React 19 and Next.js 16.
- [ ] **1.2 Class Name Combiner Utility**
  - Create `src/lib/utils.ts` exporting `cn(...inputs: ClassValue[])` using `clsx` and `twMerge`.
  - Test edge cases (e.g. conflicting Tailwind utility overrides).
- [ ] **1.3 Root Font & Global Style Verification**
  - Verify `app/globals.css` properly imports Tailwind CSS v4 directives.
  - Set base background (`bg-slate-50` / neutral tone), typography defaults, and subtle borders fitting professional accounting software.

---

## Task Group 2: Application Shell, Sidebar & Navigation UI (UI Shell First)
- [ ] **2.1 Accounting Firm Sidebar Component**
  - Create `src/components/layout/sidebar.tsx`:
    - Firm branding header ("LedgerFlow CPA Workspace").
    - Navigation menu items: Clients (`Users` icon), Recent Periods (`Calendar` icon), Documents (`FolderArchive` icon).
    - Active client context badge / quick-switcher placeholder.
    - Firm profile / user footer.
- [ ] **2.2 Top Header & Dynamic Breadcrumb Bar**
  - Create `src/components/layout/header.tsx` and `src/components/layout/breadcrumbs.tsx`:
    - Responsive top navigation bar.
    - Dynamic breadcrumb component handling root, client-level, and month-level paths.
    - Quick search bar placeholder and firm notification bell.
- [ ] **2.3 Layout Shell & Toast Notifications Integration**
  - Update `app/layout.tsx`:
    - Integrate `Toaster` from `sonner` with rich colors enabled.
    - Wrap the application viewport in a persistent two-column desktop grid (Sidebar + Main Content Area with sticky Header).
  - Update `app/page.tsx` with an initial welcome dashboard overview to visually prove the shell layout.

---

## Task Group 3: TypeScript Domain Models & Contracts
- [ ] **3.1 Client Domain Models**
  - Create `src/types/client.ts` defining:
    - `Client` interface matching Firestore document format.
    - `CreateClientInput` and `UpdateClientInput`.
- [ ] **3.2 Month Project Domain Models**
  - Create `src/types/month-project.ts` defining:
    - `MonthProjectStatus` union (`"open" | "in_review" | "reconciled" | "closed"`).
    - `MonthProject` interface with `fileCounts` breakdown.
    - `CreateMonthProjectInput`.
- [ ] **3.3 File & Category Domain Models**
  - Create `src/types/file-item.ts` defining:
    - `FileCategory` union (6 standard accounting categories).
    - `CategoryMeta` dictionary (labels, icons, descriptions).
    - `FileItem` and `UploadFileInput` interfaces.

---

## Task Group 4: Accounting Service Abstraction & Persistent Reactive Store
- [ ] **4.1 Service Interface Contract**
  - Create `src/lib/services/accounting-service.ts` defining `IAccountingService`:
    - Client methods: `getClients`, `getClientById`, `createClient`, `updateClient`, `deleteClient`.
    - Month project methods: `getMonthProjects`, `getMonthProjectById`, `createMonthProject`, `updateMonthProjectStatus`, `deleteMonthProject`.
    - File methods: `getFiles`, `uploadFile`, `deleteFile`.
- [ ] **4.2 Realistic Accounting Seed Data**
  - Create `src/lib/services/seed-data.ts` with comprehensive sample data:
    - Minimum 3 clients (e.g. Acme Logistics LLC, BrightWave Technologies, Summit Peak Advisory).
    - Multiple month cycles per client (`2026-10`, `2026-09`, `2026-08`) with realistic statuses and target dates.
    - Sample file items across bank statements, payroll, invoices, tax forms, receipts, and general workpapers.
- [ ] **4.3 Persistent Mock Accounting Service Implementation**
  - Implement `MockAccountingService` in `src/lib/services/mock-accounting-service.ts`:
    - Uses browser `localStorage` as storage backend with seed fallback.
    - Simulates asynchronous latency (e.g., 50–150ms delay) to replicate real network behavior.
    - Enforces relational cascading logic (deleting a client cascades to its month projects and files).
- [ ] **4.4 React Context Provider & Service Hook**
  - Create `src/lib/context/accounting-context.tsx`:
    - `AccountingProvider` mounted in root layout.
    - `useAccounting()` custom hook for clean, reactive consumption in client components.
  - Wire breadcrumbs and sidebar active client indicator to read from the reactive context.

---

## Task Group 5: Smoke Testing, Quality Gates & Verification
- [ ] **5.1 Compilation & Lint Checks**
  - Run `npx tsc --noEmit` to ensure zero type errors across all new models, context, and components.
  - Run `npm run lint` to enforce formatting and Next.js ESLint standards.
- [ ] **5.2 Production Build Verification**
  - Execute `npm run build` to confirm static generation and bundle compilation succeed without warnings.
- [ ] **5.3 Interactive Verification**
  - Launch local dev server and inspect:
    - Sidebar renders with branding and navigation state.
    - Breadcrumbs display appropriately.
    - Sonner toasts fire correctly upon triggering test actions.
    - Initial seed data from `MockAccountingService` is readable via the context hook.

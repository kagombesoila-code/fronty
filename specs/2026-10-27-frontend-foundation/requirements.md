# Requirements: Frontend Foundation, Design System & Service Contracts

## 1. Context & Background
This feature represents **Phase 1** of the Accounting Firm Document Management Platform frontend workspace as outlined in `specs/roadmap.md`. 

The platform is designed specifically for CPAs, bookkeepers, and controllers to eliminate document sprawl and manage monthly accounting cycles effortlessly. Per `specs/mission.md` and `specs/tech-stack.md`, backend Cloud Firestore and Firebase Storage services are developed in a parallel project and will be connected in a later integration phase. In Phase 1, we establish the foundational UI shell, design system utilities, TypeScript domain models, and a reactive mock service layer that mirrors the exact target Firestore schema.

---

## 2. Scope & Objectives

### In-Scope
1. **Core UI Dependencies & Helpers**:
   - Install required packages: `lucide-react`, `clsx`, `tailwind-merge`, and `sonner`.
   - Setup `cn()` utility combining `clsx` and `tailwind-merge` in `src/lib/utils.ts`.
2. **Persistent Application Shell & Navigation Layout**:
   - Accounting firm sidebar with firm branding, primary navigation items, and active client switcher/indicator.
   - Top navigation bar featuring dynamic breadcrumb tracking (e.g., `Clients > Acme Logistics LLC > October 2026`).
   - Global Toast provider (`sonner`) integrated into the root layout (`app/layout.tsx`).
   - Clean, professional CPA-grade visual aesthetic using Tailwind CSS v4.
3. **TypeScript Domain Models & Schema Contracts**:
   - `src/types/client.ts`: `Client`, `CreateClientInput`, `UpdateClientInput`.
   - `src/types/month-project.ts`: `MonthProject`, `CreateMonthProjectInput`, `MonthProjectStatus`.
   - `src/types/file-item.ts`: `FileItem`, `FileCategory`, `CategoryMeta`, `UploadFileInput`.
4. **Service Abstraction & Persistent Reactive Mock Store**:
   - Define `IAccountingService` interface in `src/lib/services/accounting-service.ts`.
   - Implement `MockAccountingService` satisfying `IAccountingService` with realistic seed data for accounting clients, monthly close projects, and categorized files.
   - Support browser `localStorage` persistence so changes (creating clients/months) persist across browser refreshes during local testing.
   - Provide a React Context (`AccountingProvider`) and custom hook (`useAccountingService` or `useAccounting`) to expose the active service instance across client components.

### Out-of-Scope (Deferred to Later Phases)
- Full client CRUD screens and interactive forms (Scheduled for Phase 2).
- Month project management dashboards and folder drill-downs (Scheduled for Phase 3).
- Real drag-and-drop file uploader and preview/download modals (Scheduled for Phase 4).
- Direct Firebase / Cloud Firestore SDK connections and `.env.example` deployment guides (Scheduled for Phase 5).
- AI document intelligence features (Deferred).

---

## 3. Key Architectural Decisions

1. **State Management & Service Injection**:
   - **Decision**: React Context wrapping `MockAccountingService` with `localStorage` backing.
   - **Rationale**: Keeps client components decoupled from whether data originates from in-memory mocks or the live Firestore backend. Components interact with the typed `IAccountingService` methods. Local storage persistence allows realistic multi-step workflow testing without losing state on navigation.

2. **UI Execution Order**:
   - **Decision**: Implement UI Shell and design foundation first with stub data, followed by binding domain types and the persistent service layer.
   - **Rationale**: Validates responsive desktop ergonomics, layout whitespace, and navigation hierarchy immediately before wiring in service hooks.

3. **Data Hierarchy & Firestore Parity**:
   - **Decision**: Domain models strictly adhere to the 3-level Firestore structure: `clients/{clientId}/monthProjects/{monthProjectId}/files/{fileId}`.
   - **Rationale**: Ensures zero refactoring will be needed when swapping `MockAccountingService` for `FirebaseAccountingService` in Phase 5.

---

## 4. Detailed Functional & Non-Functional Requirements

### 4.1 UI Shell & Navigation Layout
- **Sidebar Navigation**:
  - Firm header: Platform name ("LedgerFlow" / "CPA Workspace") and firm indicator.
  - Primary links: Clients directory, Month Projects overview, Settings placeholder.
  - Active client indicator showing the currently selected client name when drilled down.
  - Collapse / mobile responsive adaptability.
- **Top Bar & Dynamic Breadcrumbs**:
  - Dynamically parse path or context state to show hierarchical trail: `Clients > [Client Name] > [Month Label]`.
  - Provide quick return links back up the hierarchy.
- **Sonner Toast System**:
  - Positioned top-right or bottom-right with rich colors enabled for feedback.

### 4.2 Domain Types & Service Contract
- Full TypeScript strict typing without `any`.
- Standard financial categories defined as string unions:
  - `bank_statements` (Bank Statements)
  - `invoices` (Invoices)
  - `receipts` (Receipts & Expenses)
  - `payroll` (Payroll Records)
  - `tax` (Tax & Compliance)
  - `general` (General / Working Papers)
- `IAccountingService` contract covering client, month project, and file operations.

### 4.3 Mock Accounting Store & Seed Data
- Realistic seed records including:
  - At least 3 sample corporate/individual clients (e.g., Acme Logistics LLC, BrightWave Technologies, Summit Peak Advisory).
  - Chronological month projects for each client (e.g., `2026-10`, `2026-09`, `2026-08`) with varied statuses (`open`, `in_review`, `reconciled`, `closed`).
  - Pre-populated file counts across the 6 categories.

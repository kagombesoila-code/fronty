# Requirements: Resilient Background Pipeline for Extraction, Validation & Reconciliation (Phase 12)

## 1. Context & Background

This specification defines **Phase 12: Resilient Background Pipeline & Status Continuation (Extraction, Validation & Reconciliation)** in `specs/roadmap.md`, guided by `specs/mission.md`, `specs/tech-stack.md`, and `specs/constitution.md`.

In Phases 8–11, the workspace established a three-stage automated document pipeline inside each project:
1. **Document Extraction (`extractionStatus`)**: Sequential 1-by-1 PDF invoice extraction via the Kaunty Extraction API (`https://kaunty-api-72527471091.us-central1.run.app`), storing `extractionData` on `users/{userId}/clients/{clientId}/projects/{projectId}/documents/{docId}`.
2. **Invoice Validation (`validationStatus`)**: Schema and business-rule validation for Sales eTIMS (`sales_etims`) and Purchase (`purchase`) invoices (`src/lib/validation/`), persisting `validationStatus` and `validationResult` on each document and validation issues in `issues/{issueId}`.
3. **KRA VAT Reconciliation (`reconciliationStatus` / `reconciliationSummary`)**: Canonical normalization (`NormalizedVatRecord`), strict Sales vs. Purchases partitioning (`PartitionedNormalizedData`), bidirectional PIN + invoice number matching, 4-way classification (`matched`, `amount_mismatch`, `missing_in_kra`, `missing_in_invoices`), and summary report persistence on `users/{userId}/clients/{clientId}/projects/{projectId}`.

### The Problem
Previously, pipeline orchestration was tightly coupled to the mounted `MonthWorkspace` component lifecycle (`/clients/[clientId]/months/[monthId]`):
- Navigating away to another page (e.g., `/clients` or `/`) unmounted `MonthWorkspace`, detaching UI callbacks (`isCancelled = true`).
- If the user navigated back while `activeProjectLocks` still held a lock for that project, `processProjectDocumentExtractions` returned early without re-attaching the newly mounted view's listener, leaving the UI frozen until manual refresh.
- If a page reload or navigation interrupted a run mid-flight:
  - Documents left in `extractionStatus === "extracting"` (without an active in-memory worker) were ignored by the resume check (`which only checked extractionStatus === "pending"`).
  - Documents that finished extraction (`extractionStatus === "completed"`) but had incomplete validation (`!validationStatus`, `"idle"`, or `"validating"`) were never automatically picked up to finish validation.
  - Projects where validation finished or a KRA Excel workbook was present, but KRA reconciliation had not completed (`reconciliationSummary` missing or older than the latest validated document / KRA workbook upload), were not automatically triggered to complete reconciliation.
- Additionally, legacy mock data and `MockAccountingService` fallback branches remained wired into `FirebaseAccountingService` and `AccountingProvider`, complicating state predictability.

---

## 2. Key Architectural & Product Decisions (From User Consultation)

### Decision 1: Background Execution + Explicit Status Tracking & Auto-Continuation
- **Run in Background Across Route Navigation**:
  - The 3-stage pipeline (`Extraction → Validation → KRA Reconciliation`) executes in a root-level background runner managed by the service and `AccountingProvider`, completely independent of whether `MonthWorkspace` remains mounted.
  - Navigating to `/`, `/clients`, or another project never aborts in-flight extraction, validation, or reconciliation tasks.
- **Explicit Per-Stage Status Tracking & Incomplete-Step Auto-Trigger**:
  - Track explicit statuses across documents and the project (`extractionStatus`, `validationStatus`, and project-level `pipelineStatus` / `reconciliationSummary`).
  - Whenever a project is opened, returned to, or inspected on app load, the runner inspects the persisted state of all project documents and the project record:
    1. **Incomplete Extraction**: Any `.pdf` with `extractionStatus` in `"pending"`, `"idle"`, `undefined`, or a stale `"extracting"` state (not currently being processed by an active in-memory worker) is queued and extracted.
    2. **Incomplete Validation**: Any `.pdf` with `extractionStatus === "completed"` whose `validationStatus` is missing, `"idle"`, or stale `"validating"` (not actively running) is automatically triggered to run validation.
    3. **Incomplete / Stale Reconciliation**: Whenever a project has validated PDFs or a KRA workbook and reconciliation is incomplete (e.g., `pipelineStatus` is incomplete, or `reconciliationSummary` is missing/older than the latest `validatedAt` or KRA workbook `uploadedAt`), KRA normalization, bidirectional matching, and summary generation are automatically triggered to finish.
- **Live Listener Re-Attachment on Navigation Return**:
  - When a user navigates away and returns to a project while its background pipeline is actively running, the service's per-project event bus immediately emits current progress and streams subsequent document/issue/summary updates to the remounted view without starting duplicate workers.

### Decision 2: Remove Mock Data & Follow the Existing 3-Step Pipeline Process
- **Remove Mock Data & Mock Fallback Layer**:
  - Remove mock seed files and mock service fallbacks (`src/lib/mock-data/seed.ts`, `src/lib/services/seed-data.ts`, `src/lib/services/mock-accounting-service.ts`, and `fallbackService` calls inside `FirebaseAccountingService` / `AccountingProvider`).
  - `FirebaseAccountingService` is the single service implementation backing `AccountingProvider`.
- **Preserve Existing Step-by-Step Domain Logic**:
  - Keep the established 3-step sequence (`1. Kaunty PDF Extraction` → `2. Sales eTIMS & Purchase Validation` → `3. KRA Excel & Invoice Normalization, Bidirectional Matching & Simple Reconciliation Report`) and existing UI layout (`Documents` | `Tasks & Issues` tabs, quiet progress pill, plain-language summaries).
  - Ensure KRA Excel workbooks can be parsed reliably during background or resumed reconciliation even after navigating away or reloading (by fetching from `downloadUrl` / Firebase Storage when the in-memory `File` cache is no longer present).

### Decision 3: Pipeline Resilience Automated Tests & Merge Quality Gates
- **Verification Standard**:
  - Add automated tests verifying background continuation across route unmount/remount, incomplete step detection (stale `"extracting"`, unvalidated `"completed"` PDFs, and unreconciled projects), in-flight subscriber re-attachment, and zero mock-data dependencies.
  - Enforce zero errors across `npm test`, `npx tsc --noEmit`, `npm run lint`, and `npm run build`.

---

## 3. Scope & Objectives

### In-Scope
1. **Remove Mock Data & Fallback Plumbing**:
   - Remove `src/lib/mock-data/seed.ts`, `src/lib/services/seed-data.ts`, and `src/lib/services/mock-accounting-service.ts`.
   - Clean up `FirebaseAccountingService` and `AccountingProvider` so all operations read and write directly against user-scoped Firestore (`users/{userId}/...`) and Firebase Storage without `fallbackService` indirection.
2. **Project Pipeline Status Model & Incomplete-Work Detector (`src/types/` & `src/lib/pipeline/`)**:
   - Define a clear helper `detectIncompleteProjectPipeline(files, project)` that inspects project documents and metadata to determine whether:
     - Stage 1 (Extraction) has pending or interrupted (`"extracting"` without an active in-memory worker) PDFs.
     - Stage 2 (Validation) has extracted PDFs (`extractionStatus === "completed"`) with missing, `"idle"`, or interrupted (`"validating"`) validation state.
     - Stage 3 (Reconciliation) needs to run because validation completed or a KRA workbook exists and `reconciliationSummary` is missing or older than the latest document extraction/validation/upload timestamp.
   - Track per-project in-flight state (`idle` | `extracting` | `validating` | `reconciling` | `completed` | `error`) in an observable background coordinator.
3. **Background Pipeline Runner & Pub/Sub Event Bus (`src/lib/services/firebase-accounting-service.ts` & `src/lib/context/accounting-context.tsx`)**:
   - Replace silent boolean lock early-returns with a subscription-capable background runner (`ensureProjectPipelineRunning` / `subscribeProjectPipeline`).
   - If a project pipeline is already running when the user returns to the project page, attach the subscriber to the running pipeline so every `onFileUpdated` and stage completion event updates the UI live.
   - Ensure Stage 3 KRA Excel parsing downloads workbook bytes from `file.downloadUrl || file.url` when `cachedInMemoryFiles` does not hold the `File` (e.g., after a page reload or later PDF upload).
4. **Workspace UI Re-Attachment & Auto-Continuation (`src/components/months/month-workspace.tsx`)**:
   - On mount (and whenever project files load or change), subscribe to the project's background pipeline in `AccountingProvider` and automatically trigger continuation if any stage (extraction, validation, or reconciliation) is incomplete.
   - Reflect live background activity (`extracting`, `validating`, `reconciling`) cleanly in the existing project header and `Tasks & Issues` tab without violating `specs/constitution.md`.

### Out-of-Scope
- Changing the business rules of the Sales eTIMS / Purchase validators or the 4-way KRA reconciliation classifications.
- Adding new navigation tabs, multi-card KPI dashboards, or blocking "Are you sure you want to leave?" browser prompts.
- External server-side job queues outside the Next.js / Firebase application architecture.

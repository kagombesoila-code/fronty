# Implementation Plan: Resilient Background Pipeline for Extraction, Validation & Reconciliation (Phase 12)

This plan breaks Phase 12 into numbered task groups fulfilling `requirements.md` and guided by `specs/roadmap.md`, `specs/mission.md`, `specs/tech-stack.md`, and `specs/constitution.md`.

---

## Task Group 1: Remove Mock Data & Consolidate on Firebase Service
- [x] **1.1 Remove Mock Seed Data & Mock Service Files**
  - Delete `src/lib/mock-data/seed.ts`, `src/lib/services/seed-data.ts`, and `src/lib/services/mock-accounting-service.ts`.
  - Update any imports in `src/lib/services/accounting-service.ts`, `src/lib/context/accounting-context.tsx`, and `src/lib/reconciliation/kra-excel-parser.ts` that referenced mock seed records.
- [x] **1.2 Strip `fallbackService` Indirection from `FirebaseAccountingService` & `AccountingProvider`**
  - Remove `this.fallbackService` from `src/lib/services/firebase-accounting-service.ts` so Firestore and Firebase Storage are the sole source of truth.
  - Simplify `src/lib/context/accounting-context.tsx` to use `firebaseAccountingService` directly by default (while still allowing test-injected `IAccountingService` instances for unit/integration tests).

---

## Task Group 2: Incomplete-Step Detection & Pipeline State Model
- [x] **2.1 Extend Domain Types for Pipeline Status Tracking (`src/types/file-item.ts`, `src/types/month-project.ts`, `src/types/index.ts`)**
  - Add optional `extractionStartedAt?: string` and `validationStartedAt?: string` to `FileItem` so interrupted `"extracting"` or `"validating"` states can be reliably detected and resumed.
  - Add `ProjectPipelineStage` (`"idle" | "extracting" | "validating" | "reconciling" | "completed" | "failed"`), `ProjectPipelineState`, and optional `lastReconciledAt?: string` / `pipelineStatus?: ProjectPipelineStage` on `MonthProject`.
- [x] **2.2 Build Pure Pipeline Recovery & Continuation Detector (`src/lib/pipeline/pipeline-recovery.ts`)**
  - Implement `detectIncompletePipelineWork(files: FileItem[], project?: MonthProject | null, activeExtractingIds?: ReadonlySet<string>)`:
    1. **Needs Extraction (`filesToExtract`)**: PDFs where `extractionStatus` is `"pending"`, `"idle"`, `undefined`, or `"extracting"` when `file.id` is not in `activeExtractingIds` (recovering interrupted extractions).
    2. **Needs Validation (`filesToValidate`)**: Extracted PDFs (`extractionStatus === "completed"` and `extractionData` present) where `validationStatus` is `undefined`, `"idle"`, or `"validating"` when not actively validating, or where ` validationResult` is missing.
    3. **Needs Reconciliation (`needsReconciliation`)**: Returns `true` when there are any completed/validated PDFs or KRA Excel workbooks and:
       - Any extraction or validation work is queued, OR
       - A KRA workbook exists (`isKraWorkbookFileName`) and `project?.reconciliationSummary` is missing, OR
       - The newest document `extractedAt` / `validatedAt` / `uploadedAt` timestamp is newer than `project?.reconciliationSummary?.reconciledAt`.

---

## Task Group 3: Resilient Background Pipeline Runner & Event Bus
- [x] **3.1 Implement Project Pipeline Coordinator with Multi-Subscriber Pub/Sub (`src/lib/pipeline/project-pipeline-runner.ts` & `src/lib/services/firebase-accounting-service.ts`)**
  - Create a background pipeline coordinator keyed by `${uid}:${clientId}:${monthProjectId}` that:
    - Maintains observable `ProjectPipelineState` (`stage`, `activeFileId`, `completedCount`, `totalCount`, `updatedAt`) and a `Set` of listener callbacks per project.
    - When `processProjectDocumentExtractions` / `ensureProjectPipelineRunning` is called while a run is already active for that project:
      - Subscribes the caller's `onFileUpdated` / `onStateChanged` listener to the **existing** in-flight run so navigating back to the page immediately receives live updates.
      - Marks a `rerunRequested = true` flag so if new files were uploaded mid-run, the worker automatically loops again before releasing the project runner.
    - Executes the existing 3-stage sequence deterministically:
      1. **Stage 1 (Sequential PDF Extraction)**: Extracts each pending or interrupted PDF via Kaunty API, persists `extractionStatus: "completed"` and `extractionData`, and validates that document's schema.
      2. **Stage 2 (Project-Wide Validation Pass)**: Runs `runInvoiceValidationLoop` across all completed PDFs in the project (solving cross-invoice duplicate checks and catching any unvalidated `"completed"` PDFs), persists `validationStatus` / `validationResult` on documents, and updates `validation` issues in Firestore while preserving `resolved` / `ignored` statuses.
      3. **Stage 3 (Automatic Post-Validation KRA Reconciliation)**: Runs `syncKraAfterValidation` / `runProjectReconciliation` to normalize KRA Excel + invoice records, match Supplier PIN + Invoice Number, persist `reconciliationSummary` on the project document, and sync comparison issues.
- [x] **3.2 Support Durable KRA Workbook Loading Across Navigation & Reloads (`src/lib/services/firebase-accounting-service.ts`)**
  - Update `buildKraSources` in `FirebaseAccountingService` so if a KRA Excel/CSV file is not in `this.cachedInMemoryFiles` (because the user navigated away, refreshed, or uploaded the workbook in an earlier session), it fetches the workbook `ArrayBuffer` from `file.downloadUrl || file.url` (and caches it) so background KRA reconciliation always succeeds.

---

## Task Group 4: Root Context Background Orchestration & Workspace Re-Attachment
- [x] **4.1 Expose Background Pipeline Subscriptions & Auto-Resume in `AccountingProvider` (`src/lib/context/accounting-context.tsx`)**
  - Add `subscribeProjectPipeline(clientId, monthProjectId, listener)` and `getProjectPipelineState(clientId, monthProjectId)` to `IAccountingService` and `AccountingContextValue`.
  - When projects and clients load in `AccountingProvider`, or when `ensureProjectPipeline` is invoked for a project, allow background pipelines to run detached from route components and update `monthProjects` state when `reconciliationSummary` updates.
- [x] **4.2 Update `MonthWorkspace` to Subscribe & Resume All Incomplete Stages (`src/components/months/month-workspace.tsx`)**
  - On mount in `MonthWorkspace`:
    - Fetch project files, issues, and reconciliation summary.
    - Subscribe to `subscribeProjectPipeline(client.id, monthProject.id, ...)` so if a pipeline is already running in the background (started before navigating away), `files`, `issues`, `reconciliationSummary`, and stage indicators update in real time as each step completes.
    - Use `detectIncompletePipelineWork(fetchedFiles, monthProject)` so if **any** step is incomplete (pending/interrupted extraction, unvalidated completed PDFs, or stale/missing KRA reconciliation), the background pipeline is automatically triggered to continue to completion.
  - Display a subtle, non-intrusive status indicator in the header/sub-tab when background validation or reconciliation is actively running, adhering strictly to `specs/constitution.md`.

---

## Task Group 5: Automated Pipeline Resilience Tests & Quality Gates
- [x] **5.1 Write Automated Unit & Integration Tests (`src/lib/pipeline/__tests__/pipeline-resilience.test.ts`)**
  - Test `detectIncompletePipelineWork` across:
    - Pending PDFs (`extractionStatus: "pending"`) and interrupted PDFs (`extractionStatus: "extracting"` with no active worker).
    - Extracted PDFs (`extractionStatus: "completed"`) that stopped before validation (`validationStatus: undefined | "idle" | "validating"`).
    - Validated projects with a KRA Excel workbook that stopped before reconciliation (`reconciliationSummary` missing or stale).
  - Test the `ProjectPipelineRunner` across simulated route navigation:
    - Start pipeline on Project A → unmount listener (navigate to `/clients`) → verify extraction, validation, and reconciliation continue in background to 100% completion.
    - Navigate back (re-subscribe listener mid-flight) → verify the new listener receives live file and stage updates without spawning duplicate extraction calls.
    - Upload additional files while pipeline is already in flight → verify `rerunRequested` picks up the newly added files automatically in the same continuous run.
- [x] **5.2 Run Full Verification Suite (`npm test`, `tsc`, `lint`, `build`)**
  - Verify all unit and resilience tests pass (`npm test`).
  - Verify zero TypeScript errors (`npx tsc --noEmit`).
  - Verify zero ESLint errors (`npm run lint`).
  - Verify clean production build (`npm run build`).
  - Update `specs/roadmap.md`, `specs/mission.md`, and `specs/tech-stack.md` to reflect Phase 12 completion and mock removal.

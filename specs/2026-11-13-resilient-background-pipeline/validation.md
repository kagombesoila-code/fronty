# Validation & Acceptance Criteria: Resilient Background Pipeline for Extraction, Validation & Reconciliation (Phase 12)

## 1. Verification Strategy & Objectives

This document defines how we verify that **Phase 12: Resilient Background Pipeline for Extraction, Validation & Reconciliation** has succeeded and can be merged into `main`, governed by `requirements.md`, `specs/roadmap.md`, `specs/mission.md`, `specs/tech-stack.md`, and `specs/constitution.md`.

Verification spans five core pillars:
1. **Uninterrupted Background Execution Across Route Changes**: Proving that starting document upload/extraction, validation, or KRA reconciliation and navigating away to another route (`/`, `/clients`, or another project) does not abort or stall the pipeline.
2. **Incomplete-Status Detection & Automatic Continuation**: Proving that if any stage is incomplete—whether a PDF is stuck in `"pending"` or interrupted `"extracting"`, extracted (`"completed"`) but not yet validated (`!validationStatus` or `"validating"`), or validated with a KRA workbook but not yet reconciled—the pipeline automatically triggers and finishes the remaining steps.
3. **Live Listener Re-Attachment on Navigation Return**: Proving that navigating back to a project while its background pipeline is mid-flight re-attaches the UI to live progress events (`1/10 extracted`, validation summary updates, and KRA reconciliation completion) without duplicating API calls.
4. **Mock Data Removal & Clean Firebase Architecture**: Confirming that mock seed files (`seed.ts`, `seed-data.ts`, `mock-accounting-service.ts`) and `fallbackService` branches are completely removed and the codebase compiles and passes all tests cleanly.
5. **Automated Test, Type, Lint & Build Quality Gates**: Zero errors across `npm test`, `npx tsc --noEmit`, `npm run lint`, and `npm run build`.

---

## 2. Acceptance Criteria Matrix

| ID | Criterion | Validation Method | Expected Result | Pass/Fail |
|:---|:---|:---|:---|:---|
| **AC-1** | Mock Data & Mock Service Removal | Check repository files & imports + `npx tsc --noEmit` | `mock-accounting-service.ts`, `seed-data.ts`, and `src/lib/mock-data/seed.ts` are removed; `FirebaseAccountingService` has zero `fallbackService` references. | [x] |
| **AC-2** | Background Continuation Across Route Navigation | Start extraction/validation/reconciliation, unmount/navigate to `/clients`, wait, and return | Pipeline continues running in the background across route changes until extraction, validation, and KRA reconciliation are all completed. | [x] |
| **AC-3** | Live Re-Attachment When Returning to Project Page | Navigate away while extraction is at `1/N` and return before completion | Returning to `/clients/[clientId]/months/[monthId]` re-attaches to the active background runner and streams live updates (`2/N`, `3/N`, validation, reconciliation) without duplicate runs. | [x] |
| **AC-4** | Interrupted Extraction Recovery (`"extracting"` / `"pending"`) | Load project with a PDF in `"pending"` or stale `"extracting"` state (no active worker) | `detectIncompletePipelineWork` flags the PDF and automatically resumes extraction → validation → reconciliation. | [x] |
| **AC-5** | Interrupted Validation Recovery (`"completed"` PDF without validation) | Load project where PDFs have `extractionStatus === "completed"` but `validationStatus` is missing/`"idle"`/`"validating"` | Automatically triggers the validation stage and subsequent KRA reconciliation without re-calling the Kaunty extraction API. | [x] |
| **AC-6** | Interrupted / Stale Reconciliation Recovery | Load project with validated PDFs and a KRA workbook where `reconciliationSummary` is missing or older than the latest validation/upload | Automatically triggers KRA normalization, bidirectional matching, and summary persistence. | [x] |
| **AC-7** | Durable KRA Workbook Parsing After Navigation/Reload | Run KRA reconciliation when the KRA `.xlsx`/`.csv` is no longer in `cachedInMemoryFiles` | Downloads workbook bytes from `downloadUrl`/`url` and parses all KRA rows accurately. | [x] |
| **AC-8** | Mid-Run Upload Queueing (`rerunRequested`) | Upload additional PDFs or a KRA workbook while the project pipeline is already running | Active runner queues a follow-up pass automatically so newly landed files are extracted, validated, and reconciled without being dropped. | [x] |
| **AC-9** | Automated Resilience Test Suite | Run `npm test` | All unit tests in `validation.test.ts`, `kra-reconciliation.test.ts`, and `pipeline-resilience.test.ts` pass 100%. | [x] |
| **AC-10** | Design Constitution & Build Gates | Run `npx tsc --noEmit`, `npm run lint`, and `npm run build` | Zero TypeScript, ESLint, or Next.js 16 production build errors; UI adheres strictly to `specs/constitution.md`. | [x] |

---

## 3. Automated Tests & Static Quality Gates

All four automated gates must succeed with zero errors before merging:

### 3.1 Unit & Pipeline Resilience Test Suites
```bash
npm test
```
- **Expected Result**: `src/lib/validation/__tests__/validation.test.ts`, `src/lib/reconciliation/__tests__/kra-reconciliation.test.ts`, and `src/lib/pipeline/__tests__/pipeline-resilience.test.ts` pass 100% with 0 failures.

### 3.2 TypeScript Strict Check
```bash
npx tsc --noEmit
```
- **Expected Result**: Zero TypeScript errors across the entire project.

### 3.3 ESLint Verification
```bash
npm run lint
```
- **Expected Result**: Zero ESLint errors.

### 3.4 Next.js 16 Production Build
```bash
npm run build
```
- **Expected Result**: Clean Next.js 16 production build across all routes.

---

## 4. Merge Readiness Checklist

- [x] Branch `feat/resilient-background-pipeline` created and active.
- [x] Specification authored in `specs/2026-11-13-resilient-background-pipeline/` (`requirements.md`, `plan.md`, `validation.md`).
- [x] Mock data and mock service removed (`mock-accounting-service.ts`, `seed-data.ts`, `seed.ts`).
- [x] All numbered task groups (1–5) in `plan.md` implemented and checked off.
- [x] Automated unit and pipeline resilience tests pass (`npm test`).
- [x] Static & production build gates pass (`npx tsc --noEmit`, `npm run lint`, `npm run build`).
- [x] All Acceptance Criteria (`AC-1` through `AC-10`) verified and checked off.
- [x] Phase 12 added and marked complete in `specs/roadmap.md`.

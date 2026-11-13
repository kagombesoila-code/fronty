import { test } from "node:test";
import assert from "node:assert/strict";
import { detectIncompletePipelineWork } from "../pipeline-recovery";
import { ProjectPipelineRunner } from "../project-pipeline-runner";
import {
  ETIMSInvoiceCanonical,
  FileItem,
  KraReconciliationSummary,
  MonthProject,
  ProjectPipelineStage,
  ProjectValidationSummary,
  ReconciliationIssue,
} from "@/types";
import { validateSingleInvoice } from "@/lib/validation";

const SAMPLE_CANONICAL: ETIMSInvoiceCanonical = {
  seller_name: "Acme Industrial Supplies Ltd",
  seller_pin: "P051234567Z",
  buyer_name: "Acme Logistics LLC",
  buyer_pin: "P059998881A",
  trader_invoice_number: "INV-001049",
  cu_serial_number: "KRAMW01202688412",
  cu_invoice_number: "0110498821",
  invoice_date: "2026-10-14",
  total_gross: 116000,
  total_taxable: 100000,
  total_tax: 16000,
  currency: "KES",
  items: [
    {
      description: "Industrial Supplies",
      quantity: 1,
      unit_price: 100000,
      total_amount: 116000,
      tax_rate: "16%",
    },
  ],
  tax_breakdown: [
    {
      tax_rate_label: "16%",
      taxable_amount: 100000,
      tax_amount: 16000,
    },
  ],
  matching_key: "P051234567Z:0110498821:2026-10-14",
};

function makePdf(overrides: Partial<FileItem> & { id: string }): FileItem {
  return {
    clientId: "client-acme",
    monthProjectId: "mp-acme-oct-2026",
    name: `${overrides.id}.pdf`,
    url: "https://example.com/invoice.pdf",
    downloadUrl: "https://example.com/invoice.pdf",
    category: "invoices",
    sizeBytes: 50000,
    mimeType: "application/pdf",
    storagePath: `users/u1/projects/mp-acme-oct-2026/docs/${overrides.id}.pdf`,
    uploadedBy: "tester",
    uploadedAt: "2026-10-15T08:00:00.000Z",
    extractionStatus: "pending",
    ...overrides,
  };
}

function makeKraWorkbook(overrides?: Partial<FileItem>): FileItem {
  return {
    id: overrides?.id ?? "kra-xlsx-1",
    clientId: "client-acme",
    monthProjectId: "mp-acme-oct-2026",
    name: "KRA_Schedule_Oct2026.xlsx",
    url: "https://example.com/kra.xlsx",
    downloadUrl: "https://example.com/kra.xlsx",
    category: "general",
    sizeBytes: 25000,
    mimeType:
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    storagePath: "users/u1/projects/mp-acme-oct-2026/docs/kra.xlsx",
    uploadedBy: "tester",
    uploadedAt: "2026-10-15T08:00:00.000Z",
    extractionStatus: "skipped",
    ...overrides,
  };
}

function makeProject(overrides?: Partial<MonthProject>): MonthProject {
  return {
    id: "mp-acme-oct-2026",
    clientId: "client-acme",
    clientName: "Acme Logistics LLC",
    projectTime: "October 2026",
    projectType: "Tax Filing",
    year: 2026,
    month: 10,
    periodLabel: "October 2026",
    periodKey: "2026-10",
    status: "open",
    targetCloseDate: "2026-11-15",
    fileCounts: {
      bank_statements: 0,
      invoices: 0,
      receipts: 0,
      payroll: 0,
      tax: 0,
      general: 0,
      total: 0,
    },
    pipelineStatus: "idle",
    createdAt: "2026-10-01T00:00:00.000Z",
    updatedAt: "2026-10-01T00:00:00.000Z",
    ...overrides,
  };
}

function makeSummary(
  reconciledAt = "2026-10-15T09:00:00.000Z",
  hasKraWorkbook = true
): KraReconciliationSummary {
  const report = {
    direction: "purchases" as const,
    totalInvoices: 1,
    totalKraRecords: 1,
    matchedCount: 1,
    missingInKraCount: 0,
    amountMismatchCount: 0,
    missingInvoicesInKraCount: 0,
    summaryText:
      "Matched 1 invoice · 0 missing in KRA · 0 amount mismatches · 0 missing invoices but in KRA.",
  };
  return {
    hasKraWorkbook,
    overall: report,
    sales: { ...report, direction: "sales", totalInvoices: 0, totalKraRecords: 0, matchedCount: 0 },
    purchases: report,
    reconciledAt,
  };
}

// --- 1. Incomplete Pipeline Work Detection Tests ---

test("detectIncompletePipelineWork detects pending, interrupted 'extracting', and failed PDFs (14/15 stuck recovery)", () => {
  const pendingPdf = makePdf({ id: "pdf-pending", extractionStatus: "pending" });
  const stuckExtractingPdf = makePdf({
    id: "pdf-stuck-extracting",
    extractionStatus: "extracting",
  });
  const activeExtractingPdf = makePdf({
    id: "pdf-active-extracting",
    extractionStatus: "extracting",
  });
  const failedPdf = makePdf({
    id: "pdf-failed-retry",
    extractionStatus: "failed",
    extractionError: "Extraction timed out after 60s",
  });
  const validCompletedPdf = makePdf({
    id: "pdf-done",
    extractionStatus: "completed",
    extractionData: SAMPLE_CANONICAL,
    validatedAt: "2026-10-15T08:06:00.000Z",
    validationStatus: "passed",
    validationResult: validateSingleInvoice(
      makePdf({
        id: "tmp",
        extractionStatus: "completed",
        extractionData: SAMPLE_CANONICAL,
      }),
      { clientName: "Acme Logistics LLC" }
    ),
  });

  const result = detectIncompletePipelineWork(
    [pendingPdf, stuckExtractingPdf, activeExtractingPdf, failedPdf, validCompletedPdf],
    makeProject(),
    { activeExtractingFileIds: new Set(["pdf-active-extracting"]) }
  );

  assert.equal(result.hasIncompleteWork, true);
  assert.deepEqual(
    result.filesToExtract.map((f) => f.id).sort(),
    ["pdf-failed-retry", "pdf-pending", "pdf-stuck-extracting"].sort()
  );
  // Active extracting must NOT be retried (avoid duplicate)
  assert.ok(!result.filesToExtract.some((f) => f.id === "pdf-active-extracting"));
  assert.equal(result.needsReconciliation, true);
});

test("detectIncompletePipelineWork detects extracted PDFs that stopped before validation", () => {
  const unvalidatedPdf = makePdf({
    id: "pdf-unvalidated",
    extractionStatus: "completed",
    extractionData: SAMPLE_CANONICAL,
    extractedAt: "2026-10-15T08:05:00.000Z",
    validationStatus: undefined,
  });
  const interruptedValidatingPdf = makePdf({
    id: "pdf-interrupted-val",
    extractionStatus: "completed",
    extractionData: SAMPLE_CANONICAL,
    extractedAt: "2026-10-15T08:05:00.000Z",
    validationStatus: "validating",
  });

  const validatedFile = makePdf({
    id: "pdf-done",
    extractionStatus: "completed",
    extractionData: SAMPLE_CANONICAL,
    extractedAt: "2026-10-15T08:05:00.000Z",
  });
  const valRes = validateSingleInvoice(validatedFile, {
    clientName: "Acme Logistics LLC",
  });
  validatedFile.validationStatus = valRes.status;
  validatedFile.validationResult = valRes;
  validatedFile.validatedAt = "2026-10-15T08:06:00.000Z";

  const result = detectIncompletePipelineWork(
    [unvalidatedPdf, interruptedValidatingPdf, validatedFile],
    makeProject({
      pipelineStatus: "completed",
      reconciliationSummary: makeSummary("2026-10-15T09:00:00.000Z", false),
    })
  );

  assert.equal(result.filesToExtract.length, 0);
  assert.deepEqual(
    result.filesToValidate.map((f) => f.id),
    ["pdf-unvalidated", "pdf-interrupted-val"]
  );
  assert.equal(result.needsReconciliation, true);
  assert.equal(result.hasIncompleteWork, true);
});

test("detectIncompletePipelineWork detects incomplete or stale KRA reconciliation", () => {
  const validatedPdf = makePdf({
    id: "pdf-1",
    extractionStatus: "completed",
    extractionData: SAMPLE_CANONICAL,
    extractedAt: "2026-10-15T08:05:00.000Z",
  });
  const valRes = validateSingleInvoice(validatedPdf, {
    clientName: "Acme Logistics LLC",
  });
  validatedPdf.validationStatus = valRes.status;
  validatedPdf.validationResult = valRes;
  validatedPdf.validatedAt = "2026-10-15T08:06:00.000Z";

  // Case A: KRA workbook uploaded after reconciliationSummary.reconciledAt
  const kraLate = makeKraWorkbook({
    uploadedAt: "2026-10-15T10:00:00.000Z",
  });
  const staleCheck = detectIncompletePipelineWork(
    [validatedPdf, kraLate],
    makeProject({
      pipelineStatus: "completed",
      reconciliationSummary: makeSummary("2026-10-15T09:00:00.000Z", true),
    })
  );
  assert.equal(staleCheck.filesToExtract.length, 0);
  assert.equal(staleCheck.filesToValidate.length, 0);
  assert.equal(staleCheck.needsReconciliation, true);
  assert.equal(staleCheck.hasIncompleteWork, true);

  // Case B: Reconciliation summary is fresher than all files and pipelineStatus is completed
  const freshCheck = detectIncompletePipelineWork(
    [validatedPdf, kraLate],
    makeProject({
      pipelineStatus: "completed",
      reconciliationSummary: makeSummary("2026-10-15T11:00:00.000Z", true),
    })
  );
  assert.equal(freshCheck.hasIncompleteWork, false);
});

// --- 2. Background Execution & Navigation Resilience Tests ---

test("ProjectPipelineRunner continues extraction, validation & reconciliation when page unmounts and re-attaches on remount", async () => {
  const runner = new ProjectPipelineRunner();
  const userId = "user-1";
  const clientId = "client-acme";
  const monthProjectId = "mp-acme-oct-2026";

  const storeFiles = new Map<string, FileItem>();
  const f1 = makePdf({ id: "inv-1", extractionStatus: "pending" });
  const f2 = makePdf({ id: "inv-2", extractionStatus: "pending" });
  const kra = makeKraWorkbook();
  storeFiles.set(f1.id, f1);
  storeFiles.set(f2.id, f2);
  storeFiles.set(kra.id, kra);

  let projectState = makeProject();
  const extractedCallOrder: string[] = [];
  let validateCalls = 0;
  let reconcileCalls = 0;

  // Simulate mount on Project page -> subscribe listener 1
  const page1Events: ProjectPipelineStage[] = [];
  const unsubscribePage1 = runner.subscribe(
    userId,
    clientId,
    monthProjectId,
    (evt) => {
      page1Events.push(evt.state.stage);
    }
  );

  // Start background pipeline, then immediately unmount Page 1 after inv-1 extracts
  const remountedEvents: Array<{ stage: ProjectPipelineStage; completed: number }> = [];
  const cleanupFns: Array<() => void> = [];

  const hooks = {
    clientId,
    monthProjectId,
    userId,
    fetchFiles: async () => Array.from(storeFiles.values()),
    fetchProject: async () => projectState,
    extractSingleFile: async (file: FileItem) => {
      extractedCallOrder.push(file.id);
      await new Promise((r) => setTimeout(r, 15));
      const updated: FileItem = {
        ...file,
        extractionStatus: "completed",
        extractionData: SAMPLE_CANONICAL,
        extractedAt: "2026-10-15T08:10:00.000Z",
      };
      storeFiles.set(file.id, updated);

      // Simulate user navigating away right after first PDF finishes!
      if (file.id === "inv-1") {
        unsubscribePage1();
        // And navigating back to the project page while inv-2 is still extracting
        const unsub2 = runner.subscribe(
          userId,
          clientId,
          monthProjectId,
          (evt) => {
            remountedEvents.push({
              stage: evt.state.stage,
              completed: evt.state.completedExtractions,
            });
          }
        );
        cleanupFns.push(unsub2);
      }
      return updated;
    },
    validateProjectFiles: async (onFileUpdated?: (file: FileItem) => void) => {
      validateCalls += 1;
      const updatedFiles: FileItem[] = [];
      for (const f of storeFiles.values()) {
        if (f.extractionStatus === "completed" && f.extractionData) {
          const vRes = validateSingleInvoice(f, {
            clientName: "Acme Logistics LLC",
          });
          const next: FileItem = {
            ...f,
            validationStatus: vRes.status,
            validationResult: vRes,
            validatedAt: "2026-10-15T08:11:00.000Z",
          };
          storeFiles.set(f.id, next);
          updatedFiles.push(next);
          onFileUpdated?.(next);
        }
      }
      const summary: ProjectValidationSummary = {
        totalEvaluated: updatedFiles.length,
        sales: { total: 0, passed: 0, failed: 0, summaryText: "No sales" },
        purchases: {
          total: updatedFiles.length,
          passed: updatedFiles.length,
          failed: 0,
          summaryText: `Validated ${updatedFiles.length} purchase invoices · All passed`,
        },
        passedInvoices: [],
        failedInvoices: [],
      };
      return { summary, updatedFiles, issues: [] as ReconciliationIssue[] };
    },
    reconcileProject: async () => {
      reconcileCalls += 1;
      const summary = makeSummary("2026-10-15T08:12:00.000Z", true);
      projectState = {
        ...projectState,
        reconciliationSummary: summary,
      };
      return {
        issues: [],
        reconciliationSummary: summary,
      };
    },
    persistProjectStage: async (stage: ProjectPipelineStage) => {
      projectState = { ...projectState, pipelineStatus: stage };
    },
  };

  // Also simulate remounted page calling ensureRunning while run is already active:
  // it must attach to the existing run without duplicating extraction calls.
  const runPromise1 = runner.ensureRunning(hooks);
  const runPromise2 = runner.ensureRunning(hooks);
  await Promise.all([runPromise1, runPromise2]);

  for (const fn of cleanupFns) {
    fn();
  }

  // Verify each PDF was extracted exactly once despite navigation & concurrent ensureRunning
  assert.deepEqual(extractedCallOrder, ["inv-1", "inv-2"]);
  assert.equal(validateCalls, 1);
  assert.equal(reconcileCalls, 1);
  assert.equal(projectState.pipelineStatus, "completed");
  assert.ok(projectState.reconciliationSummary);

  // Verify the remounted page received live updates for inv-2, validating, reconciling, and completed
  assert.ok(remountedEvents.some((e) => e.stage === "extracting"));
  assert.ok(remountedEvents.some((e) => e.stage === "validating"));
  assert.ok(remountedEvents.some((e) => e.stage === "reconciling"));
  assert.ok(
    remountedEvents.some((e) => e.stage === "completed" && e.completed === 2)
  );
});

test("ProjectPipelineRunner resumes from validation step when extraction already completed before navigation", async () => {
  const runner = new ProjectPipelineRunner();
  const userId = "user-1";
  const clientId = "client-acme";
  const monthProjectId = "mp-resume-val";

  // PDF already has extractionStatus === "completed", but validationStatus is missing
  const extractedOnlyPdf = makePdf({
    id: "inv-extracted-only",
    monthProjectId,
    extractionStatus: "completed",
    extractionData: SAMPLE_CANONICAL,
    extractedAt: "2026-10-15T08:05:00.000Z",
    validationStatus: undefined,
  });

  const storeFiles = new Map<string, FileItem>([
    [extractedOnlyPdf.id, extractedOnlyPdf],
  ]);
  let projectState = makeProject({ id: monthProjectId, pipelineStatus: "validating" });

  let extractCalls = 0;
  let validateCalls = 0;
  let reconcileCalls = 0;

  await runner.ensureRunning({
    clientId,
    monthProjectId,
    userId,
    fetchFiles: async () => Array.from(storeFiles.values()),
    fetchProject: async () => projectState,
    extractSingleFile: async (f) => {
      extractCalls += 1;
      return f;
    },
    validateProjectFiles: async () => {
      validateCalls += 1;
      const vRes = validateSingleInvoice(extractedOnlyPdf, {
        clientName: "Acme Logistics LLC",
      });
      const updated: FileItem = {
        ...extractedOnlyPdf,
        validationStatus: vRes.status,
        validationResult: vRes,
        validatedAt: "2026-10-15T08:06:00.000Z",
      };
      storeFiles.set(updated.id, updated);
      return {
        summary: {
          totalEvaluated: 1,
          sales: { total: 0, passed: 0, failed: 0, summaryText: "" },
          purchases: { total: 1, passed: 1, failed: 0, summaryText: "" },
          passedInvoices: [vRes],
          failedInvoices: [],
        },
        updatedFiles: [updated],
        issues: [],
      };
    },
    reconcileProject: async () => {
      reconcileCalls += 1;
      const summary = makeSummary("2026-10-15T08:07:00.000Z", false);
      projectState = { ...projectState, reconciliationSummary: summary };
      return { issues: [], reconciliationSummary: summary };
    },
    persistProjectStage: async (stage) => {
      projectState = { ...projectState, pipelineStatus: stage };
    },
  });

  // Extraction must NOT be re-called; validation and reconciliation must run to completion
  assert.equal(extractCalls, 0);
  assert.equal(validateCalls, 1);
  assert.equal(reconcileCalls, 1);
  assert.equal(storeFiles.get("inv-extracted-only")?.validationStatus, "passed");
  assert.equal(projectState.pipelineStatus, "completed");
});

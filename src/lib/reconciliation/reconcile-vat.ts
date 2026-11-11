import {
  ClassifiedVatTransaction,
  DirectionReconciliationReport,
  KraReconciliationSummary,
  NormalizedVatRecord,
  PartitionedNormalizedData,
  ProjectReconciliationRunResult,
  ReconciliationComparisonDetail,
  ReconciliationIssue,
  VatDirection,
} from "@/types/reconciliation";
import { FileItem } from "@/types/file-item";
import { MonthProject } from "@/types/month-project";
import { normalizeInvoiceNumber, normalizeExtractedInvoices, partitionNormalizedData } from "./vat-normalizer";
import { runInvoiceValidationLoop, mapFailedValidationsToIssues } from "@/lib/validation/validator";

function formatKes(amount: number): string {
  return `KES ${Math.abs(amount).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

/**
 * Task 1: Per-Invoice Schema & Rule Validation
 * Validates every NormalizedVatRecord originating from source === "invoice_pdf".
 */
export function validateInvoiceRecords(
  records: NormalizedVatRecord[],
  clientId: string,
  monthProjectId: string,
  userId?: string
): ReconciliationIssue[] {
  const issues: ReconciliationIssue[] = [];
  const pdfRecords = records.filter((r) => r.source === "invoice_pdf");

  // Track duplicates: direction + counterpartyPin + invoiceNo
  const duplicateMap = new Map<string, NormalizedVatRecord[]>();

  for (const rec of pdfRecords) {
    const key = `${rec.direction}:${rec.counterpartyPin}:${rec.invoiceNo}`;
    if (!duplicateMap.has(key)) {
      duplicateMap.set(key, []);
    }
    duplicateMap.get(key)!.push(rec);

    const now = new Date();
    const todayStr = now.toISOString().split("T")[0];

    // 1. PIN Format: standard Kenyan KRA PIN format ^[A-Z]\d{9}[A-Z]$
    const pinRegex = /^[A-Z]\d{9}[A-Z]$/;
    if (!rec.counterpartyPin || !pinRegex.test(rec.counterpartyPin)) {
      issues.push({
        id: `issue-val-pin-${rec.id}`,
        userId,
        clientId,
        monthProjectId,
        taskType: "validation",
        direction: rec.direction,
        status: "open",
        badge: "INVALID",
        title: `${rec.rawInvoiceNo} · ${rec.counterpartyName} (${rec.counterpartyPin || "NO PIN"})`,
        description: `Counterparty KRA PIN '${rec.counterpartyPin || "blank"}' on ${rec.sourceFileName} is invalid. Expected 11-character format (e.g., P051234567A).`,
        ruleCode: "PIN_FORMAT",
        invoiceFileId: rec.sourceFileId,
        invoiceFileName: rec.sourceFileName,
        createdAt: new Date().toISOString(),
      });
    }

    // 2. Date Validity & Future Date
    if (!rec.invoiceDate) {
      issues.push({
        id: `issue-val-date-missing-${rec.id}`,
        userId,
        clientId,
        monthProjectId,
        taskType: "validation",
        direction: rec.direction,
        status: "open",
        badge: "INVALID",
        title: `${rec.rawInvoiceNo} · ${rec.counterpartyName} (${rec.counterpartyPin})`,
        description: `Invoice date on ${rec.sourceFileName} is missing or could not be recognized.`,
        ruleCode: "INVALID_DATE",
        invoiceFileId: rec.sourceFileId,
        invoiceFileName: rec.sourceFileName,
        createdAt: new Date().toISOString(),
      });
    } else if (rec.invoiceDate > todayStr) {
      issues.push({
        id: `issue-val-date-future-${rec.id}`,
        userId,
        clientId,
        monthProjectId,
        taskType: "validation",
        direction: rec.direction,
        status: "open",
        badge: "INVALID",
        title: `${rec.rawInvoiceNo} · ${rec.counterpartyName} (${rec.counterpartyPin})`,
        description: `Invoice date '${rec.invoiceDate}' on ${rec.sourceFileName} is in the future.`,
        ruleCode: "FUTURE_DATE",
        invoiceFileId: rec.sourceFileId,
        invoiceFileName: rec.sourceFileName,
        createdAt: new Date().toISOString(),
      });
    }

    // 3. Amount & Credit Note Sign Rules
    if (rec.docType !== "credit_note" && (rec.taxableValue < 0 || rec.vatAmount < 0 || rec.totalAmount < 0)) {
      issues.push({
        id: `issue-val-sign-std-${rec.id}`,
        userId,
        clientId,
        monthProjectId,
        taskType: "validation",
        direction: rec.direction,
        status: "open",
        badge: "INVALID",
        title: `${rec.rawInvoiceNo} · ${rec.counterpartyName} (${rec.counterpartyPin})`,
        description: `Negative amounts detected on standard invoice ${rec.sourceFileName}. Negative amounts are strictly permitted only for credit notes.`,
        ruleCode: "INVALID_AMOUNT_SIGN",
        invoiceFileId: rec.sourceFileId,
        invoiceFileName: rec.sourceFileName,
        createdAt: new Date().toISOString(),
      });
    }

    // 4. VAT Rate Category
    if (rec.vatRate === "unknown") {
      issues.push({
        id: `issue-val-rate-${rec.id}`,
        userId,
        clientId,
        monthProjectId,
        taskType: "validation",
        direction: rec.direction,
        status: "open",
        badge: "INVALID",
        title: `${rec.rawInvoiceNo} · ${rec.counterpartyName} (${rec.counterpartyPin})`,
        description: `Unrecognized VAT tax rate on ${rec.sourceFileName}. Expected 16%, 8%, 0%, or exempt.`,
        ruleCode: "INVALID_VAT_RATE",
        invoiceFileId: rec.sourceFileId,
        invoiceFileName: rec.sourceFileName,
        createdAt: new Date().toISOString(),
      });
    }

    // 5. Arithmetic Check (tolerance ±1.00 KES)
    let expectedVat = 0;
    if (rec.vatRate === "16%") expectedVat = rec.taxableValue * 0.16;
    else if (rec.vatRate === "8%") expectedVat = rec.taxableValue * 0.08;
    else if (rec.vatRate === "0%" || rec.vatRate === "exempt") expectedVat = 0;

    if (rec.vatRate !== "unknown") {
      const vatDiff = Math.abs(rec.vatAmount - expectedVat);
      if (vatDiff > 1.0) {
        issues.push({
          id: `issue-val-arith-vat-${rec.id}`,
          userId,
          clientId,
          monthProjectId,
          taskType: "validation",
          direction: rec.direction,
          status: "open",
          badge: "INVALID",
          title: `${rec.rawInvoiceNo} · ${rec.counterpartyName} (${rec.counterpartyPin})`,
          description: `Invoice arithmetic error on ${rec.rawInvoiceNo}: Taxable (${formatKes(rec.taxableValue)}) × ${rec.vatRate} = ${formatKes(expectedVat)}, but extracted VAT is ${formatKes(rec.vatAmount)} (differs by ${formatKes(vatDiff)}).`,
          ruleCode: "ARITHMETIC_MISMATCH",
          varianceAmount: vatDiff,
          invoiceFileId: rec.sourceFileId,
          invoiceFileName: rec.sourceFileName,
          createdAt: new Date().toISOString(),
        });
      }

      const expectedTotal = rec.taxableValue + rec.vatAmount;
      const totalDiff = Math.abs(rec.totalAmount - expectedTotal);
      if (totalDiff > 1.0) {
        issues.push({
          id: `issue-val-arith-total-${rec.id}`,
          userId,
          clientId,
          monthProjectId,
          taskType: "validation",
          direction: rec.direction,
          status: "open",
          badge: "INVALID",
          title: `${rec.rawInvoiceNo} · ${rec.counterpartyName} (${rec.counterpartyPin})`,
          description: `Total amount discrepancy on ${rec.rawInvoiceNo}: Taxable (${formatKes(rec.taxableValue)}) + VAT (${formatKes(rec.vatAmount)}) = ${formatKes(expectedTotal)}, but extracted total is ${formatKes(rec.totalAmount)} (differs by ${formatKes(totalDiff)}).`,
          ruleCode: "ARITHMETIC_MISMATCH",
          varianceAmount: totalDiff,
          invoiceFileId: rec.sourceFileId,
          invoiceFileName: rec.sourceFileName,
          createdAt: new Date().toISOString(),
        });
      }
    }

    // 6. Required eTIMS Fields
    const missingFields: string[] = [];
    if (!rec.invoiceNo) missingFields.push("Invoice Number");
    if (!rec.counterpartyPin) missingFields.push("Counterparty PIN");
    if (!rec.cuInvoiceNo && !rec.traderInvoiceNo) missingFields.push("CU / Trader Invoice Number");

    if (missingFields.length > 0) {
      issues.push({
        id: `issue-val-req-${rec.id}`,
        userId,
        clientId,
        monthProjectId,
        taskType: "validation",
        direction: rec.direction,
        status: "open",
        badge: "INVALID",
        title: `${rec.rawInvoiceNo || "Document"} · ${rec.counterpartyName}`,
        description: `Missing required eTIMS field(s) on ${rec.sourceFileName}: ${missingFields.join(", ")}.`,
        ruleCode: "MISSING_REQUIRED_FIELD",
        invoiceFileId: rec.sourceFileId,
        invoiceFileName: rec.sourceFileName,
        createdAt: new Date().toISOString(),
      });
    }
  }

  // 7. Duplicate Invoices check across uploaded PDFs
  for (const [, group] of duplicateMap) {
    if (group.length > 1) {
      const first = group[0];
      const fileNames = group.map((r) => r.sourceFileName).join(", ");
      for (const item of group) {
        issues.push({
          id: `issue-val-dup-${item.id}`,
          userId,
          clientId,
          monthProjectId,
          taskType: "validation",
          direction: item.direction,
          status: "open",
          badge: "INVALID",
          title: `${first.rawInvoiceNo} · ${first.counterpartyName} (${first.counterpartyPin})`,
          description: `Duplicate ${first.direction} invoice detected: PIN ${first.counterpartyPin} with Invoice No. ${first.rawInvoiceNo} appears across multiple uploaded files: ${fileNames}.`,
          ruleCode: "DUPLICATE_INVOICE",
          invoiceFileId: item.sourceFileId,
          invoiceFileName: item.sourceFileName,
          createdAt: new Date().toISOString(),
        });
      }
    }
  }

  return issues;
}

/**
 * Task 2, Fallback Probable-Match, Task 3 & Task 4 Reconciliation Passes
 * Strictly partitions by direction ("sales" and "purchases" processed separately).
 */
export function reconcileVatRecords(
  allRecords: NormalizedVatRecord[],
  clientId: string,
  monthProjectId: string,
  userId?: string
): ReconciliationIssue[] {
  const issues: ReconciliationIssue[] = [];

  // Partition strictly by direction: "sales" vs. "purchases"
  const directions: VatDirection[] = ["purchases", "sales"];

  for (const dir of directions) {
    const dirRecords = allRecords.filter((r) => r.direction === dir);
    const leftRecords = dirRecords.filter((r) => r.source === "invoice_pdf");
    const rightRecords = dirRecords.filter((r) => r.source === "kra_excel");

    const matchedLeftIds = new Set<string>();
    const matchedRightIds = new Set<string>();

    // -------------------------------------------------------------------------
    // Task 2: Primary Key Join & Field-by-Field Discrepancy Matching
    // -------------------------------------------------------------------------
    for (const left of leftRecords) {
      // Find candidate in rightRecords
      const right = rightRecords.find((r) => {
        if (matchedRightIds.has(r.id)) return false;
        if (left.counterpartyPin !== r.counterpartyPin) return false;

        // Check invoice number matches
        const leftInv = left.invoiceNo;
        const rightInv = r.invoiceNo;
        if (leftInv && rightInv && leftInv === rightInv) return true;

        if (left.cuInvoiceNo && r.cuInvoiceNo) {
          if (normalizeInvoiceNumber(left.cuInvoiceNo) === normalizeInvoiceNumber(r.cuInvoiceNo)) {
            return true;
          }
        }
        if (left.traderInvoiceNo && r.traderInvoiceNo) {
          if (normalizeInvoiceNumber(left.traderInvoiceNo) === normalizeInvoiceNumber(r.traderInvoiceNo)) {
            return true;
          }
        }
        if (left.cuInvoiceNo && rightInv && normalizeInvoiceNumber(left.cuInvoiceNo) === rightInv) {
          return true;
        }
        if (leftInv && r.cuInvoiceNo && leftInv === normalizeInvoiceNumber(r.cuInvoiceNo)) {
          return true;
        }

        return false;
      });

      if (right) {
        matchedLeftIds.add(left.id);
        matchedRightIds.add(right.id);

        // Compare fields
        const comparisons: ReconciliationComparisonDetail[] = [];
        let maxVariance = 0;

        // Date comparison
        if (left.invoiceDate && right.invoiceDate && left.invoiceDate !== right.invoiceDate) {
          comparisons.push({
            field: "Invoice Date",
            invoiceValue: left.invoiceDate,
            kraValue: right.invoiceDate,
          });
        }

        // Taxable comparison (±1.00 KES tolerance)
        const taxableDiff = Math.abs(left.taxableValue - right.taxableValue);
        if (taxableDiff > 1.0) {
          maxVariance = Math.max(maxVariance, taxableDiff);
          comparisons.push({
            field: "Taxable Value",
            invoiceValue: formatKes(left.taxableValue),
            kraValue: formatKes(right.taxableValue),
            varianceKes: taxableDiff,
          });
        }

        // VAT comparison (±1.00 KES tolerance)
        const vatDiff = Math.abs(left.vatAmount - right.vatAmount);
        if (vatDiff > 1.0) {
          maxVariance = Math.max(maxVariance, vatDiff);
          comparisons.push({
            field: "VAT Amount",
            invoiceValue: formatKes(left.vatAmount),
            kraValue: formatKes(right.vatAmount),
            varianceKes: vatDiff,
          });
        }

        // Total comparison (±1.00 KES tolerance)
        const totalDiff = Math.abs(left.totalAmount - right.totalAmount);
        if (totalDiff > 1.0) {
          maxVariance = Math.max(maxVariance, totalDiff);
          comparisons.push({
            field: "Total Amount",
            invoiceValue: formatKes(left.totalAmount),
            kraValue: formatKes(right.totalAmount),
            varianceKes: totalDiff,
          });
        }

        // VAT Rate comparison
        if (left.vatRate !== "unknown" && right.vatRate !== "unknown" && left.vatRate !== right.vatRate) {
          comparisons.push({
            field: "VAT Rate",
            invoiceValue: left.vatRate,
            kraValue: right.vatRate,
          });
        }

        if (comparisons.length > 0) {
          const discrepancySummary = comparisons
            .map((c) => `${c.field} (${c.invoiceValue} vs. ${c.kraValue})`)
            .join(", ");

          issues.push({
            id: `issue-mismatch-${left.id}-${right.id}`,
            userId,
            clientId,
            monthProjectId,
            taskType: "mismatch",
            direction: dir,
            status: "open",
            badge: "MISMATCH",
            title: `${left.rawInvoiceNo} · ${left.counterpartyName} (${left.counterpartyPin})`,
            description: `Field discrepancy on ${left.rawInvoiceNo}: ${discrepancySummary}. Uploaded PDF shows ${formatKes(left.totalAmount)} total (${formatKes(left.vatAmount)} VAT), while KRA Excel shows ${formatKes(right.totalAmount)} total (${formatKes(right.vatAmount)} VAT).`,
            ruleCode: "FIELD_MISMATCH",
            varianceAmount: maxVariance > 0 ? maxVariance : undefined,
            invoiceFileId: left.sourceFileId,
            invoiceFileName: left.sourceFileName,
            excelFileId: right.sourceFileId,
            excelFileName: right.sourceFileName,
            comparisons,
            createdAt: new Date().toISOString(),
          });
        }
      }
    }

    // -------------------------------------------------------------------------
    // Fallback Probable-Match Pass
    // Match on direction + counterpartyPin + invoiceDate + totalAmount (±1.00 KES)
    // -------------------------------------------------------------------------
    for (const left of leftRecords) {
      if (matchedLeftIds.has(left.id)) continue;

      const right = rightRecords.find((r) => {
        if (matchedRightIds.has(r.id)) return false;
        if (left.counterpartyPin !== r.counterpartyPin) return false;
        if (!left.invoiceDate || !r.invoiceDate || left.invoiceDate !== r.invoiceDate) return false;
        return Math.abs(left.totalAmount - r.totalAmount) <= 1.0;
      });

      if (right) {
        matchedLeftIds.add(left.id);
        matchedRightIds.add(right.id);

        issues.push({
          id: `issue-probable-${left.id}-${right.id}`,
          userId,
          clientId,
          monthProjectId,
          taskType: "probable_match",
          direction: dir,
          status: "open",
          badge: "PROBABLE",
          title: `${left.rawInvoiceNo} · ${left.counterpartyName} (${left.counterpartyPin})`,
          description: `Probable match on PIN ${left.counterpartyPin}, date ${left.invoiceDate}, and total ${formatKes(left.totalAmount)} — Uploaded PDF uses Trader Invoice '${left.rawInvoiceNo}' whereas KRA Excel lists CU Invoice '${right.rawInvoiceNo}'.`,
          ruleCode: "PROBABLE_MATCH_INVOICE_DIFF",
          invoiceFileId: left.sourceFileId,
          invoiceFileName: left.sourceFileName,
          excelFileId: right.sourceFileId,
          excelFileName: right.sourceFileName,
          comparisons: [
            {
              field: "Invoice Number",
              invoiceValue: left.rawInvoiceNo,
              kraValue: right.rawInvoiceNo,
            },
            {
              field: "Total Amount",
              invoiceValue: formatKes(left.totalAmount),
              kraValue: formatKes(right.totalAmount),
              varianceKes: Math.abs(left.totalAmount - right.totalAmount),
            },
          ],
          createdAt: new Date().toISOString(),
        });
      }
    }

    // -------------------------------------------------------------------------
    // Task 3: Missing Invoice PDF (right_only — in KRA Excel, not in uploaded PDFs)
    // -------------------------------------------------------------------------
    for (const right of rightRecords) {
      if (matchedRightIds.has(right.id)) continue;

      issues.push({
        id: `issue-missing-pdf-${right.id}`,
        userId,
        clientId,
        monthProjectId,
        taskType: "missing_in_invoices",
        direction: dir,
        status: "open",
        badge: "MISSING PDF",
        title: `${right.rawInvoiceNo} · ${right.counterpartyName} (${right.counterpartyPin})`,
        description: `Recorded in KRA Prepopulated Excel (${formatKes(right.totalAmount)} incl. ${formatKes(right.vatAmount)} VAT on ${right.invoiceDate || "unknown date"}), but no matching PDF invoice was uploaded to this project.`,
        ruleCode: "MISSING_IN_INVOICES",
        varianceAmount: right.totalAmount,
        excelFileId: right.sourceFileId,
        excelFileName: right.sourceFileName,
        createdAt: new Date().toISOString(),
      });
    }

    // -------------------------------------------------------------------------
    // Task 4: Missing in KRA Excel (left_only — uploaded PDF not in KRA Excel)
    // -------------------------------------------------------------------------
    for (const left of leftRecords) {
      if (matchedLeftIds.has(left.id)) continue;

      issues.push({
        id: `issue-missing-kra-${left.id}`,
        userId,
        clientId,
        monthProjectId,
        taskType: "missing_in_kra",
        direction: dir,
        status: "open",
        badge: "NOT IN KRA",
        title: `${left.rawInvoiceNo} · ${left.counterpartyName} (${left.counterpartyPin})`,
        description: `Uploaded PDF invoice (${formatKes(left.totalAmount)} incl. ${formatKes(left.vatAmount)} VAT on ${left.invoiceDate || "unknown date"}) is missing from the KRA Prepopulated Excel schedule. Verify eTIMS transmission.`,
        ruleCode: "MISSING_IN_KRA",
        varianceAmount: left.totalAmount,
        invoiceFileId: left.sourceFileId,
        invoiceFileName: left.sourceFileName,
        createdAt: new Date().toISOString(),
      });
    }
  }

  return issues;
}

/**
 * Full 4-Task Pipeline Coordinator (Phase 10 Unified)
 * Executes Task 1 (Validation Engine) followed by Tasks 2-4 and Fallback matching.
 * When `files` is provided, Task 1 uses the Phase 10 Invoice Validation Engine
 * as the single source of truth (grouped SALES/PURCHASE ERROR tiles) instead of
 * the legacy fragmented per-rule INVALID rows.
 * Falls back to legacy validation if no FileItems are supplied (back-compat).
 */
export function runFullVatReconciliationPipeline(
  records: NormalizedVatRecord[],
  clientId: string,
  monthProjectId: string,
  userId?: string,
  files?: FileItem[],
  options?: { clientName?: string; clientPin?: string; project?: MonthProject }
): ReconciliationIssue[] {
  let task1Issues: ReconciliationIssue[] = [];
  if (files && files.length > 0) {
    const { results } = runInvoiceValidationLoop(files, {
      clientName: options?.clientName,
      clientPin: options?.clientPin,
      project: options?.project,
    });
    const failed = results.filter((r) => r.status === "failed");
    task1Issues = mapFailedValidationsToIssues(failed, clientId, monthProjectId, userId);
    // Order validation tiles first, then comparison issues
  } else {
    // Legacy fallback: fragmented validation (deprecated)
    task1Issues = validateInvoiceRecords(records, clientId, monthProjectId, userId);
  }
  const comparisonIssues = reconcileVatRecords(records, clientId, monthProjectId, userId);
  return [...task1Issues, ...comparisonIssues];
}

// ---------------------------------------------------------------------------
// Phase 11: Bidirectional KRA Reconciliation & Simple Report (Stages 2-3)
// ---------------------------------------------------------------------------

export interface ReconciliationContext {
  clientId: string;
  monthProjectId: string;
  userId?: string;
}

export interface ProjectReconciliationEngineResult extends ProjectReconciliationRunResult {
  updatedFiles: FileItem[];
}

function invoiceNumbersMatch(
  left: NormalizedVatRecord,
  right: NormalizedVatRecord
): boolean {
  if (left.invoiceNo && right.invoiceNo && left.invoiceNo === right.invoiceNo) {
    return true;
  }
  if (left.cuInvoiceNo && right.cuInvoiceNo) {
    if (
      normalizeInvoiceNumber(left.cuInvoiceNo) ===
      normalizeInvoiceNumber(right.cuInvoiceNo)
    ) {
      return true;
    }
  }
  if (left.traderInvoiceNo && right.traderInvoiceNo) {
    if (
      normalizeInvoiceNumber(left.traderInvoiceNo) ===
      normalizeInvoiceNumber(right.traderInvoiceNo)
    ) {
      return true;
    }
  }
  if (
    left.cuInvoiceNo &&
    right.invoiceNo &&
    normalizeInvoiceNumber(left.cuInvoiceNo) === right.invoiceNo
  ) {
    return true;
  }
  if (
    left.invoiceNo &&
    right.cuInvoiceNo &&
    left.invoiceNo === normalizeInvoiceNumber(right.cuInvoiceNo)
  ) {
    return true;
  }
  return false;
}

/**
 * Format a per-direction report into the plain-language accountant copy,
 * e.g. "Matched 20 invoices · 3 missing in KRA · 1 amount mismatch ·
 * 2 missing invoices but in KRA."
 */
export function formatDirectionSummaryText(
  report: Pick<
    DirectionReconciliationReport,
    | "matchedCount"
    | "missingInKraCount"
    | "amountMismatchCount"
    | "missingInvoicesInKraCount"
  >
): string {
  const matchedNoun = report.matchedCount === 1 ? "invoice" : "invoices";
  const mismatchNoun = report.amountMismatchCount === 1 ? "mismatch" : "mismatches";
  const missingNoun = report.missingInvoicesInKraCount === 1 ? "invoice" : "invoices";
  return (
    `Matched ${report.matchedCount} ${matchedNoun} · ` +
    `${report.missingInKraCount} missing in KRA · ` +
    `${report.amountMismatchCount} amount ${mismatchNoun} · ` +
    `${report.missingInvoicesInKraCount} missing ${missingNoun} but in KRA.`
  );
}

export function buildDirectionReport(
  direction: VatDirection,
  classifications: ClassifiedVatTransaction[],
  totalInvoices: number,
  totalKraRecords: number
): DirectionReconciliationReport {
  const own = classifications.filter((c) => c.direction === direction);
  const matchedCount = own.filter((c) => c.classification === "matched").length;
  const amountMismatchCount = own.filter(
    (c) => c.classification === "amount_mismatch"
  ).length;
  const missingInKraCount = own.filter(
    (c) => c.classification === "missing_in_kra"
  ).length;
  const missingInvoicesInKraCount = own.filter(
    (c) => c.classification === "missing_in_invoices"
  ).length;
  const probableMatchCount = own.filter(
    (c) => c.classification === "matched" && c.probable === true
  ).length;
  const counts = {
    matchedCount,
    missingInKraCount,
    amountMismatchCount,
    missingInvoicesInKraCount,
  };
  return {
    direction,
    totalInvoices,
    totalKraRecords,
    ...counts,
    probableMatchCount,
    summaryText: formatDirectionSummaryText(counts),
  };
}

/**
 * Step 1-3 (Phase 11 Stage 2): Within a single direction bucket, pair
 * invoices with KRA records where `counterpartyPin` matches and normalized
 * invoice numbers match across `invoiceNo` / `cuInvoiceNo` /
 * `traderInvoiceNo`, apply the `PIN + date + total (±1 KES)` probable
 * fallback, and classify every transaction into `matched`,
 * `amount_mismatch`, `missing_in_kra`, or `missing_in_invoices`.
 */
export function matchAndClassifyDirection(
  direction: VatDirection,
  invoices: NormalizedVatRecord[],
  kraRecords: NormalizedVatRecord[],
  context: ReconciliationContext
): {
  classifications: ClassifiedVatTransaction[];
  comparisonIssues: ReconciliationIssue[];
  directionReport: DirectionReconciliationReport;
} {
  const { clientId, monthProjectId, userId } = context;
  const classifications: ClassifiedVatTransaction[] = [];
  const comparisonIssues: ReconciliationIssue[] = [];
  const matchedLeftIds = new Set<string>();
  const matchedRightIds = new Set<string>();

  // Primary join: PIN + normalized invoice number.
  for (const left of invoices) {
    const right = kraRecords.find((r) => {
      if (matchedRightIds.has(r.id)) return false;
      if (left.counterpartyPin !== r.counterpartyPin) return false;
      return invoiceNumbersMatch(left, r);
    });
    if (!right) continue;
    matchedLeftIds.add(left.id);
    matchedRightIds.add(right.id);

    const comparisons: ReconciliationComparisonDetail[] = [];
    let maxVariance = 0;
    if (left.invoiceDate && right.invoiceDate && left.invoiceDate !== right.invoiceDate) {
      comparisons.push({
        field: "Invoice Date",
        invoiceValue: left.invoiceDate,
        kraValue: right.invoiceDate,
      });
    }
    const taxableDiff = Math.abs(left.taxableValue - right.taxableValue);
    if (taxableDiff > 1.0) {
      maxVariance = Math.max(maxVariance, taxableDiff);
      comparisons.push({
        field: "Taxable Value",
        invoiceValue: formatKes(left.taxableValue),
        kraValue: formatKes(right.taxableValue),
        varianceKes: taxableDiff,
      });
    }
    const vatDiff = Math.abs(left.vatAmount - right.vatAmount);
    if (vatDiff > 1.0) {
      maxVariance = Math.max(maxVariance, vatDiff);
      comparisons.push({
        field: "VAT Amount",
        invoiceValue: formatKes(left.vatAmount),
        kraValue: formatKes(right.vatAmount),
        varianceKes: vatDiff,
      });
    }
    const totalDiff = Math.abs(left.totalAmount - right.totalAmount);
    if (totalDiff > 1.0) {
      maxVariance = Math.max(maxVariance, totalDiff);
      comparisons.push({
        field: "Total Amount",
        invoiceValue: formatKes(left.totalAmount),
        kraValue: formatKes(right.totalAmount),
        varianceKes: totalDiff,
      });
    }
    if (
      left.vatRate !== "unknown" &&
      right.vatRate !== "unknown" &&
      left.vatRate !== right.vatRate
    ) {
      comparisons.push({
        field: "VAT Rate",
        invoiceValue: left.vatRate,
        kraValue: right.vatRate,
      });
    }

    if (comparisons.length > 0) {
      const discrepancySummary = comparisons
        .map((c) => `${c.field} (${c.invoiceValue} vs. ${c.kraValue})`)
        .join(", ");
      classifications.push({
        classification: "amount_mismatch",
        direction,
        invoice: left,
        kraRecord: right,
        comparisons,
        varianceAmount: maxVariance > 0 ? maxVariance : undefined,
      });
      comparisonIssues.push({
        id: `issue-mismatch-${left.id}-${right.id}`,
        userId,
        clientId,
        monthProjectId,
        taskType: "mismatch",
        direction,
        status: "open",
        badge: "MISMATCH",
        title: `${left.rawInvoiceNo} · ${left.counterpartyName} (${left.counterpartyPin})`,
        description: `Field discrepancy on ${left.rawInvoiceNo}: ${discrepancySummary}. Uploaded PDF shows ${formatKes(left.totalAmount)} total (${formatKes(left.vatAmount)} VAT), while KRA Excel shows ${formatKes(right.totalAmount)} total (${formatKes(right.vatAmount)} VAT).`,
        ruleCode: "FIELD_MISMATCH",
        varianceAmount: maxVariance > 0 ? maxVariance : undefined,
        invoiceFileId: left.sourceFileId,
        invoiceFileName: left.sourceFileName,
        excelFileId: right.sourceFileId,
        excelFileName: right.sourceFileName,
        comparisons,
        createdAt: new Date().toISOString(),
      });
    } else {
      classifications.push({
        classification: "matched",
        direction,
        invoice: left,
        kraRecord: right,
        probable: false,
        comparisons,
      });
    }
  }

  // Fallback probable match: PIN + date + total (±1 KES).
  for (const left of invoices) {
    if (matchedLeftIds.has(left.id)) continue;
    const right = kraRecords.find((r) => {
      if (matchedRightIds.has(r.id)) return false;
      if (left.counterpartyPin !== r.counterpartyPin) return false;
      if (!left.invoiceDate || !r.invoiceDate || left.invoiceDate !== r.invoiceDate) return false;
      return Math.abs(left.totalAmount - r.totalAmount) <= 1.0;
    });
    if (!right) continue;
    matchedLeftIds.add(left.id);
    matchedRightIds.add(right.id);
    const comparisons: ReconciliationComparisonDetail[] = [
      {
        field: "Invoice Number",
        invoiceValue: left.rawInvoiceNo,
        kraValue: right.rawInvoiceNo,
      },
      {
        field: "Total Amount",
        invoiceValue: formatKes(left.totalAmount),
        kraValue: formatKes(right.totalAmount),
        varianceKes: Math.abs(left.totalAmount - right.totalAmount),
      },
    ];
    classifications.push({
      classification: "matched",
      direction,
      invoice: left,
      kraRecord: right,
      probable: true,
      comparisons,
    });
    comparisonIssues.push({
      id: `issue-probable-${left.id}-${right.id}`,
      userId,
      clientId,
      monthProjectId,
      taskType: "probable_match",
      direction,
      status: "open",
      badge: "PROBABLE",
      title: `${left.rawInvoiceNo} · ${left.counterpartyName} (${left.counterpartyPin})`,
      description: `Probable match on PIN ${left.counterpartyPin}, date ${left.invoiceDate}, and total ${formatKes(left.totalAmount)} — Uploaded PDF uses Trader Invoice '${left.rawInvoiceNo}' whereas KRA Excel lists CU Invoice '${right.rawInvoiceNo}'.`,
      ruleCode: "PROBABLE_MATCH_INVOICE_DIFF",
      invoiceFileId: left.sourceFileId,
      invoiceFileName: left.sourceFileName,
      excelFileId: right.sourceFileId,
      excelFileName: right.sourceFileName,
      comparisons,
      createdAt: new Date().toISOString(),
    });
  }

  // KRA-only: missing invoice PDF.
  for (const right of kraRecords) {
    if (matchedRightIds.has(right.id)) continue;
    classifications.push({
      classification: "missing_in_invoices",
      direction,
      kraRecord: right,
    });
    comparisonIssues.push({
      id: `issue-missing-pdf-${right.id}`,
      userId,
      clientId,
      monthProjectId,
      taskType: "missing_in_invoices",
      direction,
      status: "open",
      badge: "MISSING PDF",
      title: `${right.rawInvoiceNo} · ${right.counterpartyName} (${right.counterpartyPin})`,
      description: `Recorded in KRA Prepopulated Excel (${formatKes(right.totalAmount)} incl. ${formatKes(right.vatAmount)} VAT on ${right.invoiceDate || "unknown date"}), but no matching PDF invoice was uploaded to this project.`,
      ruleCode: "MISSING_IN_INVOICES",
      varianceAmount: right.totalAmount,
      excelFileId: right.sourceFileId,
      excelFileName: right.sourceFileName,
      createdAt: new Date().toISOString(),
    });
  }

  // Invoice-only: missing in KRA.
  for (const left of invoices) {
    if (matchedLeftIds.has(left.id)) continue;
    classifications.push({
      classification: "missing_in_kra",
      direction,
      invoice: left,
    });
    comparisonIssues.push({
      id: `issue-missing-kra-${left.id}`,
      userId,
      clientId,
      monthProjectId,
      taskType: "missing_in_kra",
      direction,
      status: "open",
      badge: "NOT IN KRA",
      title: `${left.rawInvoiceNo} · ${left.counterpartyName} (${left.counterpartyPin})`,
      description: `Uploaded PDF invoice (${formatKes(left.totalAmount)} incl. ${formatKes(left.vatAmount)} VAT on ${left.invoiceDate || "unknown date"}) is missing from the KRA Prepopulated Excel schedule. Verify eTIMS transmission.`,
      ruleCode: "MISSING_IN_KRA",
      varianceAmount: left.totalAmount,
      invoiceFileId: left.sourceFileId,
      invoiceFileName: left.sourceFileName,
      createdAt: new Date().toISOString(),
    });
  }

  const directionReport = buildDirectionReport(
    direction,
    classifications,
    invoices.length,
    kraRecords.length
  );
  return { classifications, comparisonIssues, directionReport };
}

/**
 * Stage 3 (Phase 11): Build the simple plain-language `KraReconciliationSummary`
 * for overall + Sales + Purchases.
 */
export function buildKraReconciliationSummary(args: {
  classifications: ClassifiedVatTransaction[];
  hasKraWorkbook: boolean;
  salesInvoices: number;
  salesKraRecords: number;
  purchasesInvoices: number;
  purchasesKraRecords: number;
  reconciledAt?: string;
}): KraReconciliationSummary {
  const sales = buildDirectionReport(
    "sales",
    args.classifications,
    args.salesInvoices,
    args.salesKraRecords
  );
  const purchases = buildDirectionReport(
    "purchases",
    args.classifications,
    args.purchasesInvoices,
    args.purchasesKraRecords
  );
  const overallCounts = {
    matchedCount: sales.matchedCount + purchases.matchedCount,
    missingInKraCount: sales.missingInKraCount + purchases.missingInKraCount,
    amountMismatchCount: sales.amountMismatchCount + purchases.amountMismatchCount,
    missingInvoicesInKraCount:
      sales.missingInvoicesInKraCount + purchases.missingInvoicesInKraCount,
  };
  const overall: DirectionReconciliationReport = {
    direction: "purchases",
    totalInvoices: args.salesInvoices + args.purchasesInvoices,
    totalKraRecords: args.salesKraRecords + args.purchasesKraRecords,
    ...overallCounts,
    probableMatchCount:
      (sales.probableMatchCount ?? 0) + (purchases.probableMatchCount ?? 0),
    summaryText: formatDirectionSummaryText(overallCounts),
  };
  return {
    hasKraWorkbook: args.hasKraWorkbook,
    overall,
    sales,
    purchases,
    reconciledAt: args.reconciledAt ?? new Date().toISOString(),
  };
}

/**
 * Stage 2-3 coordinator (Phase 11): Run bidirectional PIN + invoice-number
 * matching across both isolated directions and build the summary report.
 */
export function runBidirectionalKraReconciliation(
  partitionedData: PartitionedNormalizedData,
  context: ReconciliationContext,
  options?: { hasKraWorkbook?: boolean }
): {
  partitionedData: PartitionedNormalizedData;
  classifications: ClassifiedVatTransaction[];
  summary: KraReconciliationSummary;
  comparisonIssues: ReconciliationIssue[];
} {
  const salesResult = matchAndClassifyDirection(
    "sales",
    partitionedData.sales.invoices,
    partitionedData.sales.kraRecords,
    context
  );
  const purchasesResult = matchAndClassifyDirection(
    "purchases",
    partitionedData.purchases.invoices,
    partitionedData.purchases.kraRecords,
    context
  );
  const hasKraWorkbook =
    options?.hasKraWorkbook ??
    partitionedData.sales.kraRecords.length + partitionedData.purchases.kraRecords.length >
      0;
  // No KRA workbook in the project: skip KRA matching entirely so the UI
  // stays quiet (validation-only) instead of flagging every invoice as
  // missing in KRA.
  if (!hasKraWorkbook) {
    const zeroSummary = buildKraReconciliationSummary({
      classifications: [],
      hasKraWorkbook: false,
      salesInvoices: partitionedData.sales.invoices.length,
      salesKraRecords: partitionedData.sales.kraRecords.length,
      purchasesInvoices: partitionedData.purchases.invoices.length,
      purchasesKraRecords: partitionedData.purchases.kraRecords.length,
    });
    return { partitionedData, classifications: [], summary: zeroSummary, comparisonIssues: [] };
  }
  const classifications = [
    ...salesResult.classifications,
    ...purchasesResult.classifications,
  ];
  const comparisonIssues = [
    ...salesResult.comparisonIssues,
    ...purchasesResult.comparisonIssues,
  ];
  const summary = buildKraReconciliationSummary({
    classifications,
    hasKraWorkbook,
    salesInvoices: partitionedData.sales.invoices.length,
    salesKraRecords: partitionedData.sales.kraRecords.length,
    purchasesInvoices: partitionedData.purchases.invoices.length,
    purchasesKraRecords: partitionedData.purchases.kraRecords.length,
  });
  return { partitionedData, classifications, summary, comparisonIssues };
}

/**
 * Unified pipeline coordinator (Phase 11 Stage 3): Combines the Phase 10
 * invoice validation loop with Phase 11's strict Sales/Purchases
 * partitioning, 4-way bidirectional classification, and
 * `KraReconciliationSummary` in one deterministic pass.
 */
export function runProjectReconciliationEngine(args: {
  files: FileItem[];
  kraRecords: NormalizedVatRecord[];
  clientId: string;
  monthProjectId: string;
  userId?: string;
  clientName?: string;
  clientPin?: string;
  project?: MonthProject;
  hasKraWorkbook?: boolean;
}): ProjectReconciliationEngineResult {
  const { files, kraRecords, clientId, monthProjectId, userId } = args;
  const { results, summary: validationSummary, updatedFiles } =
    runInvoiceValidationLoop(files, {
      clientName: args.clientName,
      clientPin: args.clientPin,
      project: args.project,
    });
  const failed = results.filter((r) => r.status === "failed");
  const validationIssues = mapFailedValidationsToIssues(
    failed,
    clientId,
    monthProjectId,
    userId
  );
  const invoiceRecords = normalizeExtractedInvoices(updatedFiles, {
    clientName: args.clientName,
    clientPin: args.clientPin,
  });
  const partitioned = partitionNormalizedData(invoiceRecords, kraRecords);
  const { classifications, summary: reconciliationSummary, comparisonIssues } =
    runBidirectionalKraReconciliation(
      partitioned,
      { clientId, monthProjectId, userId },
      { hasKraWorkbook: args.hasKraWorkbook ?? kraRecords.length > 0 }
    );
  return {
    issues: [...validationIssues, ...comparisonIssues],
    reconciliationSummary,
    validationSummary,
    partitionedData: partitioned,
    classifications,
    updatedFiles,
  };
}

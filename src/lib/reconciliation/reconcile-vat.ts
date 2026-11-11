import {
  NormalizedVatRecord,
  ReconciliationComparisonDetail,
  ReconciliationIssue,
  VatDirection,
} from "@/types/reconciliation";
import { FileItem } from "@/types/file-item";
import { MonthProject } from "@/types/month-project";
import { normalizeInvoiceNumber } from "./vat-normalizer";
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

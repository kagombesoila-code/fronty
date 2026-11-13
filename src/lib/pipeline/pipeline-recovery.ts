import { FileItem, MonthProject } from "@/types";
import { isPdfInvoiceFile } from "@/lib/utils/file-format";
import { isKraWorkbookFileName } from "@/lib/reconciliation/kra-excel-parser";

export interface IncompletePipelineWork {
  /** PDFs that are pending, idle, missing status, or interrupted in "extracting". */
  filesToExtract: FileItem[];
  /** PDFs with completed extraction that have not finished validation. */
  filesToValidate: FileItem[];
  /** Whether KRA normalization & reconciliation needs to run or be refreshed. */
  needsReconciliation: boolean;
  /** True if any stage (extraction, validation, or reconciliation) is incomplete. */
  hasIncompleteWork: boolean;
}

export interface DetectIncompleteOptions {
  /** File IDs currently being extracted by an active in-memory worker. */
  activeExtractingFileIds?: ReadonlySet<string>;
  /** File IDs currently being validated by an active in-memory worker. */
  activeValidatingFileIds?: ReadonlySet<string>;
}

/**
 * Inspects a project's documents and project metadata to determine if any stage
 * of the 3-step pipeline (Extraction -> Validation -> KRA Reconciliation) is
 * incomplete or was interrupted by navigation/reload.
 */
export function detectIncompletePipelineWork(
  files: FileItem[],
  project?: MonthProject | null,
  options?: DetectIncompleteOptions
): IncompletePipelineWork {
  const activeExtracting = options?.activeExtractingFileIds;
  const activeValidating = options?.activeValidatingFileIds;

  const pdfFiles = files.filter((f) => isPdfInvoiceFile(f.name, f.mimeType));
  const kraWorkbooks = files.filter((f) => isKraWorkbookFileName(f.name));

  const filesToExtract: FileItem[] = [];
  const filesToValidate: FileItem[] = [];

  for (const pdf of pdfFiles) {
    const status = pdf.extractionStatus;

    // 1. Extraction incomplete: pending, idle, missing status, interrupted "extracting",
    //    completed without data, or failed (failed documents must be retried automatically).
    const isInterruptedExtracting =
      status === "extracting" && !activeExtracting?.has(pdf.id);
    const isCompletedWithoutData =
      status === "completed" && !pdf.extractionData;
    const isFailed = status === "failed";

    if (
      !status ||
      status === "pending" ||
      status === "idle" ||
      isInterruptedExtracting ||
      isCompletedWithoutData ||
      isFailed
    ) {
      filesToExtract.push(pdf);
      continue;
    }

    // 2. Validation incomplete: extraction completed, but validation not passed/failed
    if (status === "completed" && pdf.extractionData) {
      const vStatus = pdf.validationStatus;
      const isInterruptedValidating =
        vStatus === "validating" && !activeValidating?.has(pdf.id);
      const isValidatedDone =
        (vStatus === "passed" || vStatus === "failed") &&
        Boolean(pdf.validationResult);

      if (!isValidatedDone || isInterruptedValidating) {
        filesToValidate.push(pdf);
      }
    }
  }

  // 3. Reconciliation incomplete or stale
  let needsReconciliation = false;

  if (filesToExtract.length > 0 || filesToValidate.length > 0) {
    needsReconciliation = true;
  } else if (
    project?.pipelineStatus === "extracting" ||
    project?.pipelineStatus === "validating" ||
    project?.pipelineStatus === "reconciling"
  ) {
    needsReconciliation = true;
  } else {
    const hasCompletedPdfs = pdfFiles.some(
      (f) => f.extractionStatus === "completed" && Boolean(f.extractionData)
    );
    const hasKraWorkbook = kraWorkbooks.length > 0;
    const summary = project?.reconciliationSummary;

    if (hasKraWorkbook) {
      if (!summary || !summary.hasKraWorkbook) {
        needsReconciliation = true;
      } else {
        const reconciledTime = Date.parse(summary.reconciledAt || "");
        if (Number.isNaN(reconciledTime)) {
          needsReconciliation = true;
        } else {
          // Check if any PDF or KRA workbook was uploaded, extracted, or validated after reconciledAt
          const latestInputTime = Math.max(
            0,
            ...pdfFiles.map((f) =>
              Math.max(
                Date.parse(f.validatedAt || "") || 0,
                Date.parse(f.extractedAt || "") || 0,
                Date.parse(f.uploadedAt || "") || 0
              )
            ),
            ...kraWorkbooks.map((f) => Date.parse(f.uploadedAt || "") || 0)
          );
          if (latestInputTime > reconciledTime) {
            needsReconciliation = true;
          }
        }
      }
    } else if (hasCompletedPdfs && !summary) {
      // Initialize baseline project reconciliation summary when PDFs are validated
      needsReconciliation = true;
    }
  }

  const hasIncompleteWork =
    filesToExtract.length > 0 ||
    filesToValidate.length > 0 ||
    needsReconciliation;

  return {
    filesToExtract,
    filesToValidate,
    needsReconciliation,
    hasIncompleteWork,
  };
}

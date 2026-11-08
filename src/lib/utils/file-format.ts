import { ExtractionStatus, FileItem } from "@/types";

/**
 * Returns true if a file is eligible for automated invoice extraction.
 * Format-driven: exclusively applies to PDF documents (.pdf / application/pdf).
 */
export function isPdfInvoiceFile(name: string, mimeType?: string): boolean {
  if (mimeType && mimeType.toLowerCase() === "application/pdf") {
    return true;
  }
  const cleanName = (name || "").toLowerCase().trim();
  return cleanName.endsWith(".pdf");
}

/**
 * Determines the initial extraction status for an uploaded file.
 * Returns "pending" for PDFs (invoices) and "skipped" for Excel (.xlsx, .xlsm, .xls, .xlsb, .csv),
 * Word (.docx, .doc), images, and other non-PDF file formats.
 */
export function getInitialExtractionStatus(
  name: string,
  mimeType?: string
): ExtractionStatus {
  if (isPdfInvoiceFile(name, mimeType)) {
    return "pending";
  }
  return "skipped";
}

export interface ProjectExtractionProgress {
  completed: number;
  totalPdfs: number;
  isExtracting: boolean;
  failed: number;
}

/**
 * Computes PDF extraction progress cleanly for a list of project documents.
 * Only PDF documents contribute to the total and completion metrics.
 */
export function getProjectExtractionProgress(
  files: FileItem[]
): ProjectExtractionProgress {
  const pdfFiles = files.filter((f) => isPdfInvoiceFile(f.name, f.mimeType));
  const totalPdfs = pdfFiles.length;

  let completed = 0;
  let failed = 0;
  let isExtracting = false;

  for (const f of pdfFiles) {
    if (f.extractionStatus === "completed") {
      completed++;
    } else if (f.extractionStatus === "failed") {
      failed++;
    }

    if (
      f.extractionStatus === "extracting" ||
      f.extractionStatus === "pending"
    ) {
      isExtracting = true;
    }
  }

  return {
    completed,
    totalPdfs,
    isExtracting,
    failed,
  };
}

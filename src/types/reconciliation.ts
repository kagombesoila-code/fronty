export type VatDirection = "sales" | "purchases";
export type VatRateCategory = "16%" | "8%" | "0%" | "exempt" | "unknown";
export type VatDocType = "invoice" | "credit_note";

export interface NormalizedVatRecord {
  id: string;
  source: "invoice_pdf" | "kra_excel";
  sourceFileId: string;
  sourceFileName: string;
  direction: VatDirection;
  counterpartyPin: string;
  counterpartyName: string;
  invoiceNo: string; // Normalized key (uppercase, stripped of punctuation/leading zeros)
  rawInvoiceNo: string; // Original display invoice number
  traderInvoiceNo?: string;
  cuInvoiceNo?: string;
  invoiceDate: string; // ISO YYYY-MM-DD
  taxableValue: number;
  vatRate: VatRateCategory;
  vatAmount: number;
  totalAmount: number;
  docType: VatDocType;
}

export type KraMatchClassification =
  | "matched"
  | "amount_mismatch"
  | "missing_in_kra"
  | "missing_in_invoices";

export interface ClassifiedVatTransaction {
  classification: KraMatchClassification;
  direction: VatDirection;
  invoice?: NormalizedVatRecord;
  kraRecord?: NormalizedVatRecord;
  probable?: boolean;
  comparisons?: ReconciliationComparisonDetail[];
  varianceAmount?: number;
}

export interface DirectionReconciliationReport {
  direction: VatDirection;
  totalInvoices: number;
  totalKraRecords: number;
  matchedCount: number;
  missingInKraCount: number;
  amountMismatchCount: number;
  missingInvoicesInKraCount: number;
  probableMatchCount?: number;
  summaryText: string;
}

export interface KraReconciliationSummary {
  hasKraWorkbook: boolean;
  overall: DirectionReconciliationReport;
  sales: DirectionReconciliationReport;
  purchases: DirectionReconciliationReport;
  reconciledAt: string;
}

export interface PartitionedNormalizedData {
  sales: {
    invoices: NormalizedVatRecord[];
    kraRecords: NormalizedVatRecord[];
  };
  purchases: {
    invoices: NormalizedVatRecord[];
    kraRecords: NormalizedVatRecord[];
  };
}

export interface ProjectReconciliationRunResult {
  issues: ReconciliationIssue[];
  reconciliationSummary: KraReconciliationSummary;
  validationSummary: import("./validation").ProjectValidationSummary;
  partitionedData: PartitionedNormalizedData;
  classifications: ClassifiedVatTransaction[];
}

export type ReconciliationTaskType =
  | "validation"
  | "mismatch"
  | "probable_match"
  | "missing_in_invoices"
  | "missing_in_kra";

export type IssueStatus = "open" | "resolved" | "ignored";

export interface ReconciliationComparisonDetail {
  field: string;
  invoiceValue: string;
  kraValue: string;
  varianceKes?: number;
}

export interface ReconciliationIssue {
  id: string;
  userId?: string;
  clientId: string;
  monthProjectId: string;
  taskType: ReconciliationTaskType;
  direction: VatDirection;
  status: IssueStatus;
  badge: string; // "INVALID" | "MISMATCH" | "PROBABLE" | "MISSING PDF" | "NOT IN KRA"
  title: string; // e.g., "INV-1049 · Acme Industrial Supplies Ltd (P051234567Z)"
  description: string; // Clear human-readable diagnostic message
  ruleCode?: string; // e.g., "PIN_FORMAT", "ARITHMETIC_MISMATCH", "VAT_AMOUNT_DIFF"
  varianceAmount?: number; // Numeric KES difference when applicable
  invoiceFileId?: string; // Linked PDF FileItem ID for instant preview
  invoiceFileName?: string;
  excelFileId?: string; // Linked KRA Excel FileItem ID
  excelFileName?: string;
  errorMessages?: string[]; // List of plain-language error messages for failed validation invoices
  comparisons?: ReconciliationComparisonDetail[];
  createdAt: string;
  updatedAt?: string;
}

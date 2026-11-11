export type ValidationInvoiceKind = "sales_etims" | "purchase";

export type ValidationStatus =
  | "idle"
  | "validating"
  | "passed"
  | "failed"
  | "skipped";

export type ValidationFieldType =
  | "string"
  | "number"
  | "iso_date"
  | "kra_pin"
  | "vat_rate"
  | "currency_code"
  | "url";

export interface ValidationFieldSpec {
  field: string;
  label: string;
  expectedType: ValidationFieldType;
  required: boolean | "conditional";
  description: string;
}

export interface FieldValidationFailure {
  field: string;
  label: string;
  expectedType: ValidationFieldType;
  ruleCode: string;
  userMessage: string; // Simple, user-friendly explanation of why it failed
}

export interface InvoiceValidationResult {
  fileId: string;
  fileName: string;
  invoiceNumber: string;
  counterpartyName: string;
  counterpartyPin: string;
  invoiceKind: ValidationInvoiceKind; // "sales_etims" | "purchase"
  status: "passed" | "failed";
  summaryMessage: string;
  failures: FieldValidationFailure[];
  validatedAt: string;
}

export interface InvoiceValidationCategoryStats {
  total: number;
  passed: number;
  failed: number;
  summaryText: string; // e.g., "Validated 30 sales eTIMS invoices · 1 with errors"
}

export interface ProjectValidationSummary {
  totalEvaluated: number;
  sales: InvoiceValidationCategoryStats;
  purchases: InvoiceValidationCategoryStats;
  passedInvoices: InvoiceValidationResult[];
  failedInvoices: InvoiceValidationResult[];
}

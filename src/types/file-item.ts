import {
  InvoiceValidationResult,
  ValidationStatus,
} from "./validation";

export type FileCategory =
  | "bank_statements"
  | "invoices"
  | "receipts"
  | "payroll"
  | "tax"
  | "general";

export type SupportedFileKind =
  | "image"
  | "pdf"
  | "excel_macro"
  | "excel"
  | "doc";

export type ExtractionStatus =
  | "idle"
  | "pending"
  | "extracting"
  | "completed"
  | "failed"
  | "skipped";

export interface ETIMSLineItem {
  description: string;
  quantity?: number;
  unit_price: number;
  total_amount: number;
  tax_rate?: string | number | null;
}

export interface ETIMSTaxItem {
  tax_rate_label: string;
  taxable_amount: number;
  tax_amount: number;
}

export interface ETIMSInvoiceCanonical {
  seller_name?: string | null;
  seller_pin?: string | null;
  seller_address?: string | null;
  buyer_name?: string | null;
  buyer_pin?: string | null;
  trader_invoice_number?: string | null;
  cu_serial_number?: string | null;
  cu_invoice_number?: string | null;
  qr_url?: string | null;
  invoice_date?: string | null;
  invoice_datetime?: string | null;
  total_gross?: number | null;
  total_taxable?: number | null;
  total_tax?: number | null;
  currency?: string;
  discount?: number | null;
  payment_method?: string | null;
  items?: ETIMSLineItem[];
  tax_breakdown?: ETIMSTaxItem[];
  matching_key: string;
  [key: string]: unknown;
}

export const ALLOWED_FILE_EXTENSIONS = [
  ".png",
  ".jpg",
  ".jpeg",
  ".webp",
  ".gif",
  ".pdf",
  ".xlsx",
  ".xlsm",
  ".xls",
  ".xlsb",
  ".csv",
  ".docx",
  ".doc",
] as const;

export interface CategoryMeta {
  id: FileCategory;
  label: string;
  description: string;
  iconName: string;
  allowedExtensions: string[];
}

export const CATEGORY_DEFINITIONS: Record<FileCategory, CategoryMeta> = {
  bank_statements: {
    id: "bank_statements",
    label: "Bank Statements",
    description: "Monthly bank, credit card, and loan statements",
    iconName: "Landmark",
    allowedExtensions: [".pdf", ".csv", ".xlsx"],
  },
  invoices: {
    id: "invoices",
    label: "Invoices",
    description: "Accounts receivable & payable customer invoices",
    iconName: "ReceiptText",
    allowedExtensions: [".pdf", ".csv", ".xlsx"],
  },
  receipts: {
    id: "receipts",
    label: "Receipts & Expenses",
    description: "Corporate receipts, expense reports, and petty cash slips",
    iconName: "Receipt",
    allowedExtensions: [".pdf", ".jpg", ".png", ".jpeg", ".webp"],
  },
  payroll: {
    id: "payroll",
    label: "Payroll Records",
    description: "Wage summaries, 401(k) filings, and payroll journals",
    iconName: "Users",
    allowedExtensions: [".pdf", ".csv", ".xlsx", ".xlsm"],
  },
  tax: {
    id: "tax",
    label: "Tax & Compliance",
    description: "Quarterly filings, state sales tax, and 1099/W-2 documents",
    iconName: "FileSpreadsheet",
    allowedExtensions: [".pdf", ".xlsx", ".xlsm", ".docx"],
  },
  general: {
    id: "general",
    label: "General / Working Papers",
    description: "Trial balances, amortization schedules, and workpapers",
    iconName: "FolderArchive",
    allowedExtensions: [
      ".pdf",
      ".xlsx",
      ".xlsm",
      ".xls",
      ".xlsb",
      ".csv",
      ".docx",
      ".doc",
      ".png",
      ".jpg",
      ".jpeg",
      ".webp",
      ".gif",
    ],
  },
};

export interface FileItem {
  id: string;
  userId?: string;
  clientId: string;
  monthProjectId: string;
  name: string;
  url?: string;
  category: FileCategory;
  sizeBytes: number;
  mimeType: string;
  storagePath: string;
  downloadUrl: string;
  uploadedBy: string;
  uploadedAt: string;
  notes?: string;
  // Phase 8 Extraction Lifecycle Fields
  extractionStatus?: ExtractionStatus;
  extractionStartedAt?: string;
  extractionData?: ETIMSInvoiceCanonical | Record<string, unknown>;
  extractedAt?: string;
  extractionError?: string;
  // Phase 10 Validation Lifecycle Fields
  validationStatus?: ValidationStatus;
  validationStartedAt?: string;
  validationResult?: InvoiceValidationResult;
  validatedAt?: string;
}

export interface UploadFileInput {
  file?: File;
  userId?: string;
  clientId: string;
  monthProjectId: string;
  name: string;
  category?: FileCategory;
  sizeBytes: number;
  mimeType: string;
  storagePath?: string;
  uploadedBy?: string;
  notes?: string;
}

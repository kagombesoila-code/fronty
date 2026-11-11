/* eslint-disable @typescript-eslint/no-explicit-any */
import { Client, MonthProject, FileItem, ETIMSInvoiceCanonical } from "@/types";
import { validateSingleInvoice } from "@/lib/validation";
import {
  normalizeExtractedInvoices,
  partitionNormalizedData,
  runBidirectionalKraReconciliation,
  generateDeterministicKraSchedule,
} from "@/lib/reconciliation";

export const SAMPLE_EXTRACTION_DATA_1: ETIMSInvoiceCanonical = {
  seller_name: "Acme Industrial Supplies Ltd",
  seller_pin: "P051234567Z",
  seller_address: "Enterprise Rd, Industrial Area, Nairobi",
  buyer_name: "Acme Logistics LLC",
  buyer_pin: "P059998881A",
  trader_invoice_number: "INV-1049",
  cu_serial_number: "KRAMW01202688412",
  cu_invoice_number: "0110498821",
  qr_url: "https://itax.kra.go.ke/KRA-Portal/invoiceVerification?cu=0110498821",
  invoice_date: "2026-10-14",
  invoice_datetime: "2026-10-14T09:30:00+03:00",
  total_gross: 116000,
  total_taxable: 100000,
  total_tax: 16000,
  currency: "KES",
  discount: 0,
  payment_method: "EFT / Bank Transfer",
  items: [
    {
      description: "Freight & Customs Handling",
      quantity: 1,
      unit_price: 100000,
      total_amount: 116000,
      tax_rate: "16%",
    },
  ],
  tax_breakdown: [
    {
      tax_rate_label: "16% Standard Rate",
      taxable_amount: 100000,
      tax_amount: 16000,
    },
  ],
  matching_key: "P051234567Z:INV-1049:2026-10-14",
};

export const SAMPLE_EXTRACTION_DATA_2: ETIMSInvoiceCanonical = {
  seller_name: "Safari Telecom Ltd",
  seller_pin: "P051122334K",
  seller_address: "Waiyaki Way, Westlands, Nairobi",
  buyer_name: "Acme Logistics LLC",
  buyer_pin: "P059998881A",
  trader_invoice_number: "INV-8821",
  cu_invoice_number: "0118821004",
  invoice_date: "2026-10-18",
  total_gross: 116000,
  total_taxable: 100000,
  total_tax: 16000,
  currency: "KES",
  items: [
    {
      description: "Enterprise Dedicated Fiber Line",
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
  matching_key: "P051122334K:INV-8821:2026-10-18",
};

export const SAMPLE_EXTRACTION_DATA_3: ETIMSInvoiceCanonical = {
  seller_name: "Downtown Office Supplies",
  seller_pin: "P0512345", // Invalid PIN format (8 chars instead of 11)
  buyer_name: "Acme Logistics LLC",
  buyer_pin: "P059998881A",
  trader_invoice_number: "INV-2041",
  invoice_date: "2026-10-20",
  total_gross: 114500,
  total_taxable: 100000,
  total_tax: 14500, // Arithmetic mismatch: 100k * 16% = 16k, diff is 1,500
  currency: "KES",
  items: [
    {
      description: "Paper & Stationery Bulk Order",
      unit_price: 100000,
      total_amount: 114500,
      tax_rate: "16%",
    },
  ],
  tax_breakdown: [
    {
      tax_rate_label: "16%",
      taxable_amount: 100000,
      tax_amount: 14500,
    },
  ],
  matching_key: "P0512345:INV-2041:2026-10-20",
};

export const SAMPLE_EXTRACTION_DATA_4: ETIMSInvoiceCanonical = {
  seller_name: "Apex Advisory & Consulting Ltd",
  seller_pin: "P058899001B",
  buyer_name: "Acme Logistics LLC",
  buyer_pin: "P059998881A",
  trader_invoice_number: "INV-7734",
  invoice_date: "2026-10-22",
  total_gross: 87000,
  total_taxable: 75000,
  total_tax: 12000,
  currency: "KES",
  items: [
    {
      description: "Quarterly Systems Audit",
      unit_price: 75000,
      total_amount: 87000,
      tax_rate: "16%",
    },
  ],
  tax_breakdown: [
    {
      tax_rate_label: "16%",
      taxable_amount: 75000,
      tax_amount: 12000,
    },
  ],
  matching_key: "P058899001B:INV-7734:2026-10-22",
};

export const SAMPLE_SALES_VALID_B2B: ETIMSInvoiceCanonical = {
  seller_name: "Acme Logistics LLC",
  seller_pin: "P059998881A",
  buyer_name: "BrightWave Technologies Inc.",
  buyer_pin: "P051999888A",
  trader_invoice_number: "SALES-2026-001",
  cu_serial_number: "KRAMW01202630121",
  cu_invoice_number: "0112001501",
  qr_url: "https://itax.kra.go.ke/KRA-Portal/invoiceVerification?cu=0112001501",
  invoice_date: "2026-10-12",
  invoice_datetime: "2026-10-12T10:00:00+03:00",
  total_gross: 58000,
  total_taxable: 50000,
  total_tax: 8000,
  currency: "KES",
  items: [
    { description: "Freight Services", quantity: 1, unit_price: 50000, total_amount: 58000, tax_rate: "16%" },
  ],
  tax_breakdown: [{ tax_rate_label: "16%", taxable_amount: 50000, tax_amount: 8000 }],
  matching_key: "P059998881A:SALES-2026-001:2026-10-12",
};

export const SAMPLE_SALES_FAILED: ETIMSInvoiceCanonical = {
  seller_name: "Acme Logistics LLC",
  seller_pin: "P059998881A",
  buyer_name: "Summit Peak Advisory",
  buyer_pin: "P051888777B",
  trader_invoice_number: "SALES-2026-002",
  cu_serial_number: null,
  cu_invoice_number: "0112001502",
  qr_url: "not-a-url",
  invoice_date: "2026-10-15",
  total_gross: 114500,
  total_taxable: 100000,
  total_tax: 14500,
  currency: "KES",
  items: [{ description: "Consulting Fees", quantity: 1, unit_price: 100000, total_amount: 114500, tax_rate: "16%" }],
  tax_breakdown: [{ tax_rate_label: "16%", taxable_amount: 100000, tax_amount: 14500 }],
  matching_key: "P059998881A:SALES-2026-002:2026-10-15",
};

export const SAMPLE_SALES_B2C: ETIMSInvoiceCanonical = {
  seller_name: "Acme Logistics LLC",
  seller_pin: "P059998881A",
  buyer_name: null,
  buyer_pin: null,
  trader_invoice_number: "SALES-B2C-009",
  cu_serial_number: "KRAMW01202640010",
  cu_invoice_number: "0114001009",
  qr_url: null,
  invoice_date: "2026-10-05",
  total_gross: 29000,
  total_taxable: 25000,
  total_tax: 4000,
  currency: "KES",
  items: [{ description: "Walk-in Sale", quantity: 1, unit_price: 25000, total_amount: 29000, tax_rate: "16%" }],
  tax_breakdown: [{ tax_rate_label: "16%", taxable_amount: 25000, tax_amount: 4000 }],
  matching_key: "P059998881A:SALES-B2C-009:2026-10-05",
};

export const SAMPLE_PURCHASE_VALID: ETIMSInvoiceCanonical = {
  seller_name: "Acme Industrial Supplies Ltd",
  seller_pin: "P051234567Z",
  buyer_name: "Acme Logistics LLC",
  buyer_pin: "P059998881A",
  trader_invoice_number: "INV-PURCH-1050",
  cu_serial_number: "KRAMW01202688413",
  cu_invoice_number: "0110498822",
  invoice_date: "2026-10-14",
  total_gross: 116000,
  total_taxable: 100000,
  total_tax: 16000,
  currency: "KES",
  items: [{ description: "Freight & Customs Handling", quantity: 1, unit_price: 100000, total_amount: 116000, tax_rate: "16%" }],
  tax_breakdown: [{ tax_rate_label: "16%", taxable_amount: 100000, tax_amount: 16000 }],
  matching_key: "P051234567Z:0110498822:2026-10-14",
};

export const SAMPLE_PURCHASE_EXPIRED: ETIMSInvoiceCanonical = {
  seller_name: "Safari Telecom Ltd",
  seller_pin: "P051122334K",
  buyer_name: "Acme Logistics LLC",
  buyer_pin: "P059998881A",
  trader_invoice_number: "INV-OLD-2025",
  cu_invoice_number: "0118821004",
  invoice_date: "2026-03-01",
  total_gross: 116000,
  total_taxable: 100000,
  total_tax: 16000,
  currency: "KES",
  items: [{ description: "Fiber", quantity: 1, unit_price: 100000, total_amount: 116000, tax_rate: "16%" }],
  tax_breakdown: [{ tax_rate_label: "16%", taxable_amount: 100000, tax_amount: 16000 }],
  matching_key: "P051122334K:INV-OLD-2025:2026-03-01",
};

export const INITIAL_CLIENTS: Client[] = [
  {
    id: "client-acme",
    name: "Acme Logistics LLC",
    contactPerson: "Marcus Vance",
    email: "marcus@acmelogistics.com",
    phone: "+1 (555) 234-5678",
    taxId: "XX-XXX4819",
    fiscalYearEnd: "12-31",
    status: "active",
    notes: "High transaction volume, monthly freight VAT filings.",
    createdAt: "2026-01-15T08:00:00.000Z",
    updatedAt: "2026-10-01T12:00:00.000Z",
  },
  {
    id: "client-brightwave",
    name: "BrightWave Technologies Inc.",
    contactPerson: "Elena Rostova",
    email: "elena@brightwave.io",
    phone: "+1 (555) 876-5432",
    taxId: "XX-XXX9201",
    fiscalYearEnd: "12-31",
    status: "active",
    notes: "SaaS recurring revenue, quarterly close schedule.",
    createdAt: "2026-02-10T09:30:00.000Z",
    updatedAt: "2026-10-01T12:00:00.000Z",
  },
  {
    id: "client-summit",
    name: "Summit Peak Advisory",
    contactPerson: "David Chen",
    email: "david@summitadvisory.co",
    phone: "+1 (555) 345-6789",
    taxId: "XX-XXX1122",
    fiscalYearEnd: "12-31",
    status: "active",
    notes: "Professional services firm, bi-weekly payroll reconciliations.",
    createdAt: "2026-03-01T10:00:00.000Z",
    updatedAt: "2026-10-01T12:00:00.000Z",
  },
];

export const INITIAL_MONTH_PROJECTS: MonthProject[] = [
  {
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
      invoices: 2,
      receipts: 0,
      payroll: 0,
      tax: 0,
      general: 1,
      total: 3,
    },
    notes: "October eTIMS VAT return reconciliations.",
    createdAt: "2026-11-01T08:00:00.000Z",
    updatedAt: "2026-11-01T08:00:00.000Z",
  },
  {
    id: "mp-brightwave-q3-2026",
    clientId: "client-brightwave",
    clientName: "BrightWave Technologies Inc.",
    projectTime: "September 2026",
    projectType: "Monthly Bookkeeping",
    year: 2026,
    month: 9,
    periodLabel: "September 2026",
    periodKey: "2026-09",
    status: "in_review",
    targetCloseDate: "2026-10-20",
    fileCounts: {
      bank_statements: 0,
      invoices: 1,
      receipts: 0,
      payroll: 0,
      tax: 0,
      general: 1,
      total: 2,
    },
    createdAt: "2026-10-01T08:00:00.000Z",
    updatedAt: "2026-10-05T08:00:00.000Z",
  },
];

export const INITIAL_FILES: FileItem[] = [
  {
    id: "file-seed-xlsm-1",
    clientId: "client-acme",
    monthProjectId: "mp-acme-oct-2026",
    name: "VAT_Prefilled_Ledger_2026.xlsm",
    url: "#",
    downloadUrl: "#",
    storagePath: "users/seed/projects/mp-acme-oct-2026/docs/VAT_Prefilled_Ledger_2026.xlsm",
    category: "general",
    sizeBytes: 1450000,
    mimeType: "application/vnd.ms-excel.sheet.macroEnabled.12",
    uploadedBy: "Lead CPA",
    uploadedAt: "2026-11-02T10:00:00.000Z",
    extractionStatus: "skipped",
  },
  {
    id: "file-seed-pdf-extracted",
    clientId: "client-acme",
    monthProjectId: "mp-acme-oct-2026",
    name: "Vendor_Invoice_INV-1049.pdf",
    url: "#",
    downloadUrl: "#",
    storagePath: "users/seed/projects/mp-acme-oct-2026/docs/Vendor_Invoice_INV-1049.pdf",
    category: "invoices",
    sizeBytes: 860160,
    mimeType: "application/pdf",
    uploadedBy: "Lead CPA",
    uploadedAt: "2026-11-03T11:30:00.000Z",
    extractionStatus: "completed",
    extractedAt: "2026-11-03T11:30:04.000Z",
    extractionData: SAMPLE_EXTRACTION_DATA_1,
  },
  {
    id: "file-seed-pdf-mismatch",
    clientId: "client-acme",
    monthProjectId: "mp-acme-oct-2026",
    name: "Safari_Telecom_INV-8821.pdf",
    url: "#",
    downloadUrl: "#",
    storagePath: "users/seed/projects/mp-acme-oct-2026/docs/Safari_Telecom_INV-8821.pdf",
    category: "invoices",
    sizeBytes: 740120,
    mimeType: "application/pdf",
    uploadedBy: "Lead CPA",
    uploadedAt: "2026-11-03T11:35:00.000Z",
    extractionStatus: "completed",
    extractedAt: "2026-11-03T11:35:04.000Z",
    extractionData: SAMPLE_EXTRACTION_DATA_2,
  },
  {
    id: "file-seed-pdf-invalid",
    clientId: "client-acme",
    monthProjectId: "mp-acme-oct-2026",
    name: "Office_Supplies_Receipt.pdf",
    url: "#",
    downloadUrl: "#",
    storagePath: "users/seed/projects/mp-acme-oct-2026/docs/Office_Supplies_Receipt.pdf",
    category: "receipts",
    sizeBytes: 310500,
    mimeType: "application/pdf",
    uploadedBy: "Lead CPA",
    uploadedAt: "2026-11-03T11:40:00.000Z",
    extractionStatus: "completed",
    extractedAt: "2026-11-03T11:40:04.000Z",
    extractionData: SAMPLE_EXTRACTION_DATA_3,
  },
  {
    id: "file-seed-pdf-missing-kra",
    clientId: "client-acme",
    monthProjectId: "mp-acme-oct-2026",
    name: "Consulting_Services_INV-7734.pdf",
    url: "#",
    downloadUrl: "#",
    storagePath: "users/seed/projects/mp-acme-oct-2026/docs/Consulting_Services_INV-7734.pdf",
    category: "invoices",
    sizeBytes: 450800,
    mimeType: "application/pdf",
    uploadedBy: "Lead CPA",
    uploadedAt: "2026-11-03T11:45:00.000Z",
    extractionStatus: "completed",
    extractedAt: "2026-11-03T11:45:04.000Z",
    extractionData: SAMPLE_EXTRACTION_DATA_4,
  },
  {
    id: "file-seed-pdf-sales-valid",
    clientId: "client-acme",
    monthProjectId: "mp-acme-oct-2026",
    name: "Sales_Invoice_SALES-2026-001.pdf",
    url: "#",
    downloadUrl: "#",
    storagePath: "users/seed/projects/mp-acme-oct-2026/docs/Sales_Invoice_SALES-2026-001.pdf",
    category: "invoices",
    sizeBytes: 520000,
    mimeType: "application/pdf",
    uploadedBy: "Lead CPA",
    uploadedAt: "2026-11-03T11:50:00.000Z",
    extractionStatus: "completed",
    extractedAt: "2026-11-03T11:50:04.000Z",
    extractionData: SAMPLE_SALES_VALID_B2B,
  },
  {
    id: "file-seed-pdf-sales-b2c",
    clientId: "client-acme",
    monthProjectId: "mp-acme-oct-2026",
    name: "Sales_Billing_B2C-009.pdf",
    url: "#",
    downloadUrl: "#",
    storagePath: "users/seed/projects/mp-acme-oct-2026/docs/Sales_Billing_B2C-009.pdf",
    category: "invoices",
    sizeBytes: 340000,
    mimeType: "application/pdf",
    uploadedBy: "Lead CPA",
    uploadedAt: "2026-11-03T11:52:00.000Z",
    extractionStatus: "completed",
    extractedAt: "2026-11-03T11:52:04.000Z",
    extractionData: SAMPLE_SALES_B2C,
  },
  {
    id: "file-seed-pdf-sales-failed",
    clientId: "client-acme",
    monthProjectId: "mp-acme-oct-2026",
    name: "Sales_Invoice_SALES-2026-002.pdf",
    url: "#",
    downloadUrl: "#",
    storagePath: "users/seed/projects/mp-acme-oct-2026/docs/Sales_Invoice_SALES-2026-002.pdf",
    category: "invoices",
    sizeBytes: 500000,
    mimeType: "application/pdf",
    uploadedBy: "Lead CPA",
    uploadedAt: "2026-11-03T11:55:00.000Z",
    extractionStatus: "completed",
    extractedAt: "2026-11-03T11:55:04.000Z",
    extractionData: SAMPLE_SALES_FAILED,
  },
  {
    id: "file-seed-purchase-valid",
    clientId: "client-acme",
    monthProjectId: "mp-acme-oct-2026",
    name: "Purchase_Invoice_INV-1049_Valid.pdf",
    url: "#",
    downloadUrl: "#",
    storagePath: "users/seed/projects/mp-acme-oct-2026/docs/Purchase_Invoice_INV-1049_Valid.pdf",
    category: "invoices",
    sizeBytes: 860000,
    mimeType: "application/pdf",
    uploadedBy: "Lead CPA",
    uploadedAt: "2026-11-03T11:46:00.000Z",
    extractionStatus: "completed",
    extractedAt: "2026-11-03T11:46:04.000Z",
    extractionData: SAMPLE_PURCHASE_VALID,
  },
  {
    id: "file-seed-purchase-expired",
    clientId: "client-acme",
    monthProjectId: "mp-acme-oct-2026",
    name: "Purchase_Supplier_INV-OLD-2025.pdf",
    url: "#",
    downloadUrl: "#",
    storagePath: "users/seed/projects/mp-acme-oct-2026/docs/Purchase_Supplier_INV-OLD-2025.pdf",
    category: "invoices",
    sizeBytes: 700000,
    mimeType: "application/pdf",
    uploadedBy: "Lead CPA",
    uploadedAt: "2026-11-03T11:57:00.000Z",
    extractionStatus: "completed",
    extractedAt: "2026-11-03T11:57:04.000Z",
    extractionData: SAMPLE_PURCHASE_EXPIRED,
  },
  {
    id: "file-seed-pdf-pending",
    clientId: "client-acme",
    monthProjectId: "mp-acme-oct-2026",
    name: "Client_Billing_Oct2026.pdf",
    url: "#",
    downloadUrl: "#",
    storagePath: "users/seed/projects/mp-acme-oct-2026/docs/Client_Billing_Oct2026.pdf",
    category: "invoices",
    sizeBytes: 420000,
    mimeType: "application/pdf",
    uploadedBy: "Lead CPA",
    uploadedAt: "2026-11-03T12:00:00.000Z",
    extractionStatus: "pending",
  },
  {
    id: "file-seed-docx-1",
    clientId: "client-brightwave",
    monthProjectId: "mp-brightwave-q3-2026",
    name: "Audit_Engagement_Letter.docx",
    url: "#",
    downloadUrl: "#",
    storagePath: "users/seed/projects/mp-brightwave-q3-2026/docs/Audit_Engagement_Letter.docx",
    category: "general",
    sizeBytes: 250000,
    mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    uploadedBy: "Lead CPA",
    uploadedAt: "2026-10-02T09:00:00.000Z",
    extractionStatus: "skipped",
  },
];

// Enrich all extracted PDFs with deterministic validation results for immediate Tasks & Issues demo
(function enrichSeedValidation() {
  const projectForClient = (file: FileItem) => INITIAL_MONTH_PROJECTS.find((p) => p.id === file.monthProjectId);
  const clientForFile = (file: FileItem) => INITIAL_CLIENTS.find((c) => c.id === file.clientId);
  for (const file of INITIAL_FILES) {
    if (file.extractionStatus === "completed" && file.extractionData) {
      const project = projectForClient(file);
      const client = clientForFile(file);
      const result = validateSingleInvoice(file, {
        clientName: client?.name,
        project: project as any,
      });
      file.validationStatus = result.status;
      file.validationResult = result;
      file.validatedAt = result.validatedAt;
    } else if (file.extractionStatus === "skipped" || file.extractionStatus === "pending") {
      file.validationStatus = "skipped";
    }
  }
})();

// Initialize the seeded project's KRA reconciliation summary so the
// Tasks & Issues tab renders the calm report immediately on first open.
(function enrichSeedReconciliationSummary() {
  const seededProject = INITIAL_MONTH_PROJECTS.find(
    (p) => p.id === "mp-acme-oct-2026"
  );
  const seededXlsm = INITIAL_FILES.find((f) => f.id === "file-seed-xlsm-1");
  if (!seededProject || !seededXlsm) return;
  const seededFiles = INITIAL_FILES.filter(
    (f) => f.monthProjectId === "mp-acme-oct-2026"
  );
  const seededKra = generateDeterministicKraSchedule(seededXlsm);
  const seededInvoices = normalizeExtractedInvoices(seededFiles, {
    clientName: "Acme Logistics LLC",
  });
  const partitioned = partitionNormalizedData(seededInvoices, seededKra);
  const { summary } = runBidirectionalKraReconciliation(
    partitioned,
    { clientId: "client-acme", monthProjectId: "mp-acme-oct-2026" },
    { hasKraWorkbook: true }
  );
  seededProject.reconciliationSummary = summary;
})();

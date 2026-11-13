/* eslint-disable @typescript-eslint/no-explicit-any */
import { test } from "node:test";
import assert from "node:assert/strict";
import * as XLSX from "xlsx";
import {
  normalizeExtractedInvoices,
  partitionNormalizedData,
  toExcelReadyComparisonRows,
  normalizeKraPin,
  normalizeInvoiceNumber,
  normalizeIsoDate,
} from "../vat-normalizer";
import {
  normalizeKraExcelRecords,
} from "../kra-excel-parser";
import {
  matchAndClassifyDirection,
  runBidirectionalKraReconciliation,
  buildKraReconciliationSummary,
  formatDirectionSummaryText,
  runProjectReconciliationEngine,
} from "../reconcile-vat";
import { FileItem, ETIMSInvoiceCanonical } from "@/types/file-item";
import { NormalizedVatRecord } from "@/types/reconciliation";

const CLIENT_CTX = { clientId: "client-acme", monthProjectId: "mp-acme-oct-2026" };
const CLIENT_NAME = "Acme Logistics LLC";

function makePdfFile(
  overrides: Partial<FileItem> & { extractionData: ETIMSInvoiceCanonical }
): FileItem {
  return {
    id: overrides.id ?? `file-${Math.random().toString(36).slice(2, 8)}`,
    clientId: overrides.clientId ?? "client-acme",
    monthProjectId: overrides.monthProjectId ?? "mp-acme-oct-2026",
    name: overrides.name ?? "invoice.pdf",
    url: "#",
    category: "invoices" as any,
    sizeBytes: 100000,
    mimeType: "application/pdf",
    storagePath: "users/test/docs/test.pdf",
    downloadUrl: "#",
    uploadedBy: "tester",
    uploadedAt: "2026-10-15T08:00:00.000Z",
    extractionStatus: "completed",
    ...overrides,
  } as FileItem;
}

function makeExcelFile(overrides?: Partial<FileItem>): FileItem {
  return {
    id: overrides?.id ?? "file-kra",
    clientId: "client-acme",
    monthProjectId: "mp-acme-oct-2026",
    name: "KRA_Prepopulated_Oct2026.xlsx",
    url: "#",
    category: "general" as any,
    sizeBytes: 10000,
    mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    storagePath: "users/test/docs/kra.xlsx",
    downloadUrl: "#",
    uploadedBy: "tester",
    uploadedAt: "2026-10-15T08:00:00.000Z",
    extractionStatus: "skipped",
    ...overrides,
  } as FileItem;
}

function makeVatRecord(overrides: Partial<NormalizedVatRecord> & { id: string }): NormalizedVatRecord {
  return {
    source: "invoice_pdf",
    sourceFileId: overrides.id,
    sourceFileName: "invoice.pdf",
    direction: "purchases",
    counterpartyPin: "P051234567Z",
    counterpartyName: "Counterparty Ltd",
    invoiceNo: "INV1",
    rawInvoiceNo: "INV-1",
    invoiceDate: "2026-10-14",
    taxableValue: 10000,
    vatRate: "16%",
    vatAmount: 1600,
    totalAmount: 11600,
    docType: "invoice",
    ...overrides,
  } as NormalizedVatRecord;
}

const purchaseCanonical: ETIMSInvoiceCanonical = {
  seller_name: "Acme Industrial Supplies Ltd",
  seller_pin: " p051234567z ",
  buyer_name: "Acme Logistics LLC",
  buyer_pin: "P059998881A",
  trader_invoice_number: "INV-001049",
  cu_serial_number: "KRAMW01202688412",
  cu_invoice_number: "0110498821",
  invoice_date: "14/10/2026", // deliberately DD/MM/YYYY to exercise ISO normalization
  total_gross: 116000,
  total_taxable: 100000,
  total_tax: 16000,
  currency: "KES",
  items: [{ description: "Goods", quantity: 1, unit_price: 100000, total_amount: 116000, tax_rate: "16%" }],
  tax_breakdown: [{ tax_rate_label: "16%", taxable_amount: 100000, tax_amount: 16000 }],
  matching_key: "k",
};

// Validation-valid purchase payload (ISO date) for engine tests.
const purchaseCanonicalValid: ETIMSInvoiceCanonical = {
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
  items: [{ description: "Goods", quantity: 1, unit_price: 100000, total_amount: 116000, tax_rate: "16%" }],
  tax_breakdown: [{ tax_rate_label: "16%", taxable_amount: 100000, tax_amount: 16000 }],
  matching_key: "k",
};

const salesCanonical: ETIMSInvoiceCanonical = {
  seller_name: "Acme Logistics LLC",
  seller_pin: "P059998881A",
  buyer_name: "BrightWave Technologies Inc.",
  buyer_pin: "P051999888A",
  trader_invoice_number: "SALES-2026-001",
  cu_serial_number: "KRAMW01202630121",
  cu_invoice_number: "0112001501",
  invoice_date: "2026-10-12",
  total_gross: 58000,
  total_taxable: 50000,
  total_tax: 8000,
  currency: "KES",
  items: [{ description: "Services", quantity: 1, unit_price: 50000, total_amount: 58000, tax_rate: "16%" }],
  tax_breakdown: [{ tax_rate_label: "16%", taxable_amount: 50000, tax_amount: 8000 }],
  matching_key: "k",
};

const baseProject = { year: 2026, month: 10, projectTime: "October 2026", periodLabel: "October 2026" };

// --- Stage 1: normalization ---

test("normalizeExtractedInvoices standardizes PIN, invoice numbers, dates and credit-note signs", () => {
  const file = makePdfFile({ id: "f-pur", name: "Vendor_Invoice_INV-1049.pdf", extractionData: purchaseCanonical });
  const [rec] = normalizeExtractedInvoices([file], { clientName: CLIENT_NAME });
  assert.ok(rec);
  assert.equal(rec.direction, "purchases");
  assert.equal(rec.counterpartyPin, "P051234567Z");
  assert.equal(rec.invoiceNo, normalizeInvoiceNumber("INV-001049"));
  assert.equal(rec.traderInvoiceNo, "INV-001049");
  assert.equal(rec.cuInvoiceNo, "0110498821");
  assert.equal(rec.invoiceDate, "2026-10-14");
  assert.equal(rec.taxableValue, 100000);
  assert.equal(rec.vatAmount, 16000);
  assert.equal(rec.totalAmount, 116000);

  // Credit note: negative figures.
  const credit = makePdfFile({
    id: "f-cn",
    name: "Credit_Note_CN-001.pdf",
    extractionData: { ...purchaseCanonical, total_taxable: 100000, total_tax: 16000, total_gross: 116000 } as any,
  });
  const [cnRec] = normalizeExtractedInvoices([credit], { clientName: CLIENT_NAME });
  assert.equal(cnRec.docType, "credit_note");
  assert.equal(cnRec.taxableValue, -100000);
  assert.equal(cnRec.vatAmount, -16000);
  assert.equal(cnRec.totalAmount, -116000);
});

test("normalizeExtractedInvoices only includes completed extractions", () => {
  const done = makePdfFile({ id: "f-done", extractionData: purchaseCanonical });
  const pending = { ...makePdfFile({ id: "f-pend", extractionData: purchaseCanonical }), extractionStatus: "pending" as const };
  const noData = { ...makePdfFile({ id: "f-nodata", extractionData: purchaseCanonical }), extractionData: undefined as any };
  const records = normalizeExtractedInvoices([done, pending, noData], { clientName: CLIENT_NAME });
  assert.equal(records.length, 1);
  assert.equal(records[0].sourceFileId, "f-done");
});

test("normalizeExtractedInvoices maps sales invoices to sales direction", () => {
  const file = makePdfFile({ id: "f-sales", name: "Sales_Invoice_SALES-2026-001.pdf", extractionData: salesCanonical });
  const [rec] = normalizeExtractedInvoices([file], { clientName: CLIENT_NAME });
  assert.equal(rec.direction, "sales");
  assert.equal(rec.counterpartyPin, "P051999888A");
  assert.equal(rec.counterpartyName, "BrightWave Technologies Inc.");
});

test("normalizer primitives strip PIN punctuation and normalize leading zeros", () => {
  assert.equal(normalizeKraPin(" p05-123456 7z "), "P051234567Z");
  assert.equal(normalizeInvoiceNumber("INV-001049"), "INV1049");
  assert.equal(normalizeInvoiceNumber("0110498821"), "110498821");
  assert.equal(normalizeIsoDate("14/10/2026"), "2026-10-14");
  assert.equal(normalizeIsoDate("2026-10-14T09:30:00"), "2026-10-14");
});

test("normalizeKraExcelRecords returns empty array when workbook buffer is empty", async () => {
  const file = makeExcelFile({ id: "file-kra-empty" });
  const records = await normalizeKraExcelRecords([{ file }]);
  assert.deepEqual(records, []);
});

test("normalizeKraExcelRecords parses both Purchases and Sales sheets from a workbook", async () => {
  const purchaseRows = [
    {
      supplier_pin: "P051234567Z",
      supplier_name: "Acme Industrial Supplies Ltd",
      cu_invoice_number: "0110498821",
      invoice_date: "2026-10-14",
      taxable_value: 100000,
      vat_amount: 16000,
      total_amount: 116000,
      tax_rate: "16%",
    },
  ];
  const salesRows = [
    {
      buyer_pin: "P051999888A",
      buyer_name: "BrightWave Technologies Inc.",
      cu_invoice_number: "0112001501",
      invoice_date: "2026-10-12",
      taxable_value: 50000,
      vat_amount: 8000,
      total_amount: 58000,
      tax_rate: "16%",
    },
  ];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(purchaseRows), "Purchases");
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(salesRows), "Sales");
  const buffer = XLSX.write(wb, { type: "array", bookType: "xlsx" }) as ArrayBuffer;

  const file = makeExcelFile({ id: "file-kra-multi" });
  const records = await normalizeKraExcelRecords([{ file, buffer }]);
  assert.equal(records.length, 2);
  assert.equal(records.filter((r) => r.direction === "purchases").length, 1);
  assert.equal(records.filter((r) => r.direction === "sales").length, 1);
  assert.ok(records.every((r) => r.source === "kra_excel"));
});

test("normalizeKraExcelRecords parses a real SheetJS workbook buffer", async () => {
  const rows = [
    {
      supplier_pin: " p051122334k ",
      supplier_name: "Safari Telecom Ltd",
      cu_invoice_number: "0118821004",
      invoice_date: "2026-10-18",
      taxable_value: 100000,
      vat_amount: 16000,
      total_amount: 116000,
      tax_rate: "16%",
    },
  ];
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Purchases");
  const buffer = XLSX.write(wb, { type: "array", bookType: "xlsx" }) as ArrayBuffer;
  const file = makeExcelFile({ id: "file-kra-xlsx" });
  const records = await normalizeKraExcelRecords([{ file, buffer }]);
  assert.equal(records.length, 1);
  assert.equal(records[0].counterpartyPin, "P051122334K");
  assert.equal(records[0].counterpartyName, "Safari Telecom Ltd");
  assert.equal(records[0].invoiceNo, normalizeInvoiceNumber("0118821004"));
  assert.equal(records[0].invoiceDate, "2026-10-18");
  assert.equal(records[0].direction, "purchases");
  assert.equal(records[0].taxableValue, 100000);
});

test("partitionNormalizedData strictly isolates sales and purchases", () => {
  const invSales = makeVatRecord({ id: "inv-s", direction: "sales", invoiceNo: "S1", rawInvoiceNo: "S-1" });
  const invPur = makeVatRecord({ id: "inv-p", direction: "purchases", invoiceNo: "P1", rawInvoiceNo: "P-1" });
  const kraSales = makeVatRecord({ id: "kra-s", source: "kra_excel", direction: "sales", invoiceNo: "S1", rawInvoiceNo: "S-1" });
  const kraPur = makeVatRecord({ id: "kra-p", source: "kra_excel", direction: "purchases", invoiceNo: "P1", rawInvoiceNo: "P-1" });
  const partitioned = partitionNormalizedData([invSales, invPur], [kraSales, kraPur]);
  assert.deepEqual(partitioned.sales.invoices, [invSales]);
  assert.deepEqual(partitioned.purchases.invoices, [invPur]);
  assert.deepEqual(partitioned.sales.kraRecords, [kraSales]);
  assert.deepEqual(partitioned.purchases.kraRecords, [kraPur]);
});

test("toExcelReadyComparisonRows preserves consistent column order", () => {
  const rec = makeVatRecord({ id: "inv-1", cuInvoiceNo: "0112001501", traderInvoiceNo: "SALES-2026-001" });
  const [row] = toExcelReadyComparisonRows([rec]);
  assert.equal(row.direction, "purchases");
  assert.equal(row.sourceFileName, "invoice.pdf");
  assert.equal(row.invoiceNo, "INV1");
  assert.equal(row.cuInvoiceNo, "0112001501");
  assert.equal(row.traderInvoiceNo, "SALES-2026-001");
  assert.equal(row.taxableValue, 10000);
  assert.deepEqual(Object.keys(row), [
    "direction",
    "source",
    "sourceFileName",
    "counterpartyPin",
    "counterpartyName",
    "invoiceNo",
    "rawInvoiceNo",
    "cuInvoiceNo",
    "traderInvoiceNo",
    "invoiceDate",
    "taxableValue",
    "vatRate",
    "vatAmount",
    "totalAmount",
    "docType",
  ]);
});

// --- Stage 2: isolation + bidirectional matching ---

test("sales invoice never matches purchases KRA row even with identical PIN and invoice number", () => {
  const invoice = makeVatRecord({ id: "vat-pdf-iso", direction: "sales", counterpartyPin: "P051234567Z", invoiceNo: "ISO1", rawInvoiceNo: "ISO-1" });
  const kra = makeVatRecord({
    id: "vat-kra-iso",
    source: "kra_excel",
    direction: "purchases",
    counterpartyPin: "P051234567Z",
    invoiceNo: "ISO1",
    rawInvoiceNo: "ISO-1",
  });
  const partitioned = partitionNormalizedData([invoice], [kra]);
  const { summary, classifications } = runBidirectionalKraReconciliation(partitioned, CLIENT_CTX, { hasKraWorkbook: true });
  assert.equal(summary.overall.matchedCount, 0);
  assert.equal(summary.overall.missingInKraCount, 1);
  assert.equal(summary.overall.missingInvoicesInKraCount, 1);
  assert.equal(classifications.filter((c) => c.classification === "matched").length, 0);
  assert.equal(summary.sales.missingInKraCount, 1);
  assert.equal(summary.purchases.missingInvoicesInKraCount, 1);
});

test("cuInvoiceNo cross-matches traderInvoiceNo via the primary join", () => {
  const invoice = makeVatRecord({
    id: "vat-pdf-cu",
    invoiceNo: normalizeInvoiceNumber("INV-100"),
    rawInvoiceNo: "INV-100",
    traderInvoiceNo: "INV-100",
    cuInvoiceNo: "CU-999",
    counterpartyPin: "P051234567Z",
  });
  const kra = makeVatRecord({
    id: "vat-kra-cu",
    source: "kra_excel",
    invoiceNo: normalizeInvoiceNumber("CU-999"),
    rawInvoiceNo: "CU-999",
    cuInvoiceNo: "CU-999",
    counterpartyPin: "P051234567Z",
  });
  const { directionReport, classifications } = matchAndClassifyDirection("purchases", [invoice], [kra], CLIENT_CTX);
  assert.equal(directionReport.matchedCount, 1);
  assert.equal(classifications[0].classification, "matched");
  assert.equal(classifications[0].probable, false);
});

test("probable fallback matches PIN + date + total when Trader vs CU numbers differ", () => {
  const invoice = makeVatRecord({
    id: "vat-pdf-prob",
    counterpartyPin: "P051234567Z",
    invoiceNo: normalizeInvoiceNumber("TRADER-001"),
    rawInvoiceNo: "TRADER-001",
    traderInvoiceNo: "TRADER-001",
    invoiceDate: "2026-10-14",
    taxableValue: 10000,
    vatAmount: 1600,
    totalAmount: 11600,
  });
  const kra = makeVatRecord({
    id: "vat-kra-prob",
    source: "kra_excel",
    counterpartyPin: "P051234567Z",
    invoiceNo: normalizeInvoiceNumber("0222222222"),
    rawInvoiceNo: "0222222222",
    cuInvoiceNo: "0222222222",
    invoiceDate: "2026-10-14",
    taxableValue: 10000,
    vatAmount: 1600,
    totalAmount: 11600,
  });
  const { directionReport, classifications, comparisonIssues } = matchAndClassifyDirection("purchases", [invoice], [kra], CLIENT_CTX);
  assert.equal(directionReport.matchedCount, 1);
  assert.equal(directionReport.probableMatchCount, 1);
  assert.equal(classifications[0].classification, "matched");
  assert.equal(classifications[0].probable, true);
  assert.ok(comparisonIssues.some((i) => i.badge === "PROBABLE"));
});

test("amount mismatch records exact KES variances when PIN and invoice number match", () => {
  const invoice = makeVatRecord({
    id: "vat-pdf-mm",
    counterpartyPin: "P051122334K",
    invoiceNo: normalizeInvoiceNumber("INV-8821"),
    rawInvoiceNo: "INV-8821",
    taxableValue: 100000,
    vatAmount: 16000,
    totalAmount: 116000,
  });
  const kra = makeVatRecord({
    id: "vat-kra-mm",
    source: "kra_excel",
    counterpartyPin: "P051122334K",
    invoiceNo: normalizeInvoiceNumber("INV-8821"),
    rawInvoiceNo: "INV-8821",
    taxableValue: 92500,
    vatAmount: 14800,
    totalAmount: 107300,
  });
  const { directionReport, classifications, comparisonIssues } = matchAndClassifyDirection("purchases", [invoice], [kra], CLIENT_CTX);
  assert.equal(directionReport.amountMismatchCount, 1);
  assert.equal(directionReport.matchedCount, 0);
  assert.equal(classifications[0].classification, "amount_mismatch");
  const mismatchIssue = comparisonIssues.find((i) => i.badge === "MISMATCH");
  assert.ok(mismatchIssue);
  assert.ok((mismatchIssue.varianceAmount ?? 0) > 1);
});

// --- Stage 3: 4-way counts + report copy ---

test("exact 4-way classification: 20 matched, 3 missing in KRA, 1 amount mismatch, 2 missing invoices", () => {
  const invoices: NormalizedVatRecord[] = [];
  const kraRecords: NormalizedVatRecord[] = [];

  for (let i = 0; i < 20; i++) {
    const raw = `INV-${1000 + i}`;
    const norm = normalizeInvoiceNumber(raw);
    invoices.push(
      makeVatRecord({
        id: `vat-pdf-match-${i}`,
        sourceFileId: `vat-pdf-match-${i}`,
        invoiceNo: norm,
        rawInvoiceNo: raw,
        invoiceDate: "2026-10-14",
        taxableValue: 10000,
        vatAmount: 1600,
        totalAmount: 11600,
      })
    );
    kraRecords.push(
      makeVatRecord({
        id: `vat-kra-match-${i}`,
        source: "kra_excel",
        sourceFileId: `vat-kra-match-${i}`,
        invoiceNo: norm,
        rawInvoiceNo: raw,
        invoiceDate: "2026-10-14",
        taxableValue: 10000,
        vatAmount: 1600,
        totalAmount: 11600,
      })
    );
  }

  // Amount mismatch: same PIN + invoice number, different amounts.
  invoices.push(
    makeVatRecord({
      id: "vat-pdf-mismatch",
      sourceFileId: "vat-pdf-mismatch",
      invoiceNo: normalizeInvoiceNumber("INV-MISMATCH"),
      rawInvoiceNo: "INV-MISMATCH",
      invoiceDate: "2026-10-14",
      taxableValue: 10000,
      vatAmount: 1600,
      totalAmount: 11600,
    })
  );
  kraRecords.push(
    makeVatRecord({
      id: "vat-kra-mismatch",
      source: "kra_excel",
      sourceFileId: "vat-kra-mismatch",
      invoiceNo: normalizeInvoiceNumber("INV-MISMATCH"),
      rawInvoiceNo: "INV-MISMATCH",
      invoiceDate: "2026-10-14",
      taxableValue: 10000,
      vatAmount: 1000,
      totalAmount: 11000,
    })
  );

  // Missing in KRA: invoices only, distinct date + total so fallback cannot pair them.
  for (let j = 0; j < 3; j++) {
    const raw = `INV-MISSING-${j}`;
    invoices.push(
      makeVatRecord({
        id: `vat-pdf-missing-${j}`,
        sourceFileId: `vat-pdf-missing-${j}`,
        invoiceNo: normalizeInvoiceNumber(raw),
        rawInvoiceNo: raw,
        invoiceDate: "2026-10-25",
        taxableValue: 99999,
        vatAmount: 16000,
        totalAmount: 115999,
      })
    );
  }

  // Missing in invoices: KRA only, distinct date + total.
  for (let k = 0; k < 2; k++) {
    const raw = `INV-KRAONLY-${k}`;
    kraRecords.push(
      makeVatRecord({
        id: `vat-kra-only-${k}`,
        source: "kra_excel",
        sourceFileId: `vat-kra-only-${k}`,
        invoiceNo: normalizeInvoiceNumber(raw),
        rawInvoiceNo: raw,
        invoiceDate: "2026-10-26",
        taxableValue: 77777,
        vatAmount: 12444,
        totalAmount: 90221,
      })
    );
  }

  assert.equal(invoices.length, 24);
  assert.equal(kraRecords.length, 23);

  const partitioned = partitionNormalizedData(invoices, kraRecords);
  const { summary, classifications } = runBidirectionalKraReconciliation(partitioned, CLIENT_CTX, {
    hasKraWorkbook: true,
  });

  assert.equal(classifications.filter((c) => c.classification === "matched").length, 20);
  assert.equal(classifications.filter((c) => c.classification === "amount_mismatch").length, 1);
  assert.equal(classifications.filter((c) => c.classification === "missing_in_kra").length, 3);
  assert.equal(classifications.filter((c) => c.classification === "missing_in_invoices").length, 2);

  assert.equal(summary.overall.totalInvoices, 24);
  assert.equal(summary.overall.totalKraRecords, 23);
  assert.equal(summary.overall.matchedCount, 20);
  assert.equal(summary.overall.missingInKraCount, 3);
  assert.equal(summary.overall.amountMismatchCount, 1);
  assert.equal(summary.overall.missingInvoicesInKraCount, 2);
  assert.equal(
    summary.overall.summaryText,
    "Matched 20 invoices · 3 missing in KRA · 1 amount mismatch · 2 missing invoices but in KRA."
  );
  assert.equal(summary.purchases.matchedCount, 20);
  assert.equal(summary.sales.matchedCount, 0);
  assert.equal(summary.hasKraWorkbook, true);
});

test("formatDirectionSummaryText handles singular and plural copy", () => {
  assert.equal(
    formatDirectionSummaryText({
      matchedCount: 1,
      missingInKraCount: 1,
      amountMismatchCount: 1,
      missingInvoicesInKraCount: 1,
    }),
    "Matched 1 invoice · 1 missing in KRA · 1 amount mismatch · 1 missing invoice but in KRA."
  );
  assert.equal(
    formatDirectionSummaryText({
      matchedCount: 2,
      missingInKraCount: 0,
      amountMismatchCount: 2,
      missingInvoicesInKraCount: 0,
    }),
    "Matched 2 invoices · 0 missing in KRA · 2 amount mismatches · 0 missing invoices but in KRA."
  );
});

test("buildKraReconciliationSummary totals across directions", () => {
  const classifications = [
    {
      classification: "matched" as const,
      direction: "sales" as const,
      invoice: makeVatRecord({ id: "vat-pdf-s1", direction: "sales" }),
      kraRecord: makeVatRecord({ id: "vat-kra-s1", source: "kra_excel", direction: "sales" }),
    },
    {
      classification: "missing_in_kra" as const,
      direction: "purchases" as const,
      invoice: makeVatRecord({ id: "vat-pdf-p1", direction: "purchases" }),
    },
  ];
  const summary = buildKraReconciliationSummary({
    classifications,
    hasKraWorkbook: true,
    salesInvoices: 1,
    salesKraRecords: 1,
    purchasesInvoices: 1,
    purchasesKraRecords: 0,
  });
  assert.equal(summary.sales.matchedCount, 1);
  assert.equal(summary.purchases.missingInKraCount, 1);
  assert.equal(summary.overall.matchedCount, 1);
  assert.equal(summary.overall.missingInKraCount, 1);
  assert.equal(summary.overall.summaryText, "Matched 1 invoice · 1 missing in KRA · 0 amount mismatches · 0 missing invoices but in KRA.");
});

test("runProjectReconciliationEngine combines validation and KRA summary", () => {
  const salesFile = makePdfFile({ id: "f-sales-valid", name: "Sales_Invoice_SALES-2026-001.pdf", extractionData: salesCanonical });
  const purchaseFile = makePdfFile({ id: "f-purchase-valid", name: "Purchase_Invoice_INV-1049.pdf", extractionData: purchaseCanonicalValid });
  const files = [salesFile, purchaseFile];

  const invoiceRecords = normalizeExtractedInvoices(files, { clientName: CLIENT_NAME });
  assert.equal(invoiceRecords.length, 2);
  const salesRec = invoiceRecords.find((r) => r.direction === "sales")!;
  const purchaseRec = invoiceRecords.find((r) => r.direction === "purchases")!;
  const kraRecords: NormalizedVatRecord[] = [
    {
      ...salesRec,
      id: "vat-kra-sales-1",
      source: "kra_excel",
      sourceFileId: "file-kra",
      sourceFileName: "KRA.xlsx",
    },
    {
      ...purchaseRec,
      id: "vat-kra-purchase-1",
      source: "kra_excel",
      sourceFileId: "file-kra",
      sourceFileName: "KRA.xlsx",
    },
  ];

  const result = runProjectReconciliationEngine({
    files,
    kraRecords,
    clientId: CLIENT_CTX.clientId,
    monthProjectId: CLIENT_CTX.monthProjectId,
    clientName: CLIENT_NAME,
    project: baseProject as any,
    hasKraWorkbook: true,
  });

  assert.equal(result.validationSummary.totalEvaluated, 2);
  assert.equal(result.validationSummary.sales.passed, 1);
  assert.equal(result.validationSummary.purchases.passed, 1);
  assert.equal(result.reconciliationSummary.hasKraWorkbook, true);
  assert.equal(result.reconciliationSummary.overall.matchedCount, 2);
  assert.equal(result.issues.length, 0);
  assert.equal(result.partitionedData.sales.invoices.length, 1);
  assert.equal(result.partitionedData.purchases.invoices.length, 1);
  assert.equal(result.updatedFiles.length, 2);
  assert.ok(result.updatedFiles.every((f) => f.validationStatus === "passed"));
});

test("runProjectReconciliationEngine stays quiet without a KRA workbook", () => {
  const files = [makePdfFile({ id: "f-purchase-valid", name: "Purchase_Invoice_INV-1049.pdf", extractionData: purchaseCanonicalValid })];
  const result = runProjectReconciliationEngine({
    files,
    kraRecords: [],
    clientId: CLIENT_CTX.clientId,
    monthProjectId: CLIENT_CTX.monthProjectId,
    clientName: CLIENT_NAME,
    project: baseProject as any,
    hasKraWorkbook: false,
  });
  assert.equal(result.reconciliationSummary.hasKraWorkbook, false);
  assert.equal(result.reconciliationSummary.overall.matchedCount, 0);
  assert.equal(result.reconciliationSummary.overall.missingInKraCount, 0);
  assert.equal(result.classifications.length, 0);
  assert.equal(result.issues.length, 0);
  assert.equal(result.validationSummary.totalEvaluated, 1);
});

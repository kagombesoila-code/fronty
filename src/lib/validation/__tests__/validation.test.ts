/* eslint-disable @typescript-eslint/no-explicit-any */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  validateSingleInvoice,
  runInvoiceValidationLoop,
  classifyInvoiceKind,
  resolveFilingPeriodAnchorDate,
  mapFailedValidationsToIssues,
} from "../validator";
import { FileItem } from "@/types/file-item";
import { ETIMSInvoiceCanonical } from "@/types/file-item";

function makeFile(overrides: Partial<FileItem> & { extractionData: ETIMSInvoiceCanonical }): FileItem {
  return {
    id: overrides.id ?? `file-${Math.random().toString(36).slice(2, 8)}`,
    clientId: overrides.clientId ?? "client-acme",
    monthProjectId: overrides.monthProjectId ?? "mp-acme-oct-2026",
    name: overrides.name ?? "invoice.pdf",
    category: "invoices" as any,
    sizeBytes: overrides.sizeBytes ?? 100000,
    mimeType: "application/pdf",
    storagePath: "users/test/docs/test.pdf",
    downloadUrl: "#",
    uploadedBy: "tester",
    uploadedAt: new Date().toISOString(),
    extractionStatus: "completed",
    ...overrides,
  } as FileItem;
}

const baseProject = { year: 2026, month: 10, projectTime: "October 2026", periodLabel: "October 2026" };

const salesValidB2B: ETIMSInvoiceCanonical = {
  seller_name: "Acme Logistics LLC",
  seller_pin: "P059998881A",
  buyer_name: "BrightWave Technologies Inc.",
  buyer_pin: "P051999888A",
  trader_invoice_number: "SALES-2026-001",
  cu_serial_number: "KRAMW01202630121",
  cu_invoice_number: "0112001501",
  qr_url: "https://itax.kra.go.ke/KRA-Portal/invoiceVerification?cu=0112001501",
  invoice_date: "2026-10-12",
  total_gross: 58000,
  total_taxable: 50000,
  total_tax: 8000,
  currency: "KES",
  items: [{ description: "Freight", quantity: 1, unit_price: 50000, total_amount: 58000, tax_rate: "16%" }],
  tax_breakdown: [{ tax_rate_label: "16%", taxable_amount: 50000, tax_amount: 8000 }],
  matching_key: "k",
};

const salesValidB2C: ETIMSInvoiceCanonical = {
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
  items: [{ description: "Walk-in", quantity: 1, unit_price: 25000, total_amount: 29000, tax_rate: "16%" }],
  tax_breakdown: [{ tax_rate_label: "16%", taxable_amount: 25000, tax_amount: 4000 }],
  matching_key: "k",
};

const purchaseValid: ETIMSInvoiceCanonical = {
  seller_name: "Acme Industrial Supplies Ltd",
  seller_pin: "P051234567Z",
  buyer_name: "Acme Logistics LLC",
  buyer_pin: "P059998881A",
  trader_invoice_number: "INV-1049",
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

// 1. Valid sales B2B and B2C pass
test("sales_etims B2B and B2C valid invoices pass", () => {
  const fileB2B = makeFile({ name: "Sales_Invoice_SALES-2026-001.pdf", extractionData: salesValidB2B });
  const r1 = validateSingleInvoice(fileB2B, { clientName: "Acme Logistics LLC", project: baseProject });
  assert.equal(r1.status, "passed", `B2B failures: ${r1.failures.map(f=>f.userMessage).join("; ")}`);
  assert.equal(r1.invoiceKind, "sales_etims");

  const fileB2C = makeFile({ name: "Sales_Billing_B2C-009.pdf", extractionData: salesValidB2C });
  const r2 = validateSingleInvoice(fileB2C, { clientName: "Acme Logistics LLC", project: baseProject });
  assert.equal(r2.status, "passed", `B2C failures: ${r2.failures.map(f=>f.userMessage).join("; ")}`);
});

test("sales missing cu_serial_number is caught", () => {
  const data = { ...salesValidB2B, cu_serial_number: null };
  const file = makeFile({ name: "Sales_Invoice.pdf", extractionData: data as any });
  const r = validateSingleInvoice(file, { clientName: "Acme Logistics LLC", project: baseProject });
  assert.equal(r.status, "failed");
  assert.ok(r.failures.some(f => f.field === "cu_serial_number" || f.userMessage.includes("Control Unit serial")));
  assert.ok(r.failures.every(f => !f.userMessage.includes("^[A-Z]")), "no regex leak");
});

test("sales malformed seller_pin is caught", () => {
  const data = { ...salesValidB2B, seller_pin: "P0512345" };
  const file = makeFile({ name: "Sales_Invoice.pdf", extractionData: data as any });
  const r = validateSingleInvoice(file, { clientName: "Acme Logistics LLC", project: baseProject });
  assert.equal(r.status, "failed");
  assert.ok(r.failures.some(f => f.field === "seller_pin" || f.userMessage.includes("11-character")));
});

test("sales B2B missing buyer_name when buyer_pin present is caught", () => {
  const data = { ...salesValidB2B, buyer_name: null };
  const file = makeFile({ name: "Sales_Invoice.pdf", extractionData: data as any });
  const r = validateSingleInvoice(file, { clientName: "Acme Logistics LLC", project: baseProject });
  assert.equal(r.status, "failed");
  assert.ok(r.failures.some(f => f.userMessage.includes("Buyer name is missing for a B2B")));
});

test("sales invalid qr_url is caught", () => {
  const data = { ...salesValidB2B, qr_url: "not-a-url" };
  const file = makeFile({ name: "Sales_Invoice.pdf", extractionData: data as any });
  const r = validateSingleInvoice(file, { clientName: "Acme Logistics LLC", project: baseProject });
  assert.equal(r.status, "failed");
  assert.ok(r.failures.some(f => f.userMessage.includes("QR verification")));
});

test("sales arithmetic discrepancy >1 KES is caught", () => {
  const data = { ...salesValidB2B, total_taxable: 100000, total_tax: 14500, total_gross: 114500, tax_breakdown: [{ tax_rate_label: "16%", taxable_amount: 100000, tax_amount: 14500 }] };
  const file = makeFile({ name: "Sales_Invoice.pdf", extractionData: data as any });
  const r = validateSingleInvoice(file, { clientName: "Acme Logistics LLC", project: baseProject });
  assert.equal(r.status, "failed");
  assert.ok(r.failures.some(f => f.ruleCode === "VAT_ARITHMETIC_MISMATCH" || f.userMessage.includes("VAT amount")));
});

test("sales credit note negative amounts allowed; standard invoice negative flagged", () => {
  // Negative on non-credit-note should fail
  const dataNeg = { ...salesValidB2B, total_taxable: -50000, total_tax: -8000, total_gross: -58000, tax_breakdown: [{ tax_rate_label: "16%", taxable_amount: -50000, tax_amount: -8000 }] };
  const fileNeg = makeFile({ name: "Sales_Invoice.pdf", extractionData: dataNeg as any });
  const rNeg = validateSingleInvoice(fileNeg, { clientName: "Acme Logistics LLC", project: baseProject });
  assert.equal(rNeg.status, "failed");
  assert.ok(rNeg.failures.some(f => f.ruleCode === "NEGATIVE_NON_CREDIT_NOTE"));

  // With credit-note in filename, negative is allowed (still need other fields valid)
  const fileCredit = makeFile({ name: "Credit_Note_CN-001.pdf", extractionData: dataNeg as any });
  const rCredit = validateSingleInvoice(fileCredit, { clientName: "Acme Logistics LLC", project: baseProject });
  // Credit note should not have NEGATIVE failure; may still pass arithmetic if correct (taxable -50000*16% = -8000 OK)
  assert.ok(!rCredit.failures.some(f => f.ruleCode === "NEGATIVE_NON_CREDIT_NOTE"));
});

// 2. Purchase validations
test("purchase valid within 6-month window passes", () => {
  const file = makeFile({ name: "Purchase_Invoice_INV-1049.pdf", extractionData: purchaseValid });
  const r = validateSingleInvoice(file, { clientName: "Acme Logistics LLC", project: baseProject });
  assert.equal(r.status, "passed", `purchase failures: ${r.failures.map(f=>f.userMessage).join("; ")}`);
  assert.equal(r.invoiceKind, "purchase");
});

test("purchase missing buyer_pin is caught (required for input VAT)", () => {
  const data = { ...purchaseValid, buyer_pin: null };
  const file = makeFile({ name: "Purchase_Invoice.pdf", extractionData: data as any });
  const r = validateSingleInvoice(file, { clientName: "Acme Logistics LLC", project: baseProject });
  assert.equal(r.status, "failed");
  assert.ok(r.failures.some(f => f.userMessage.includes("required to claim input VAT") || f.field === "buyer_pin"));
});

test("purchase missing cu_invoice_number is caught", () => {
  const data = { ...purchaseValid, cu_invoice_number: null };
  const file = makeFile({ name: "Purchase_Invoice.pdf", extractionData: data as any });
  const r = validateSingleInvoice(file, { clientName: "Acme Logistics LLC", project: baseProject });
  assert.equal(r.status, "failed");
  assert.ok(r.failures.some(f => f.userMessage.includes("Control Unit")));
});

test("purchase date older than 6 months relative to project period is caught", () => {
  const data = { ...purchaseValid, invoice_date: "2026-03-01" }; // >6 months before Oct 31 2026 (window start 2026-04-30)
  const file = makeFile({ name: "Purchase_Invoice.pdf", extractionData: data as any });
  const r = validateSingleInvoice(file, { clientName: "Acme Logistics LLC", project: baseProject });
  assert.equal(r.status, "failed");
  assert.ok(r.failures.some(f => f.ruleCode === "EXPIRED_INPUT_VAT_WINDOW" || f.userMessage.includes("6-month")));
});

test("purchase future date is caught", () => {
  const future = new Date();
  future.setDate(future.getDate() + 30);
  const iso = future.toISOString().split("T")[0];
  const data = { ...purchaseValid, invoice_date: iso };
  const file = makeFile({ name: "Purchase_Invoice.pdf", extractionData: data as any });
  const r = validateSingleInvoice(file, { clientName: "Acme Logistics LLC", project: baseProject });
  assert.equal(r.status, "failed");
  assert.ok(r.failures.some(f => f.ruleCode === "FUTURE_DATE" || f.userMessage.includes("future")));
});

test("purchase negative amounts on non-credit-note flagged", () => {
  const data = { ...purchaseValid, total_taxable: -100000, total_tax: -16000, total_gross: -116000 };
  const file = makeFile({ name: "Purchase_Invoice.pdf", extractionData: data as any });
  const r = validateSingleInvoice(file, { clientName: "Acme Logistics LLC", project: baseProject });
  assert.equal(r.status, "failed");
  assert.ok(r.failures.some(f => f.ruleCode === "NEGATIVE_NON_CREDIT_NOTE"));
});

test("purchase arithmetic tolerance within ±1 passes, beyond fails", () => {
  const within = { ...purchaseValid, total_taxable: 100000, total_tax: 16000.9, total_gross: 116000.9 };
  const f1 = makeFile({ name: "Purchase_Invoice.pdf", extractionData: within as any });
  const r1 = validateSingleInvoice(f1, { clientName: "Acme Logistics LLC", project: baseProject });
  // 0.9 diff should be within tolerance => not arithmetic failure (but check totals: 100000+16000.9=116000.9 matches)
  assert.ok(!r1.failures.some(f => f.ruleCode === "VAT_ARITHMETIC_MISMATCH" || f.ruleCode === "TOTAL_ARITHMETIC_MISMATCH"));

  const beyond = { ...purchaseValid, total_taxable: 100000, total_tax: 14500, total_gross: 114500 };
  const f2 = makeFile({ name: "Purchase_Invoice2.pdf", extractionData: beyond as any });
  const r2 = validateSingleInvoice(f2, { clientName: "Acme Logistics LLC", project: baseProject });
  assert.ok(r2.failures.some(f => f.ruleCode === "VAT_ARITHMETIC_MISMATCH"));
});

test("cross-invoice duplicate detection flags duplicates", () => {
  const dupData: ETIMSInvoiceCanonical = { ...purchaseValid };
  const f1 = makeFile({ id: "f1", name: "Purchase_INV-1049_a.pdf", extractionData: dupData });
  const f2 = makeFile({ id: "f2", name: "Purchase_INV-1049_b.pdf", extractionData: dupData });
  const { results } = runInvoiceValidationLoop([f1, f2], { clientName: "Acme Logistics LLC", project: baseProject });
  assert.equal(results.length, 2);
  for (const r of results) {
    assert.ok(r.failures.some(f => f.ruleCode === "DUPLICATE_INVOICE" || f.userMessage.includes("Duplicate")), `expected duplicate for ${r.fileId}`);
  }
});

test("non-duplicate different invoice numbers do not flag duplicate", () => {
  const d2 = { ...purchaseValid, trader_invoice_number: "INV-9999", cu_invoice_number: "0119999999" };
  const f1 = makeFile({ id: "f1", name: "Purchase_INV-1049_a.pdf", extractionData: purchaseValid });
  const f2 = makeFile({ id: "f2", name: "Purchase_INV-9999_b.pdf", extractionData: d2 as any });
  const { results } = runInvoiceValidationLoop([f1, f2], { clientName: "Acme Logistics LLC", project: baseProject });
  for (const r of results) {
    assert.ok(!r.failures.some(f => f.ruleCode === "DUPLICATE_INVOICE"));
  }
});

test("classifyInvoiceKind uses client identity and filename fallback", () => {
  const salesFile = makeFile({ name: "whatever.pdf", extractionData: salesValidB2B });
  assert.equal(classifyInvoiceKind(salesFile, { clientName: "Acme Logistics LLC" }), "sales_etims");

  const purchaseFile = makeFile({ name: "whatever.pdf", extractionData: purchaseValid });
  assert.equal(classifyInvoiceKind(purchaseFile, { clientName: "Acme Logistics LLC" }), "purchase");

  const fallbackSales = makeFile({ name: "Customer_Sales_Billing.pdf", extractionData: { seller_name: "X", seller_pin: "P051234567Z", buyer_name: "Y", buyer_pin: "P051222222A" } as any });
  // No client identity, filename sales hint
  assert.equal(classifyInvoiceKind(fallbackSales, {}), "sales_etims");

  const fallbackPurchase = makeFile({ name: "Vendor_Expense.pdf", extractionData: { seller_name: "X", seller_pin: "P051234567Z", buyer_name: "Y", buyer_pin: "P051222222A" } as any });
  assert.equal(classifyInvoiceKind(fallbackPurchase, {}), "purchase");

  const defaultKind = makeFile({ name: "invoice.pdf", extractionData: { seller_name: "X", seller_pin: "P051234567Z", buyer_name: "Y", buyer_pin: "P051222222A" } as any });
  assert.equal(classifyInvoiceKind(defaultKind, {}), "purchase");
});

test("project validation summary builds correct counts and summaryText", () => {
  const file1 = makeFile({ id: "f1", name: "Sales_Invoice_SALES-2026-001.pdf", extractionData: salesValidB2B });
  const file2 = makeFile({ id: "f2", name: "Sales_Invoice_SALES-2026-002.pdf", extractionData: { ...salesValidB2B, trader_invoice_number: "SALES-2026-002", cu_invoice_number: "0112001502", cu_serial_number: null } as any });
  const file3 = makeFile({ id: "f3", name: "Purchase_Invoice_INV-1049.pdf", extractionData: purchaseValid });
  const file4 = makeFile({ id: "f4", name: "Purchase_Supplier_INV-OLD.pdf", extractionData: { ...purchaseValid, trader_invoice_number: "INV-OLD-2025", cu_invoice_number: "0118821004", invoice_date: "2026-03-01" } as any });
  const { summary, results } = runInvoiceValidationLoop([file1, file2, file3, file4], { clientName: "Acme Logistics LLC", project: baseProject });
  assert.equal(summary.totalEvaluated, 4);
  assert.equal(summary.sales.total, 2);
  assert.equal(summary.purchases.total, 2);
  assert.equal(summary.sales.passed, 1);
  assert.equal(summary.sales.failed, 1);
  assert.equal(summary.purchases.passed, 1);
  assert.equal(summary.purchases.failed, 1);
  assert.ok(summary.sales.summaryText.includes("Validated 2 sales eTIMS invoices"));
  assert.ok(summary.sales.summaryText.includes("1 with errors"));
  assert.ok(summary.purchases.summaryText.includes("Validated 2 purchase invoices"));
  assert.equal(results.filter(r => r.status === "passed").length, 2);
});

test("mapFailedValidationsToIssues creates one grouped tile per failed invoice", () => {
  const file = makeFile({ id: "fx", name: "Sales_Invoice_SALES-2026-002.pdf", extractionData: { ...salesValidB2B, cu_serial_number: null, qr_url: "bad", total_tax: 14500 } as any });
  const r = validateSingleInvoice(file, { clientName: "Acme Logistics LLC", project: baseProject });
  assert.equal(r.status, "failed");
  assert.ok(r.failures.length >= 2);
  const issues = mapFailedValidationsToIssues([r], "client-acme", "mp-acme-oct-2026", "user-1");
  assert.equal(issues.length, 1);
  assert.equal(issues[0].badge, "SALES ERROR");
  assert.ok(issues[0].errorMessages && issues[0].errorMessages.length === r.failures.length);
  assert.equal(issues[0].taskType, "validation");
  assert.ok(issues[0].errorMessages!.every(m => !m.includes("^[A-Z]")), "no regex in messages");
  assert.ok(issues[0].errorMessages!.every(m => !m.includes("seller_pin") && !m.includes("cu_serial_number")), "no snake_case keys");
});

test("resolveFilingPeriodAnchorDate falls back to today when no parseable period", () => {
  const anchor = resolveFilingPeriodAnchorDate();
  assert.ok(/^\d{4}-\d{2}-\d{2}$/.test(anchor));
  const anchor2 = resolveFilingPeriodAnchorDate({ year: 2026, month: 10 });
  assert.equal(anchor2, "2026-10-31");
});

test("plain-language messages contain no raw regex or snake_case", () => {
  const file = makeFile({ name: "Sales_Invoice.pdf", extractionData: { ...salesValidB2B, seller_pin: "bad", cu_serial_number: null } as any });
  const r = validateSingleInvoice(file, { clientName: "Acme Logistics LLC", project: baseProject });
  for (const f of r.failures) {
    assert.ok(!f.userMessage.includes("^["), `regex leak: ${f.userMessage}`);
    assert.ok(!f.userMessage.includes("seller_pin") && !f.userMessage.includes("cu_serial_number"), `snake_case leak: ${f.userMessage}`);
    assert.ok(f.userMessage.length > 5);
  }
});

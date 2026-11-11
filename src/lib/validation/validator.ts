/* eslint-disable @typescript-eslint/no-explicit-any */
import { FileItem, ETIMSInvoiceCanonical } from "@/types/file-item";
import { MonthProject } from "@/types/month-project";
import {
  FieldValidationFailure,
  InvoiceValidationResult,
  ProjectValidationSummary,
  InvoiceValidationCategoryStats,
  ValidationInvoiceKind,
} from "@/types/validation";
import { ReconciliationIssue } from "@/types/reconciliation";
import {
  KRA_PIN_PATTERN,
  CURRENCY_PATTERN,
  salesEtimsInvoiceSchema,
  purchaseInvoiceSchema,
  isValidIsoCalendarDate,
  isFutureDate,
  parseProjectPeriodAnchor,
  subtractMonths,
} from "./schemas";
import { getMessageForRule } from "./messages";
import { normalizeInvoiceNumber, normalizeKraPin, normalizeVatRate } from "@/lib/reconciliation/vat-normalizer";

export interface ClassifyContext {
  clientName?: string;
  clientPin?: string;
}

/**
 * Classify a PDF invoice as sales_etims or purchase using
 * client identity (seller vs buyer) and filename hints.
 */
export function classifyInvoiceKind(file: FileItem, context?: ClassifyContext): ValidationInvoiceKind {
  const canonical = ((file.extractionData as ETIMSInvoiceCanonical | undefined) ?? ({} as ETIMSInvoiceCanonical)) as ETIMSInvoiceCanonical;
  const fileNameLower = (file.name || "").toLowerCase();

  const cName = (context?.clientName || "").toLowerCase().trim();
  const cPin = normalizeKraPin(context?.clientPin || "");
  const sellerName = ((canonical.seller_name as string) || "").toLowerCase().trim();
  const buyerName = ((canonical.buyer_name as string) || "").toLowerCase().trim();
  const sellerPin = normalizeKraPin((canonical.seller_pin as string) || "");
  const buyerPin = normalizeKraPin((canonical.buyer_pin as string) || "");

  // Strong identity signals: if seller matches client => we sold it (sales)
  if (cName || cPin) {
    const sellerMatchesClient =
      (cPin && sellerPin && cPin === sellerPin) ||
      (cName && sellerName && (sellerName.includes(cName) || cName.includes(sellerName)));
    const buyerMatchesClient =
      (cPin && buyerPin && cPin === buyerPin) ||
      (cName && buyerName && (buyerName.includes(cName) || cName.includes(buyerName)));

    if (sellerMatchesClient && !buyerMatchesClient) return "sales_etims";
    if (buyerMatchesClient && !sellerMatchesClient) return "purchase";
    // If both match (unusual), fall through to filename
  }

  // Filename fallback
  const salesHints = ["sales", "billing", "output", "customer_invoice", "client_billing", "sales_invoice"];
  const purchaseHints = ["purchase", "vendor", "supplier", "expense", "input", "procurement"];

  const hasSalesHint = salesHints.some((h) => fileNameLower.includes(h));
  const hasPurchaseHint = purchaseHints.some((h) => fileNameLower.includes(h));

  if (hasSalesHint && !hasPurchaseHint) return "sales_etims";
  if (hasPurchaseHint && !hasSalesHint) return "purchase";
  if (hasSalesHint && hasPurchaseHint) {
    // whichever appears first wins; deterministic
    const salesIdx = Math.min(...salesHints.map((h) => fileNameLower.indexOf(h)).filter((i) => i >= 0));
    const purchaseIdx = Math.min(...purchaseHints.map((h) => fileNameLower.indexOf(h)).filter((i) => i >= 0));
    return salesIdx < purchaseIdx ? "sales_etims" : "purchase";
  }

  // Default to purchase per spec (most PDFs default to purchase/input invoices)
  return "purchase";
}

/**
 * Resolve filing period anchor date for 6-month input VAT window.
 * Falls back to today (YYYY-MM-DD) when no parseable period.
 */
export function resolveFilingPeriodAnchorDate(project?: Partial<Pick<MonthProject, "year" | "month" | "projectTime" | "periodLabel">>): string {
  const anchor = parseProjectPeriodAnchor(project as any);
  if (anchor) return anchor;
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/** Derive vat_rate category from canonical payload */
function deriveVatRate(canonical: ETIMSInvoiceCanonical): string | null {
  const rateLabel = canonical.tax_breakdown?.[0]?.tax_rate_label ?? canonical.items?.[0]?.tax_rate ?? undefined;
  const normalized = normalizeVatRate(rateLabel as any, Number(canonical.total_taxable ?? 0), Number(canonical.total_tax ?? 0));
  if (normalized === "unknown") return null;
  return normalized;
}

function inferIsCreditNote(file: FileItem, canonical: ETIMSInvoiceCanonical): boolean {
  const lower = (file.name || "").toLowerCase();
  if (
    lower.includes("credit_note") ||
    lower.includes("credit-note") ||
    lower.includes("credit note") ||
    lower.includes("_cn_") ||
    lower.includes("creditnote")
  ) {
    return true;
  }
  if ((canonical as any)?.is_credit_note) return true;
  // If totals are negative, treat as credit note signal
  const taxable = Number(canonical.total_taxable ?? 0);
  const tax = Number(canonical.total_tax ?? 0);
  const gross = Number(canonical.total_gross ?? 0);
  if (taxable < 0 || tax < 0 || gross < 0) {
    // Only consider credit note if all are negative or gross negative
    // But for validation we treat any negative on non-credit as failure.
    // Here we infer credit_note if file hints or explicit flag; otherwise not.
    // If amounts are negative without credit hint, it's an error — not a credit note.
    return false;
  }
  return false;
}

export interface ValidateSingleOptions {
  clientName?: string;
  clientPin?: string;
  project?: Partial<Pick<MonthProject, "year" | "month" | "projectTime" | "periodLabel">>;
  filingAnchorDate?: string; // ISO YYYY-MM-DD
  vatRateOverride?: string | null;
}

function getExpectedVat(taxable: number, rate: string): number {
  const absTaxable = Math.abs(taxable);
  switch (rate) {
    case "16%": return absTaxable * 0.16 * (taxable < 0 ? -1 : 1);
    case "8%": return absTaxable * 0.08 * (taxable < 0 ? -1 : 1);
    case "0%": return 0;
    case "exempt": return 0;
    default: return 0;
  }
}

/**
 * Build normalized validation input from canonical payload for Zod parsing.
 */
function buildSalesInput(canonical: ETIMSInvoiceCanonical, file: FileItem): Record<string, unknown> {
  const vatRate = deriveVatRate(canonical);
  const isCredit = inferIsCreditNote(file, canonical);
  return {
    seller_name: canonical.seller_name ?? null,
    seller_pin: canonical.seller_pin ? String(canonical.seller_pin).trim().toUpperCase() : null,
    cu_invoice_number: canonical.cu_invoice_number ?? null,
    cu_serial_number: canonical.cu_serial_number ?? null,
    trader_invoice_number: canonical.trader_invoice_number ?? null,
    invoice_date: canonical.invoice_date ? String(canonical.invoice_date).slice(0, 10) : null,
    buyer_pin: canonical.buyer_pin ? String(canonical.buyer_pin).trim().toUpperCase() : null,
    buyer_name: canonical.buyer_name ?? null,
    qr_url: canonical.qr_url ?? null,
    currency: canonical.currency ? String(canonical.currency).trim().toUpperCase() : null,
    vat_rate: vatRate,
    total_taxable: canonical.total_taxable != null ? Number(canonical.total_taxable) : null,
    total_tax: canonical.total_tax != null ? Number(canonical.total_tax) : null,
    total_gross: canonical.total_gross != null ? Number(canonical.total_gross) : null,
    is_credit_note: isCredit,
  };
}

function buildPurchaseInput(canonical: ETIMSInvoiceCanonical, file: FileItem): Record<string, unknown> {
  const vatRate = deriveVatRate(canonical);
  const isCredit = inferIsCreditNote(file, canonical);
  // Purchase invoice_number maps to trader_invoice_number; spec allows trader or cu as invoice_number source,
  // but we keep them distinct: invoice_number = trader_invoice_number, cu_invoice_number = cu_invoice_number
  const trader = canonical.trader_invoice_number ?? null;
  const cu = canonical.cu_invoice_number ?? null;
  // If trader missing but cu present, we still want invoice_number missing to be flagged,
  // unless cu can satisfy both? Spec says invoice_number is required, cu is required.
  // We keep strict: invoice_number requires trader_invoice_number.
  return {
    seller_name: canonical.seller_name ?? null,
    seller_pin: canonical.seller_pin ? String(canonical.seller_pin).trim().toUpperCase() : null,
    buyer_name: canonical.buyer_name ?? null,
    buyer_pin: canonical.buyer_pin ? String(canonical.buyer_pin).trim().toUpperCase() : null,
    invoice_number: trader,
    cu_invoice_number: cu,
    invoice_date: canonical.invoice_date ? String(canonical.invoice_date).slice(0, 10) : null,
    currency: canonical.currency ? String(canonical.currency).trim().toUpperCase() : null,
    vat_rate: vatRate,
    total_taxable: canonical.total_taxable != null ? Number(canonical.total_taxable) : null,
    total_tax: canonical.total_tax != null ? Number(canonical.total_tax) : null,
    total_gross: canonical.total_gross != null ? Number(canonical.total_gross) : null,
    is_credit_note: isCredit,
  };
}

/**
 * Validate a single invoice. Pure, no mutation of extractionData.
 */
export function validateSingleInvoice(file: FileItem, options?: ValidateSingleOptions): InvoiceValidationResult {
  const canonical = ((file.extractionData as ETIMSInvoiceCanonical | undefined) ?? ({} as ETIMSInvoiceCanonical)) as ETIMSInvoiceCanonical;
  const kind = classifyInvoiceKind(file, { clientName: options?.clientName, clientPin: options?.clientPin });
  const anchorDate = options?.filingAnchorDate ?? resolveFilingPeriodAnchorDate(options?.project);
  const validatedAt = new Date().toISOString();
  const isCredit = inferIsCreditNote(file, canonical);

  const failures: FieldValidationFailure[] = [];

  const pushFailure = (field: string, expectedType: FieldValidationFailure["expectedType"], ruleCode: string, userMessage: string, label: string) => {
    failures.push({ field, label, expectedType, ruleCode, userMessage });
  };

  // Use Zod for base type/format validation
  const isSales = kind === "sales_etims";
  const input = isSales ? buildSalesInput(canonical, file) : buildPurchaseInput(canonical, file);
  const schema = isSales ? salesEtimsInvoiceSchema : purchaseInvoiceSchema;
  const zodResult = schema.safeParse(input);

  if (!zodResult.success) {
    for (const issue of zodResult.error.issues) {
      const path = issue.path.join(".");
      // Map Zod issue to rule code
      let ruleCode = "MISSING_FIELD";
      const field = path || "unknown";
      let expectedType: FieldValidationFailure["expectedType"] = "string";
      let label = field;

      // Determine field-specific mapping
      if (path === "seller_pin" || path === "buyer_pin") {
        expectedType = "kra_pin";
        if (input[path as any] == null || String(input[path as any] || "").trim() === "") {
          ruleCode = "MISSING_FIELD";
        } else if (!(KRA_PIN_PATTERN.test(String(input[path as any] || "")))) {
          ruleCode = "INVALID_KRA_PIN";
        }
      } else if (path === "currency") {
        expectedType = "currency_code";
        if (input[path] == null) ruleCode = "MISSING_FIELD";
        else if (!CURRENCY_PATTERN.test(String(input[path]))) ruleCode = "INVALID_CURRENCY";
      } else if (path === "vat_rate") {
        expectedType = "vat_rate";
        if (input[path] == null) ruleCode = "MISSING_FIELD";
        else ruleCode = "INVALID_VAT_RATE";
      } else if (path === "invoice_date") {
        expectedType = "iso_date";
        if (input[path] == null) ruleCode = "INVALID_DATE";
        else if (!isValidIsoCalendarDate(String(input[path]))) ruleCode = "INVALID_DATE";
        else {
          // will be handled as future/expired below if valid format
          ruleCode = "INVALID_DATE";
        }
      } else if (path === "qr_url") {
        expectedType = "url";
        ruleCode = "INVALID_QR_URL";
      } else if (path === "total_taxable" || path === "total_tax" || path === "total_gross") {
        expectedType = "number";
        ruleCode = "MISSING_FIELD";
      } else if (path === "buyer_name") {
        expectedType = "string";
        ruleCode = "MISSING_FIELD";
      } else if (path === "buyer_pin" && !isSales) {
        expectedType = "kra_pin";
        ruleCode = "MISSING_FIELD";
      }

      // Label fallback
      const labels: Record<string, string> = {
        seller_name: "Seller Name",
        seller_pin: "Seller KRA PIN",
        cu_invoice_number: "CU Invoice Number",
        cu_serial_number: "CU Serial Number",
        trader_invoice_number: "Trader Invoice Number",
        invoice_number: "Supplier Invoice No.",
        invoice_date: "Invoice Date",
        buyer_pin: "Buyer KRA PIN",
        buyer_name: "Buyer Name",
        qr_url: "QR Verification URL",
        currency: "Currency",
        vat_rate: "VAT Rate",
        total_taxable: "Taxable Amount",
        total_tax: "VAT Amount",
        total_gross: "Gross Amount",
      };
      label = labels[field] || field;

      // If Zod already flagged currency/vat etc, we still add with mapped rule
      // To avoid duplicate failures for same field+rule, we will deduplicate later,
      // but currently push.
      const msg = getMessageForRule(kind, ruleCode, { field, vat: Number(input.total_tax ?? 0), gross: Number(input.total_gross ?? 0), rate: String(input.vat_rate || ""), expected: 0 });
      // Avoid pushing duplicate MISSING for same field if we will handle calendar manually?
      // We will handle some manual checks below that may duplicate; we deduplicate by checking existing failures length?
      // For now, push but we will dedup by field+ruleCode later.
      // Special: For invoice_date, if Zod failed due to format, we should record INVALID_DATE once.
      // For other fields, Zod failure is sufficient.
      if (!failures.some((f) => f.field === field && f.ruleCode === ruleCode)) {
        pushFailure(field, expectedType, ruleCode, msg, label);
      }
    }
  }

  // Normalize inputs for additional checks
  const buyerPinRaw = String(canonical.buyer_pin || "").trim().toUpperCase();
  const invoiceDateRaw = canonical.invoice_date ? String(canonical.invoice_date).slice(0, 10) : null;
  const currencyRaw = canonical.currency ? String(canonical.currency).trim().toUpperCase() : null;
  const vatRateRaw = deriveVatRate(canonical);
  const taxable = canonical.total_taxable != null ? Number(canonical.total_taxable) : NaN;
  const tax = canonical.total_tax != null ? Number(canonical.total_tax) : NaN;
  const gross = canonical.total_gross != null ? Number(canonical.total_gross) : NaN;

  // Manual additional checks that Zod may have missed due to normalization edge cases
  // Ensure we catch missing fields that Zod didn't because input was null but schema expects string?
  // Zod already covers missing, but ensure we have failures for truly missing fields that might have been coerced?
  // For sales: check seller_name, seller_pin, cu numbers, trader, date, currency, vat, totals
  // For purchase: similar

  const hasFailure = (field: string, ruleCode: string) => failures.some((f) => f.field === field && f.ruleCode === ruleCode);

  // ---- Sales-specific conditional checks ----
  if (isSales) {
    // buyer_pin: if present but invalid (Zod would have caught, but double-check)
    if (buyerPinRaw) {
      if (!KRA_PIN_PATTERN.test(buyerPinRaw) && !hasFailure("buyer_pin", "INVALID_KRA_PIN") && !hasFailure("buyer_pin", "MISSING_FIELD")) {
        pushFailure("buyer_pin", "kra_pin", "INVALID_KRA_PIN", getMessageForRule(kind, "INVALID_KRA_PIN", { field: "buyer_pin" }), "Buyer KRA PIN");
      }
      // buyer_name required when buyer_pin present
      const buyerNameRaw = String(canonical.buyer_name || "").trim();
      if (!buyerNameRaw || buyerNameRaw === "") {
        if (!hasFailure("buyer_name", "MISSING_BUYER_NAME_B2B")) {
          pushFailure("buyer_name", "string", "MISSING_BUYER_NAME_B2B", getMessageForRule(kind, "MISSING_BUYER_NAME_B2B"), "Buyer Name");
        }
      }
    }
    // qr_url validation if present
    const qrRaw = canonical.qr_url ? String(canonical.qr_url).trim() : null;
    if (qrRaw) {
      try {
        const u = new URL(qrRaw);
        if (!u.protocol.startsWith("http")) throw new Error("invalid protocol");
      } catch {
        if (!hasFailure("qr_url", "INVALID_QR_URL")) {
          pushFailure("qr_url", "url", "INVALID_QR_URL", getMessageForRule(kind, "INVALID_QR_URL"), "QR Verification URL");
        }
      }
    }
  } else {
    // Purchase: buyer_pin is strictly required (Zod covers, but ensure message is purchase-specific)
    // If missing, ensure we have fallback (Zod already did MISSING_FIELD)
  }

  // ---- Date checks ----
  if (invoiceDateRaw) {
    if (!isValidIsoCalendarDate(invoiceDateRaw)) {
      if (!hasFailure("invoice_date", "INVALID_DATE")) {
        pushFailure("invoice_date", "iso_date", "INVALID_DATE", getMessageForRule(kind, "INVALID_DATE"), "Invoice Date");
      }
    } else {
      if (isFutureDate(invoiceDateRaw)) {
        if (!hasFailure("invoice_date", "FUTURE_DATE")) {
          pushFailure("invoice_date", "iso_date", "FUTURE_DATE", getMessageForRule(kind, "FUTURE_DATE"), "Invoice Date");
        }
      }
      if (!isSales) {
        // Check 6-month window
        const windowStart = subtractMonths(anchorDate, 6);
        if (invoiceDateRaw < windowStart) {
          if (!hasFailure("invoice_date", "EXPIRED_INPUT_VAT_WINDOW")) {
            pushFailure("invoice_date", "iso_date", "EXPIRED_INPUT_VAT_WINDOW", getMessageForRule(kind, "EXPIRED_INPUT_VAT_WINDOW"), "Invoice Date");
          }
        }
      }
    }
  } else {
    if (!hasFailure("invoice_date", "INVALID_DATE") && !hasFailure("invoice_date", "MISSING_FIELD")) {
      pushFailure("invoice_date", "iso_date", "INVALID_DATE", getMessageForRule(kind, "INVALID_DATE"), "Invoice Date");
    }
  }

  // ---- Currency check (extra) ----
  if (!currencyRaw || !CURRENCY_PATTERN.test(currencyRaw)) {
    if (!hasFailure("currency", "MISSING_FIELD") && !hasFailure("currency", "INVALID_CURRENCY")) {
      // Zod may have not caught if currency was null but schema expects string? It should.
      // Ensure we have failure
      const rule = !currencyRaw ? "MISSING_FIELD" : "INVALID_CURRENCY";
      pushFailure("currency", "currency_code", rule, getMessageForRule(kind, rule === "MISSING_FIELD" ? "MISSING_FIELD" : "INVALID_CURRENCY", { field: "currency" }), "Currency");
    }
  }

  // ---- VAT rate check (extra) ----
  if (!vatRateRaw) {
    if (!hasFailure("vat_rate", "INVALID_VAT_RATE") && !hasFailure("vat_rate", "MISSING_FIELD")) {
      pushFailure("vat_rate", "vat_rate", "INVALID_VAT_RATE", getMessageForRule(kind, "INVALID_VAT_RATE"), "VAT Rate");
    }
  }

  // ---- Amounts & arithmetic ----
  const amountsValid = Number.isFinite(taxable) && Number.isFinite(tax) && Number.isFinite(gross);
  if (!amountsValid) {
    // Zod already flagged missing/invalid numbers
    // But ensure taxable missing flagged
    if (!Number.isFinite(taxable) && !hasFailure("total_taxable", "MISSING_FIELD")) {
      pushFailure("total_taxable", "number", "MISSING_FIELD", getMessageForRule(kind, "MISSING_FIELD", { field: "total_taxable" }), "Taxable Amount");
    }
    if (!Number.isFinite(tax) && !hasFailure("total_tax", "MISSING_FIELD")) {
      pushFailure("total_tax", "number", "MISSING_FIELD", getMessageForRule(kind, "MISSING_FIELD", { field: "total_tax" }), "VAT Amount");
    }
    if (!Number.isFinite(gross) && !hasFailure("total_gross", "MISSING_FIELD")) {
      pushFailure("total_gross", "number", "MISSING_FIELD", getMessageForRule(kind, "MISSING_FIELD", { field: "total_gross" }), "Gross Amount");
    }
  } else {
    // Negative sign rule
    if (!isCredit && (taxable < 0 || tax < 0 || gross < 0)) {
      if (!hasFailure("total_taxable", "NEGATIVE_NON_CREDIT_NOTE")) {
        pushFailure("total_taxable", "number", "NEGATIVE_NON_CREDIT_NOTE", getMessageForRule(kind, "NEGATIVE_NON_CREDIT_NOTE"), "Taxable Amount");
      }
      // Also flag total_tax / total_gross? Spec says one failure per rule? We'll create one grouped per invoice.
      // But to avoid duplicate tiles, we keep single NEGATIVE failure.
      // We'll not duplicate per amount field.
    }

    // Arithmetic checks only if vatRate is known
    if (vatRateRaw) {
      const expectedVat = getExpectedVat(taxable, vatRateRaw);
      const vatDiff = Math.abs(tax - expectedVat);
      if (vatDiff > 1.0) {
        if (!hasFailure("total_tax", "VAT_ARITHMETIC_MISMATCH")) {
          pushFailure(
            "total_tax",
            "number",
            "VAT_ARITHMETIC_MISMATCH",
            getMessageForRule(kind, "VAT_ARITHMETIC_MISMATCH", { vat: tax, rate: vatRateRaw, expected: expectedVat }),
            "VAT Amount"
          );
        }
      }

      const expectedGross = taxable + tax;
      const grossDiff = Math.abs(gross - expectedGross);
      if (grossDiff > 1.0) {
        if (!hasFailure("total_gross", "TOTAL_ARITHMETIC_MISMATCH")) {
          pushFailure(
            "total_gross",
            "number",
            "TOTAL_ARITHMETIC_MISMATCH",
            getMessageForRule(kind, "TOTAL_ARITHMETIC_MISMATCH", { gross, expected: expectedGross }),
            "Gross Amount"
          );
        }
      }
    }
  }

  // Deduplicate failures by field+ruleCode (keep first)
  const seen = new Set<string>();
  const deduped = failures.filter((f) => {
    const k = `${f.field}:${f.ruleCode}:${f.userMessage}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });

  const status = deduped.length === 0 ? "passed" : "failed";

  // Counterparty & invoice number for result
  const invoiceNumber =
    String(canonical.trader_invoice_number || canonical.cu_invoice_number || "").trim() || file.name.replace(/\.[^/.]+$/, "");
  const counterpartyName = isSales
    ? String(canonical.buyer_name || canonical.seller_name || "Unknown")
    : String(canonical.seller_name || "Unknown");
  const counterpartyPin = isSales
    ? String(canonical.buyer_pin || canonical.seller_pin || "").trim().toUpperCase()
    : String(canonical.seller_pin || "").trim().toUpperCase();

  const summaryMessage =
    status === "passed"
      ? "Passed all checks."
      : deduped.length === 1
      ? deduped[0].userMessage
      : `${deduped.length} issues found.`;

  return {
    fileId: file.id,
    fileName: file.name,
    invoiceNumber,
    counterpartyName,
    counterpartyPin,
    invoiceKind: kind,
    status,
    summaryMessage,
    failures: deduped,
    validatedAt,
  };
}

export interface RunValidationLoopOptions extends ValidateSingleOptions {
  onFileUpdated?: (file: FileItem) => void;
}

/**
 * Sequential per-invoice validation loop.
 * Evaluates every extracted PDF (extractionStatus === "completed") one by one,
 * applies cross-file duplicate detection, and returns summary.
 * Does NOT mutate input files' extractionData.
 */
export function runInvoiceValidationLoop(files: FileItem[], options?: RunValidationLoopOptions): {
  results: InvoiceValidationResult[];
  summary: ProjectValidationSummary;
  updatedFiles: FileItem[];
} {
  const extractedPdfs = files.filter((f) => f.extractionStatus === "completed" && f.extractionData);
  const anchorDate = options?.filingAnchorDate ?? resolveFilingPeriodAnchorDate(options?.project);

  // First pass: validate single
  const rawResults: InvoiceValidationResult[] = extractedPdfs.map((f) =>
    validateSingleInvoice(f, { ...options, filingAnchorDate: anchorDate })
  );

  // Duplicate detection: direction + counterpartyPin + normalizedInvoiceNo
  const duplicateMap = new Map<string, { file: FileItem; result: InvoiceValidationResult }[]>();
  for (let i = 0; i < extractedPdfs.length; i++) {
    const f = extractedPdfs[i];
    const res = rawResults[i];
    const canonical = ((f.extractionData as ETIMSInvoiceCanonical) || ({} as ETIMSInvoiceCanonical)) as ETIMSInvoiceCanonical;
    const direction = res.invoiceKind === "sales_etims" ? "sales" : "purchases";
    const counterpartyPin = normalizeKraPin(res.counterpartyPin || String(canonical.seller_pin || canonical.buyer_pin || ""));
    const rawInvoiceNo = String(canonical.trader_invoice_number || canonical.cu_invoice_number || f.name.replace(/\.[^/.]+$/, "") || "");
    const invoiceNo = normalizeInvoiceNumber(rawInvoiceNo);
    const key = `${direction}:${counterpartyPin}:${invoiceNo}`;
    if (!duplicateMap.has(key)) duplicateMap.set(key, []);
    duplicateMap.get(key)!.push({ file: f, result: res });
  }

  // Second pass: augment failures with duplicate messages
  const finalResults: InvoiceValidationResult[] = rawResults.map((res, idx) => {
    const f = extractedPdfs[idx];
    const canonical = ((f.extractionData as ETIMSInvoiceCanonical) || ({} as ETIMSInvoiceCanonical)) as ETIMSInvoiceCanonical;
    const direction = res.invoiceKind === "sales_etims" ? "sales" : "purchases";
    const counterpartyPin = normalizeKraPin(res.counterpartyPin || String(canonical.seller_pin || canonical.buyer_pin || ""));
    const rawInvoiceNo = String(canonical.trader_invoice_number || canonical.cu_invoice_number || f.name.replace(/\.[^/.]+$/, "") || "");
    const invoiceNo = normalizeInvoiceNumber(rawInvoiceNo);
    const key = `${direction}:${counterpartyPin}:${invoiceNo}`;
    const group = duplicateMap.get(key) || [];
    if (group.length > 1) {
      const otherFiles = group
        .filter((g) => g.file.id !== f.id)
        .map((g) => g.file.name)
        .join(", ");
      const rawDisplay = String(canonical.trader_invoice_number || canonical.cu_invoice_number || rawInvoiceNo);
      const msg = getMessageForRule(res.invoiceKind, "DUPLICATE_INVOICE", {
        field: "invoice_number",
        invoiceNo: rawDisplay,
        pin: counterpartyPin || "unknown",
        otherFiles,
        directionLabel: direction,
      });
      // Avoid duplicate duplicate failures
      if (!res.failures.some((x) => x.ruleCode === "DUPLICATE_INVOICE")) {
        const newFailures = [
          ...res.failures,
          {
            field: "invoice_number",
            label: "Supplier Invoice No.",
            expectedType: "string" as const,
            ruleCode: "DUPLICATE_INVOICE",
            userMessage: msg,
          },
        ];
        const newStatus = "failed" as const;
        const newSummary =
          res.failures.length === 0 ? msg : `${newFailures.length} issues found.`;
        return {
          ...res,
          status: newStatus,
          summaryMessage: newSummary,
          failures: newFailures,
          validatedAt: new Date().toISOString(),
        };
      }
    }
    return res;
  });

  // Build updated files with validation fields (new objects, not mutating extractionData)
  const updatedFiles: FileItem[] = files.map((f) => {
    const result = finalResults.find((r) => r.fileId === f.id);
    if (!result) {
      // No validation for non-extracted files
      return f;
    }
    return {
      ...f,
      validationStatus: result.status,
      validationResult: result,
      validatedAt: result.validatedAt,
    };
  });

  const summary = buildProjectValidationSummary(finalResults);
  return { results: finalResults, summary, updatedFiles };
}

export function buildProjectValidationSummary(results: InvoiceValidationResult[]): ProjectValidationSummary {
  const sales = results.filter((r) => r.invoiceKind === "sales_etims");
  const purchases = results.filter((r) => r.invoiceKind === "purchase");

  const salesPassed = sales.filter((r) => r.status === "passed").length;
  const salesFailed = sales.filter((r) => r.status === "failed").length;
  const purchasesPassed = purchases.filter((r) => r.status === "passed").length;
  const purchasesFailed = purchases.filter((r) => r.status === "failed").length;

  const salesSummary = buildCategoryStats(sales.length, salesPassed, salesFailed, "sales eTIMS");
  const purchasesSummary = buildCategoryStats(purchases.length, purchasesPassed, purchasesFailed, "purchase");

  return {
    totalEvaluated: results.length,
    sales: salesSummary,
    purchases: purchasesSummary,
    passedInvoices: results.filter((r) => r.status === "passed"),
    failedInvoices: results.filter((r) => r.status === "failed"),
  };
}

function buildCategoryStats(total: number, passed: number, failed: number, label: string): InvoiceValidationCategoryStats {
  let summaryText: string;
  if (total === 0) {
    summaryText = `No ${label} invoices validated`;
  } else if (failed === 0) {
    summaryText = `Validated ${total} ${label} invoice${total === 1 ? "" : "s"} · All passed`;
  } else {
    summaryText = `Validated ${total} ${label} invoice${total === 1 ? "" : "s"} · ${failed} with errors`;
  }
  // Spec examples: "Validated 30 sales eTIMS invoices · 1 with errors" and "Validated 18 purchase invoices · All passed"
  // Adjust label to match expected: sales eTIMS vs purchase
  if (label === "sales eTIMS") {
    if (total === 0) summaryText = "No sales eTIMS invoices validated";
    else if (failed === 0) summaryText = `Validated ${total} sales eTIMS invoice${total === 1 ? "" : "s"} · All passed`;
    else summaryText = `Validated ${total} sales eTIMS invoice${total === 1 ? "" : "s"} · ${failed} with errors`;
  } else {
    if (total === 0) summaryText = "No purchase invoices validated";
    else if (failed === 0) summaryText = `Validated ${total} purchase invoice${total === 1 ? "" : "s"} · All passed`;
    else summaryText = `Validated ${total} purchase invoice${total === 1 ? "" : "s"} · ${failed} with errors`;
  }
  return { total, passed, failed, summaryText };
}

/**
 * Convert failed validation results into grouped ReconciliationIssues (ONE per failed invoice).
 */
export function mapFailedValidationsToIssues(
  failedInvoices: InvoiceValidationResult[],
  clientId: string,
  monthProjectId: string,
  userId?: string
): ReconciliationIssue[] {
  return failedInvoices.map((res) => {
    const isSales = res.invoiceKind === "sales_etims";
    const badge = isSales ? "SALES ERROR" : "PURCHASE ERROR";
    const direction = isSales ? "sales" : "purchases";
    const errorMessages = res.failures.map((f) => f.userMessage);
    // Title: invoice number + counterparty
    const title = `${res.invoiceNumber} · ${res.counterpartyName} (${res.counterpartyPin || "NO PIN"})`;
    const description = res.summaryMessage || errorMessages[0] || "Validation failed.";
    // Use fileId to link
    const issueId = `issue-validation-${res.fileId}`;
    return {
      id: issueId,
      userId,
      clientId,
      monthProjectId,
      taskType: "validation" as const,
      direction,
      status: "open" as const,
      badge,
      title,
      description,
      ruleCode: "VALIDATION_FAILED",
      invoiceFileId: res.fileId,
      invoiceFileName: res.fileName,
      errorMessages,
      createdAt: new Date().toISOString(),
    };
  });
}

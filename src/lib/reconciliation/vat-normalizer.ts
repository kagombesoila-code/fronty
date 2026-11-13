import { FileItem, ETIMSInvoiceCanonical } from "@/types/file-item";
import {
  NormalizedVatRecord,
  PartitionedNormalizedData,
  VatDirection,
  VatDocType,
  VatRateCategory,
} from "@/types/reconciliation";

/**
 * Normalizes a KRA PIN: converts to uppercase, strips hyphens, spaces, and punctuation.
 */
export function normalizeKraPin(pin?: string | null): string {
  if (!pin) return "";
  return pin.toUpperCase().replace(/[\s\-_/\\#.]/g, "").trim();
}

/**
 * Normalizes an invoice number for comparison:
 * - Uppercased
 * - Punctuation and spaces removed (dashes, slashes, spaces, hashes)
 * - Leading zeros stripped on purely numeric strings or numeric segments
 */
export function normalizeInvoiceNumber(invNo?: string | null): string {
  if (!invNo) return "";
  const cleaned = String(invNo)
    .toUpperCase()
    .replace(/[\s\-_/\\#.]/g, "")
    .trim();

  if (/^\d+$/.test(cleaned)) {
    return cleaned.replace(/^0+/, "") || "0";
  }

  // Strip leading zeros on numeric suffix (e.g. INV001049 -> INV1049)
  return cleaned.replace(/([A-Z]+)0+(\d+)/g, "$1$2");
}

/**
 * Normalizes a date input (string, Excel serial number, or Date) to ISO `YYYY-MM-DD`.
 */
export function normalizeIsoDate(dateInput?: string | number | Date | null): string {
  if (dateInput === null || dateInput === undefined || dateInput === "") {
    return "";
  }

  if (dateInput instanceof Date) {
    if (isNaN(dateInput.getTime())) return "";
    return dateInput.toISOString().split("T")[0];
  }

  if (typeof dateInput === "number") {
    // Excel serial date number (typically between 20000 and 70000)
    if (dateInput > 20000 && dateInput < 80000) {
      const utcDays = Math.floor(dateInput - 25569);
      const utcValue = utcDays * 86400 * 1000;
      const dateInfo = new Date(utcValue);
      if (!isNaN(dateInfo.getTime())) {
        return dateInfo.toISOString().split("T")[0];
      }
    }
    return "";
  }

  const str = String(dateInput).trim();
  if (!str) return "";

  // If already YYYY-MM-DD
  if (/^\d{4}-\d{2}-\d{2}/.test(str)) {
    return str.slice(0, 10);
  }

  // DD/MM/YYYY or DD-MM-YYYY
  const dmyMatch = str.match(/^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{4})$/);
  if (dmyMatch) {
    const [, d, m, y] = dmyMatch;
    return `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;
  }

  // YYYY/MM/DD
  const ymdMatch = str.match(/^(\d{4})[/\-.](\d{1,2})[/\-.](\d{1,2})$/);
  if (ymdMatch) {
    const [, y, m, d] = ymdMatch;
    return `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;
  }

  const parsed = new Date(str);
  if (!isNaN(parsed.getTime())) {
    return parsed.toISOString().split("T")[0];
  }

  return "";
}

/**
 * Normalizes VAT tax rate into canonical categories:
 * "16%" | "8%" | "0%" | "exempt" | "unknown"
 */
export function normalizeVatRate(
  rateInput?: unknown,
  taxable?: number,
  vat?: number
): VatRateCategory {
  if (rateInput !== null && rateInput !== undefined && rateInput !== "") {
    const rateStr = String(rateInput).toLowerCase().trim();

    if (rateStr.includes("16") || rateStr === "0.16") return "16%";
    if (rateStr.includes("8") || rateStr === "0.08") return "8%";
    if (
      rateStr.includes("zero") ||
      rateStr === "0" ||
      rateStr === "0%" ||
      rateStr === "0.00"
    ) {
      return "0%";
    }
    if (rateStr.includes("exempt") || rateStr === "ex" || rateStr === "e") {
      return "exempt";
    }
  }

  if (typeof taxable === "number" && typeof vat === "number" && taxable !== 0) {
    const ratio = Math.abs(vat / taxable);
    if (Math.abs(ratio - 0.16) < 0.02) return "16%";
    if (Math.abs(ratio - 0.08) < 0.02) return "8%";
    if (Math.abs(vat) < 0.01) return "0%";
  }

  return "unknown";
}

/**
 * Resolve Sales vs. Purchases direction aligned with the Invoice Validation
 * Engine's `classifyInvoiceKind` semantics: client identity (seller/buyer
 * name & normalized PIN) wins first, filename hints act as fallback.
 * Kept in this module (no import of `validation/validator`) to avoid a
 * circular dependency — `validation/validator.ts` already imports the
 * normalizers in this file.
 */
export function resolveVatDirection(
  file: FileItem,
  canonical: ETIMSInvoiceCanonical,
  options?: { clientName?: string; clientPin?: string }
): VatDirection {
  const fileNameLower = (file.name || "").toLowerCase();
  const cName = (options?.clientName || "").toLowerCase().trim();
  const cPin = normalizeKraPin(options?.clientPin || "");
  const sellerName = ((canonical.seller_name as string) || "").toLowerCase().trim();
  const buyerName = ((canonical.buyer_name as string) || "").toLowerCase().trim();
  const sellerPin = normalizeKraPin((canonical.seller_pin as string) || "");
  const buyerPin = normalizeKraPin((canonical.buyer_pin as string) || "");

  // Identity first: seller matches client => sales, buyer matches client => purchases.
  if (cName || cPin) {
    const sellerMatchesClient =
      (cPin !== "" && sellerPin !== "" && cPin === sellerPin) ||
      (cName !== "" && sellerName !== "" && (sellerName.includes(cName) || cName.includes(sellerName)));
    const buyerMatchesClient =
      (cPin !== "" && buyerPin !== "" && cPin === buyerPin) ||
      (cName !== "" && buyerName !== "" && (buyerName.includes(cName) || cName.includes(buyerName)));
    if (sellerMatchesClient && !buyerMatchesClient) return "sales";
    if (buyerMatchesClient && !sellerMatchesClient) return "purchases";
  }

  const salesHints = ["sale", "billing", "output", "customer_invoice", "client_billing", "sales_invoice"];
  const purchaseHints = ["purchase", "vendor", "supplier", "expense", "input", "procurement"];
  const hasSalesHint = salesHints.some((h) => fileNameLower.includes(h));
  const hasPurchaseHint = purchaseHints.some((h) => fileNameLower.includes(h));
  if (hasSalesHint && !hasPurchaseHint) return "sales";
  if (hasPurchaseHint && !hasSalesHint) return "purchases";
  if (hasSalesHint && hasPurchaseHint) {
    const salesIdx = Math.min(...salesHints.map((h) => fileNameLower.indexOf(h)).filter((i) => i >= 0));
    const purchaseIdx = Math.min(...purchaseHints.map((h) => fileNameLower.indexOf(h)).filter((i) => i >= 0));
    return salesIdx < purchaseIdx ? "sales" : "purchases";
  }
  return "purchases";
}

/**
 * Maps an extracted PDF FileItem (holding ETIMSInvoiceCanonical in extractionData)
 * into a NormalizedVatRecord.
 */
export function mapExtractedPdfToVatRecord(
  file: FileItem,
  clientName?: string,
  clientPin?: string
): NormalizedVatRecord | null {
  if (!file.extractionData) return null;

  const canonical = file.extractionData as ETIMSInvoiceCanonical;
  const fileNameLower = file.name.toLowerCase();

  const direction: VatDirection = resolveVatDirection(file, canonical, {
    clientName,
    clientPin,
  });

  // Detect credit note
  const isCreditNote =
    fileNameLower.includes("credit_note") ||
    fileNameLower.includes("credit-note") ||
    fileNameLower.includes("credit note") ||
    fileNameLower.includes("_cn_") ||
    Boolean(canonical.is_credit_note);

  const docType: VatDocType = isCreditNote ? "credit_note" : "invoice";

  // Counterparty resolution
  const counterpartyPin =
    direction === "purchases"
      ? canonical.seller_pin || ""
      : canonical.buyer_pin || "";
  const counterpartyName =
    direction === "purchases"
      ? canonical.seller_name || ""
      : canonical.buyer_name || "";

  // Amounts
  let taxable = Number(canonical.total_taxable ?? 0);
  let vat = Number(canonical.total_tax ?? 0);
  let total = Number(canonical.total_gross ?? 0);

  if (total === 0 && (taxable !== 0 || vat !== 0)) {
    total = taxable + vat;
  }
  if (taxable === 0 && total !== 0 && vat !== 0) {
    taxable = total - vat;
  }

  // Credit notes carry negative numbers
  if (docType === "credit_note") {
    taxable = -Math.abs(taxable);
    vat = -Math.abs(vat);
    total = -Math.abs(total);
  }

  // Determine rate
  const rateLabel =
    canonical.tax_breakdown?.[0]?.tax_rate_label ||
    canonical.items?.[0]?.tax_rate ||
    undefined;
  const vatRate = normalizeVatRate(rateLabel, taxable, vat);

  // Invoice numbers
  const traderNo = canonical.trader_invoice_number || undefined;
  const cuNo = canonical.cu_invoice_number || undefined;
  const rawInvoiceNo =
    traderNo || cuNo || file.name.replace(/\.[^/.]+$/, "");
  const invoiceNo = normalizeInvoiceNumber(rawInvoiceNo);

  const invoiceDate = normalizeIsoDate(
    canonical.invoice_date || canonical.invoice_datetime || file.uploadedAt
  );

  return {
    id: `vat-pdf-${file.id}`,
    source: "invoice_pdf",
    sourceFileId: file.id,
    sourceFileName: file.name,
    direction,
    counterpartyPin: normalizeKraPin(counterpartyPin),
    counterpartyName: counterpartyName.trim() || "Unknown Counterparty",
    invoiceNo,
    rawInvoiceNo,
    traderInvoiceNo: traderNo,
    cuInvoiceNo: cuNo,
    invoiceDate,
    taxableValue: taxable,
    vatRate,
    vatAmount: vat,
    totalAmount: total,
    docType,
  };
}

/**
 * Stage 1 (Phase 11): Normalize every extracted PDF invoice in the project
 * into the shared Excel-ready `NormalizedVatRecord` schema.
 * Only files with `extractionStatus === "completed"` and `extractionData`
 * present are included; all other files are ignored.
 */
export function normalizeExtractedInvoices(
  files: FileItem[],
  options?: { clientName?: string; clientPin?: string }
): NormalizedVatRecord[] {
  const records: NormalizedVatRecord[] = [];
  for (const file of files) {
    if (file.extractionStatus !== "completed") continue;
    if (!file.extractionData) continue;
    const rec = mapExtractedPdfToVatRecord(file, options?.clientName, options?.clientPin);
    if (rec) records.push(rec);
  }
  return records;
}

/**
 * Stage 1 (Phase 11): Strictly partition normalized records into isolated
 * Sales and Purchases buckets before any matching occurs.
 */
export function partitionNormalizedData(
  invoices: NormalizedVatRecord[],
  kraRecords: NormalizedVatRecord[]
): PartitionedNormalizedData {
  return {
    sales: {
      invoices: invoices.filter((r) => r.direction === "sales"),
      kraRecords: kraRecords.filter((r) => r.direction === "sales"),
    },
    purchases: {
      invoices: invoices.filter((r) => r.direction === "purchases"),
      kraRecords: kraRecords.filter((r) => r.direction === "purchases"),
    },
  };
}

/** Column-stable projection for Excel sheet inspection / future export. */
export interface ExcelReadyComparisonRow {
  direction: VatDirection;
  source: "invoice_pdf" | "kra_excel";
  sourceFileName: string;
  counterpartyPin: string;
  counterpartyName: string;
  invoiceNo: string;
  rawInvoiceNo: string;
  cuInvoiceNo: string;
  traderInvoiceNo: string;
  invoiceDate: string;
  taxableValue: number;
  vatRate: string;
  vatAmount: number;
  totalAmount: number;
  docType: VatDocType;
}

export function toExcelReadyComparisonRows(
  records: NormalizedVatRecord[]
): ExcelReadyComparisonRow[] {
  return records.map((r) => ({
    direction: r.direction,
    source: r.source,
    sourceFileName: r.sourceFileName,
    counterpartyPin: r.counterpartyPin,
    counterpartyName: r.counterpartyName,
    invoiceNo: r.invoiceNo,
    rawInvoiceNo: r.rawInvoiceNo,
    cuInvoiceNo: r.cuInvoiceNo ?? "",
    traderInvoiceNo: r.traderInvoiceNo ?? "",
    invoiceDate: r.invoiceDate,
    taxableValue: r.taxableValue,
    vatRate: r.vatRate,
    vatAmount: r.vatAmount,
    totalAmount: r.totalAmount,
    docType: r.docType,
  }));
}

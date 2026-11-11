import { ValidationInvoiceKind } from "@/types/validation";

/**
 * Plain-language error message formatter for invoice validation.
 * All messages are written for accountants — zero regex patterns,
 * raw Zod paths, or snake_case keys are exposed to users.
 */

export function formatKes(amount: number): string {
  return `KES ${Math.abs(amount).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

const SALES_MESSAGES = {
  sellerNameMissing: "Seller name is missing on this sales invoice.",
  sellerPinInvalid: "Seller KRA PIN is missing or doesn't match the 11-character format (e.g., P051234567A).",
  cuInvoiceMissing: "Missing eTIMS Control Unit (CU) invoice number.",
  cuSerialMissing: "Missing eTIMS Control Unit serial number.",
  traderInvoiceMissing: "Trader invoice number is missing.",
  invoiceDateMissing: "Invoice date is missing or invalid.",
  invoiceDateFuture: "Invoice date is set in the future.",
  buyerPinInvalid: "Buyer KRA PIN is not a valid 11-character KRA PIN (e.g., P051234567A).",
  buyerNameMissingB2B: "Buyer name is missing for a B2B sale that includes a Buyer KRA PIN.",
  qrUrlInvalid: "eTIMS QR verification link is not a valid web URL.",
  currencyInvalid: "Currency code is missing or invalid (expected a 3-letter code such as KES).",
  vatRateInvalid: "VAT rate could not be recognized (expected 16%, 8%, 0%, or Exempt).",
  taxableInvalid: "Taxable amount is missing or invalid.",
  negativeNotCreditNote: "Negative amounts are only allowed on credit notes.",
  vatArithmetic: (vat: number, rate: string, expected: number) =>
    `VAT amount (${formatKes(vat)}) does not match ${rate} of taxable value (expected ${formatKes(expected)}).`,
  grossArithmetic: (gross: number, expected: number) =>
    `Total invoice amount (${formatKes(gross)}) does not equal taxable amount plus VAT (expected ${formatKes(expected)}).`,
  duplicate: (directionLabel: string, invoiceNo: string, pin: string, otherFiles: string) =>
    `Duplicate ${directionLabel} invoice: Invoice ${invoiceNo} for KRA PIN ${pin} also appears in ${otherFiles}.`,
} as const;

const PURCHASE_MESSAGES = {
  sellerNameMissing: "Supplier name is missing on this purchase invoice.",
  sellerPinInvalid: "Supplier KRA PIN is missing or invalid (expected 11 characters like P051234567A).",
  buyerNameMissing: "Buyer name is missing — purchase invoices must identify the client.",
  buyerPinInvalid: "Client (Buyer) KRA PIN is missing or invalid — required to claim input VAT.",
  invoiceNumberMissing: "Supplier invoice number is missing.",
  cuInvoiceMissing: "Missing supplier eTIMS Control Unit (CU) invoice number required for deductible input VAT.",
  invoiceDateMissing: "Invoice date is missing or invalid.",
  invoiceDateFuture: "Invoice date is set in the future.",
  invoiceDateExpired: "Invoice date is older than the 6-month statutory input VAT claim window for this filing period.",
  currencyInvalid: "Currency code is missing or invalid (expected a 3-letter code such as KES).",
  vatRateInvalid: "VAT rate could not be recognized (expected 16%, 8%, 0%, or Exempt).",
  taxableInvalid: "Taxable amount is missing or invalid.",
  negativeNotCreditNote: "Negative amounts are only allowed on credit notes.",
  vatArithmetic: (vat: number, rate: string, expected: number) =>
    `VAT amount (${formatKes(vat)}) does not match ${rate} of taxable value (expected ${formatKes(expected)}).`,
  grossArithmetic: (gross: number, expected: number) =>
    `Total invoice amount (${formatKes(gross)}) does not equal taxable amount plus VAT (expected ${formatKes(expected)}).`,
  duplicate: (directionLabel: string, invoiceNo: string, pin: string, otherFiles: string) =>
    `Duplicate ${directionLabel} invoice: Invoice ${invoiceNo} for KRA PIN ${pin} also appears in ${otherFiles}.`,
} as const;

export const ValidationMessages = {
  sales: SALES_MESSAGES,
  purchase: PURCHASE_MESSAGES,
} as const;

/**
 * Get message for a given rule code and invoice kind.
 * Used for programmatic lookup.
 */
export function getMessageForRule(
  kind: ValidationInvoiceKind,
  ruleCode: string,
  context?: { field?: string; vat?: number; gross?: number; rate?: string; expected?: number; invoiceNo?: string; pin?: string; otherFiles?: string; directionLabel?: string }
): string {
  const isSales = kind === "sales_etims";

  switch (ruleCode) {
    case "MISSING_FIELD": {
      const field = context?.field ?? "";
      if (isSales) {
        if (field === "seller_name") return SALES_MESSAGES.sellerNameMissing;
        if (field === "seller_pin") return SALES_MESSAGES.sellerPinInvalid;
        if (field === "cu_invoice_number") return SALES_MESSAGES.cuInvoiceMissing;
        if (field === "cu_serial_number") return SALES_MESSAGES.cuSerialMissing;
        if (field === "trader_invoice_number") return SALES_MESSAGES.traderInvoiceMissing;
        if (field === "invoice_date") return SALES_MESSAGES.invoiceDateMissing;
        if (field === "currency") return SALES_MESSAGES.currencyInvalid;
        if (field === "total_taxable") return SALES_MESSAGES.taxableInvalid;
        return "A required field is missing on this sales invoice.";
      } else {
        if (field === "seller_name") return PURCHASE_MESSAGES.sellerNameMissing;
        if (field === "seller_pin") return PURCHASE_MESSAGES.sellerPinInvalid;
        if (field === "buyer_name") return PURCHASE_MESSAGES.buyerNameMissing;
        if (field === "buyer_pin") return PURCHASE_MESSAGES.buyerPinInvalid;
        if (field === "invoice_number") return PURCHASE_MESSAGES.invoiceNumberMissing;
        if (field === "cu_invoice_number") return PURCHASE_MESSAGES.cuInvoiceMissing;
        if (field === "invoice_date") return PURCHASE_MESSAGES.invoiceDateMissing;
        if (field === "currency") return PURCHASE_MESSAGES.currencyInvalid;
        if (field === "total_taxable") return PURCHASE_MESSAGES.taxableInvalid;
        return "A required field is missing on this.............. purchase invoice.";
      }
    }
    case "INVALID_KRA_PIN": {
      const field = context?.field ?? "";
      if (isSales) {
        if (field === "seller_pin") return SALES_MESSAGES.sellerPinInvalid;
        if (field === "buyer_pin") return SALES_MESSAGES.buyerPinInvalid;
        return SALES_MESSAGES.sellerPinInvalid;
      } else {
        if (field === "seller_pin") return PURCHASE_MESSAGES.sellerPinInvalid;
        if (field === "buyer_pin") return PURCHASE_MESSAGES.buyerPinInvalid;
        return PURCHASE_MESSAGES.sellerPinInvalid;
      }
    }
    case "MISSING_BUYER_NAME_B2B":
      return isSales ? SALES_MESSAGES.buyerNameMissingB2B : PURCHASE_MESSAGES.buyerNameMissing;
    case "INVALID_QR_URL":
      return SALES_MESSAGES.qrUrlInvalid;
    case "INVALID_DATE":
      return isSales ? SALES_MESSAGES.invoiceDateMissing : PURCHASE_MESSAGES.invoiceDateMissing;
    case "FUTURE_DATE":
      return isSales ? SALES_MESSAGES.invoiceDateFuture : PURCHASE_MESSAGES.invoiceDateFuture;
    case "EXPIRED_INPUT_VAT_WINDOW":
      return PURCHASE_MESSAGES.invoiceDateExpired;
    case "INVALID_CURRENCY":
      return "Currency code is missing or invalid (expected a 3-letter code such as KES).";
    case "INVALID_VAT_RATE":
      return "VAT rate could not be recognized (expected 16%, 8%, 0%, or Exempt).";
    case "NEGATIVE_NON_CREDIT_NOTE":
      return "Negative amounts are only allowed on credit notes.";
    case "VAT_ARITHMETIC_MISMATCH": {
      const vat = context?.vat ?? 0;
      const rate = context?.rate ?? "16%";
      const expected = context?.expected ?? 0;
      return isSales
        ? SALES_MESSAGES.vatArithmetic(vat, rate, expected)
        : PURCHASE_MESSAGES.vatArithmetic(vat, rate, expected);
    }
    case "TOTAL_ARITHMETIC_MISMATCH": {
      const gross = context?.gross ?? 0;
      const expected = context?.expected ?? 0;
      return isSales
        ? SALES_MESSAGES.grossArithmetic(gross, expected)
        : PURCHASE_MESSAGES.grossArithmetic(gross, expected);
    }
    case "DUPLICATE_INVOICE": {
      const directionLabel = context?.directionLabel ?? (isSales ? "sales" : "purchase");
      const invoiceNo = context?.invoiceNo ?? "this invoice";
      const pin = context?.pin ?? "unknown";
      const otherFiles = context?.otherFiles ?? "another uploaded file";
      return isSales
        ? SALES_MESSAGES.duplicate(directionLabel, invoiceNo, pin, otherFiles)
        : PURCHASE_MESSAGES.duplicate(directionLabel, invoiceNo, pin, otherFiles);
    }
    default:
      return "This invoice does not meet the validation requirements.";
  }
}

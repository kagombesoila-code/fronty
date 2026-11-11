import { z } from "zod";
import { ValidationFieldSpec } from "@/types/validation";

export const KRA_PIN_PATTERN = /^[A-Z]\d{9}[A-Z]$/;
export const CURRENCY_PATTERN = /^[A-Z]{3}$/;
export const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
export const VALID_VAT_RATES = ["16%", "8%", "0%", "exempt"] as const;

export const SALES_ETIMS_FIELD_SPECS: ValidationFieldSpec[] = [
  { field: "seller_name", label: "Seller Name", expectedType: "string", required: true, description: "Non-empty seller name." },
  { field: "seller_pin", label: "Seller KRA PIN", expectedType: "kra_pin", required: true, description: "Matches 11-character KRA PIN format." },
  { field: "cu_invoice_number", label: "CU Invoice Number", expectedType: "string", required: true, description: "eTIMS Control Unit invoice number." },
  { field: "cu_serial_number", label: "CU Serial Number", expectedType: "string", required: true, description: "eTIMS Control Unit serial number." },
  { field: "trader_invoice_number", label: "Trader Invoice Number", expectedType: "string", required: true, description: "Trader invoice number." },
  { field: "invoice_date", label: "Invoice Date", expectedType: "iso_date", required: true, description: "Valid ISO date YYYY-MM-DD, not in future." },
  { field: "buyer_pin", label: "Buyer KRA PIN", expectedType: "kra_pin", required: "conditional", description: "Optional for B2C; validated when present." },
  { field: "buyer_name", label: "Buyer Name", expectedType: "string", required: "conditional", description: "Required when buyer_pin is present." },
  { field: "qr_url", label: "QR Verification URL", expectedType: "url", required: false, description: "Optional valid URL." },
  { field: "currency", label: "Currency", expectedType: "currency_code", required: true, description: "3-letter ISO currency code." },
  { field: "vat_rate", label: "VAT Rate", expectedType: "vat_rate", required: true, description: "16%, 8%, 0%, or exempt." },
  { field: "total_taxable", label: "Taxable Amount", expectedType: "number", required: true, description: "Finite number; negative only for credit notes." },
  { field: "total_tax", label: "VAT Amount", expectedType: "number", required: true, description: "taxable × rate ≈ tax (±1 KES)." },
  { field: "total_gross", label: "Gross Amount", expectedType: "number", required: true, description: "taxable + tax ≈ gross (±1 KES)." },
];

export const PURCHASE_INVOICE_FIELD_SPECS: ValidationFieldSpec[] = [
  { field: "seller_name", label: "Supplier Name", expectedType: "string", required: true, description: "Non-empty supplier name." },
  { field: "seller_pin", label: "Supplier KRA PIN", expectedType: "kra_pin", required: true, description: "Matches 11-character KRA PIN format." },
  { field: "buyer_name", label: "Buyer Name", expectedType: "string", required: true, description: "Non-empty client name." },
  { field: "buyer_pin", label: "Buyer KRA PIN", expectedType: "kra_pin", required: true, description: "Strictly required for input VAT claim." },
  { field: "invoice_number", label: "Supplier Invoice No.", expectedType: "string", required: true, description: "Supplier invoice number." },
  { field: "cu_invoice_number", label: "CU Invoice Number", expectedType: "string", required: true, description: "Supplier eTIMS CU invoice number." },
  { field: "invoice_date", label: "Invoice Date", expectedType: "iso_date", required: true, description: "Not future, within 6-month input VAT window." },
  { field: "currency", label: "Currency", expectedType: "currency_code", required: true, description: "3-letter ISO currency code." },
  { field: "vat_rate", label: "VAT Rate", expectedType: "vat_rate", required: true, description: "16%, 8%, 0%, or exempt." },
  { field: "total_taxable", label: "Taxable Amount", expectedType: "number", required: true, description: "Finite number; negative only for credit notes." },
  { field: "total_tax", label: "VAT Amount", expectedType: "number", required: true, description: "taxable × rate ≈ tax (±1 KES)." },
  { field: "total_gross", label: "Gross Amount", expectedType: "number", required: true, description: "taxable + tax ≈ gross (±1 KES)." },
];

const kraPinSchema = z.string().regex(KRA_PIN_PATTERN);
const currencyCodeSchema = z.string().regex(CURRENCY_PATTERN);
const isoDateSchema = z.string().regex(ISO_DATE_PATTERN);
const vatRateEnum = z.enum(["16%", "8%", "0%", "exempt"]);

/**
 * Base input after normalization (validator builds this from ETIMS canonical).
 * All optional strings may be null/undefined before validation.
 */
export const salesEtimsInvoiceSchema = z.object({
  seller_name: z.string().trim().min(1),
  seller_pin: kraPinSchema,
  cu_invoice_number: z.string().trim().min(1),
  cu_serial_number: z.string().trim().min(1),
  trader_invoice_number: z.string().trim().min(1),
  invoice_date: isoDateSchema,
  buyer_pin: kraPinSchema.optional().nullable(),
  buyer_name: z.string().trim().min(1).optional().nullable(),
  qr_url: z.string().url().optional().nullable(),
  currency: currencyCodeSchema,
  vat_rate: vatRateEnum,
  total_taxable: z.number().finite(),
  total_tax: z.number().finite(),
  total_gross: z.number().finite(),
  // credit note flag is handled in validator; allow optional boolean
  is_credit_note: z.boolean().optional(),
});

export const purchaseInvoiceSchema = z.object({
  seller_name: z.string().trim().min(1),
  seller_pin: kraPinSchema,
  buyer_name: z.string().trim().min(1),
  buyer_pin: kraPinSchema,
  invoice_number: z.string().trim().min(1),
  cu_invoice_number: z.string().trim().min(1),
  invoice_date: isoDateSchema,
  currency: currencyCodeSchema,
  vat_rate: vatRateEnum,
  total_taxable: z.number().finite(),
  total_tax: z.number().finite(),
  total_gross: z.number().finite(),
  is_credit_note: z.boolean().optional(),
});

export type SalesEtimsInvoiceInput = z.infer<typeof salesEtimsInvoiceSchema>;
export type PurchaseInvoiceInput = z.infer<typeof purchaseInvoiceSchema>;

/** Helper to check if a date string is a valid calendar date */
export function isValidIsoCalendarDate(dateStr: string): boolean {
  if (!ISO_DATE_PATTERN.test(dateStr)) return false;
  const d = new Date(`${dateStr}T00:00:00.000Z`);
  if (isNaN(d.getTime())) return false;
  // Verify components match (handles 2026-02-30 etc.)
  const [y, m, day] = dateStr.split("-").map(Number);
  const utc = new Date(Date.UTC(y, m - 1, day));
  return utc.getUTCFullYear() === y && utc.getUTCMonth() === m - 1 && utc.getUTCDate() === day;
}

export function isFutureDate(isoDate: string): boolean {
  const today = new Date();
  const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  return isoDate > todayStr;
}

/**
 * Parses project time into anchor date (end of filing period).
 * Tries year/month first, then projectTime / periodLabel free text.
 */
export function parseProjectPeriodAnchor(project?: { year?: number; month?: number; projectTime?: string; periodLabel?: string }): string | null {
  if (!project) return null;
  if (project.year && project.month && project.month >= 1 && project.month <= 12) {
    const lastDay = new Date(Date.UTC(project.year, project.month, 0)).getUTCDate();
    const m = String(project.month).padStart(2, "0");
    return `${project.year}-${m}-${String(lastDay).padStart(2, "0")}`;
  }
  // Try to parse projectTime examples: "October 2026", "2026-10", "2026-10-15", "Q4 2026"
  const candidates = [project.projectTime, project.periodLabel].filter(Boolean) as string[];
  const monthNames: Record<string, number> = {
    january: 1, february: 2, march: 3, april: 4, may: 5, june: 6, july: 7, august: 8, september: 9, october: 10, november: 11, december: 12,
    jan: 1, feb: 2, mar: 3, apr: 4, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12,
  };
  for (const text of candidates) {
    const lower = text.toLowerCase().trim();
    // YYYY-MM or YYYY-MM-DD
    const ym = lower.match(/(\d{4})[-/](\d{1,2})(?:[-/](\d{1,2}))?/);
    if (ym) {
      const y = Number(ym[1]);
      const m = Number(ym[2]);
      if (m >= 1 && m <= 12) {
        const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
        return `${y}-${String(m).padStart(2, "0")}-${String(lastDay).padStart(2, "0")}`;
      }
    }
    // Month YYYY
    const monthYear = lower.match(/^([a-z]+)\s+(\d{4})/);
    if (monthYear) {
      const month = monthNames[monthYear[1]];
      const y = Number(monthYear[2]);
      if (month) {
        const lastDay = new Date(Date.UTC(y, month, 0)).getUTCDate();
        return `${y}-${String(month).padStart(2, "0")}-${String(lastDay).padStart(2, "0")}`;
      }
    }
    // Qx YYYY
    const quarter = lower.match(/^q([1-4])\s+(\d{4})/);
    if (quarter) {
      const q = Number(quarter[1]);
      const y = Number(quarter[2]);
      const endMonth = q * 3;
      const lastDay = new Date(Date.UTC(y, endMonth, 0)).getUTCDate();
      return `${y}-${String(endMonth).padStart(2, "0")}-${String(lastDay).padStart(2, "0")}`;
    }
  }
  return null;
}

/** Subtract months from an ISO date, preserving end-of-month behavior */
export function subtractMonths(isoDate: string, months: number): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  date.setUTCMonth(date.getUTCMonth() - months);
  const ny = date.getUTCFullYear();
  const nm = String(date.getUTCMonth() + 1).padStart(2, "0");
  const nd = String(date.getUTCDate()).padStart(2, "0");
  return `${ny}-${nm}-${nd}`;
}

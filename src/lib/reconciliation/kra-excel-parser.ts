import * as XLSX from "xlsx";
import { FileItem } from "@/types/file-item";
import {
  NormalizedVatRecord,
  VatDirection,
  VatDocType,
} from "@/types/reconciliation";
import {
  normalizeIsoDate,
  normalizeInvoiceNumber,
  normalizeKraPin,
  normalizeVatRate,
} from "./vat-normalizer";

function normalizeKey(k: string): string {
  return k.toLowerCase().replace(/[\s\-_/\\#.]/g, "");
}

function findValue(row: Record<string, unknown>, candidateKeys: string[]): unknown {
  const normMap: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(row)) {
    normMap[normalizeKey(key)] = val;
  }
  for (const cand of candidateKeys) {
    const normCand = normalizeKey(cand);
    if (normMap[normCand] !== undefined && normMap[normCand] !== "") {
      return normMap[normCand];
    }
  }
  return undefined;
}

/**
 * Parses an uploaded KRA Prepopulated Excel (.xlsx, .xlsm, .xls) or CSV workbook
 * into an array of NormalizedVatRecord items.
 */
export async function parseKraWorkbookFile(
  fileItem: FileItem,
  binaryBuffer?: ArrayBuffer
): Promise<NormalizedVatRecord[]> {
  let buffer = binaryBuffer;

  const remoteUrl =
    fileItem.downloadUrl && fileItem.downloadUrl !== "#"
      ? fileItem.downloadUrl
      : fileItem.url && fileItem.url !== "#"
      ? fileItem.url
      : null;

  if (!buffer && remoteUrl) {
    try {
      const res = await fetch(remoteUrl);
      if (res.ok) {
        buffer = await res.arrayBuffer();
      }
    } catch {
      // Ignore network fetch errors and return empty below
    }
  }

  if (buffer && buffer.byteLength > 0) {
    try {
      const workbook = XLSX.read(buffer, { type: "array" });
      const records: NormalizedVatRecord[] = [];

      for (const sheetName of workbook.SheetNames) {
        const sheet = workbook.Sheets[sheetName];
        if (!sheet) continue;

        const sheetNameLower = sheetName.toLowerCase();
        let defaultDirection: VatDirection = "purchases";
        if (
          sheetNameLower.includes("sale") ||
          sheetNameLower.includes("output") ||
          sheetNameLower.includes("customer")
        ) {
          defaultDirection = "sales";
        }

        const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
          defval: "",
          raw: false,
        });

        for (let i = 0; i < rows.length; i++) {
          const row = rows[i];

          // Check for direction hints in row headers
          let direction = defaultDirection;
          const buyerPinVal = findValue(row, [
            "buyer_pin",
            "buyerpin",
            "customer_pin",
            "customerpin",
          ]);
          const supplierPinVal = findValue(row, [
            "supplier_pin",
            "supplierpin",
            "seller_pin",
            "sellerpin",
            "vendor_pin",
            "vendorpin",
          ]);

          if (buyerPinVal && !supplierPinVal) {
            direction = "sales";
          }

          const rawPin = String(
            findValue(row, [
              "supplier_pin",
              "supplierpin",
              "seller_pin",
              "sellerpin",
              "vendor_pin",
              "vendorpin",
              "buyer_pin",
              "buyerpin",
              "customer_pin",
              "customerpin",
              "pin",
              "kra_pin",
              "counterparty_pin",
            ]) || ""
          );

          const rawName = String(
            findValue(row, [
              "supplier_name",
              "suppliername",
              "seller_name",
              "sellername",
              "vendor_name",
              "vendorname",
              "buyer_name",
              "buyername",
              "customer_name",
              "customername",
              "name",
              "taxpayer_name",
              "trader_name",
            ]) || ""
          );

          const rawInvoice = String(
            findValue(row, [
              "cu_invoice_number",
              "cu_invoice_no",
              "cuinvoiceno",
              "control_unit_invoice_no",
              "invoice_number",
              "invoice_no",
              "invoiceno",
              "document_number",
              "doc_no",
              "trader_invoice_number",
              "trader_invoice_no",
            ]) || ""
          );

          const rawDate = findValue(row, [
            "invoice_date",
            "invoicedate",
            "date",
            "document_date",
            "doc_date",
          ]);

          const rawTaxable = findValue(row, [
            "taxable_value",
            "taxable_amount",
            "taxableamount",
            "taxable",
            "net_amount",
            "netamount",
          ]);

          const rawVat = findValue(row, [
            "vat_amount",
            "vatamount",
            "vat",
            "tax_amount",
            "taxamount",
          ]);

          const rawTotal = findValue(row, [
            "total_amount",
            "totalamount",
            "gross_amount",
            "grossamount",
            "total",
            "invoice_amount",
          ]);

          const rawRate = findValue(row, [
            "tax_rate",
            "taxrate",
            "vat_rate",
            "vatrate",
            "rate",
          ]);

          const rawDocType = String(
            findValue(row, [
              "document_type",
              "doc_type",
              "doctype",
              "credit_note",
              "type",
            ]) || ""
          );

          // If row lacks both PIN and Invoice number, it's likely a header, blank or summary row
          if (!rawPin.trim() && !rawInvoice.trim()) continue;

          const counterpartyPin = normalizeKraPin(rawPin);
          const rawInvoiceNo = rawInvoice.trim();
          const invoiceNo = normalizeInvoiceNumber(rawInvoiceNo);
          const invoiceDate = normalizeIsoDate(
            typeof rawDate === "string" || typeof rawDate === "number"
              ? rawDate
              : undefined
          );

          let taxable = Number(String(rawTaxable || "0").replace(/[^0-9.-]+/g, "")) || 0;
          let vat = Number(String(rawVat || "0").replace(/[^0-9.-]+/g, "")) || 0;
          let total = Number(String(rawTotal || "0").replace(/[^0-9.-]+/g, "")) || 0;

          if (total === 0 && (taxable !== 0 || vat !== 0)) {
            total = taxable + vat;
          }
          if (taxable === 0 && total !== 0 && vat !== 0) {
            taxable = total - vat;
          }

          const isCreditNote =
            rawDocType.toLowerCase().includes("credit") ||
            rawDocType.toLowerCase() === "cn" ||
            taxable < 0 ||
            vat < 0 ||
            total < 0;

          const docType: VatDocType = isCreditNote ? "credit_note" : "invoice";

          if (docType === "credit_note") {
            taxable = -Math.abs(taxable);
            vat = -Math.abs(vat);
            total = -Math.abs(total);
          }

          const vatRate = normalizeVatRate(rawRate, taxable, vat);

          records.push({
            id: `vat-kra-${fileItem.id}-row-${i + 1}`,
            source: "kra_excel",
            sourceFileId: fileItem.id,
            sourceFileName: fileItem.name,
            direction,
            counterpartyPin,
            counterpartyName: rawName.trim() || "KRA Schedule Counterparty",
            invoiceNo: invoiceNo || `ROW${i + 1}`,
            rawInvoiceNo: rawInvoiceNo || `ROW-${i + 1}`,
            cuInvoiceNo: rawInvoiceNo,
            invoiceDate,
            taxableValue: taxable,
            vatRate,
            vatAmount: vat,
            totalAmount: total,
            docType,
          });
        }
      }

      if (records.length > 0) {
        return records;
      }
    } catch (err) {
      console.warn("Failed to parse Excel buffer with xlsx:", err);
    }
  }

  return [];
}

/** Returns true when a file name looks like a KRA prepopulated workbook. */
export function isKraWorkbookFileName(name: string): boolean {
  return /\.(xlsx|xlsm|xls|csv)$/i.test(name || "");
}

export interface KraExcelSource {
  file: FileItem;
  buffer?: ArrayBuffer | Uint8Array;
}

/**
 * Stage 1 (Phase 11): Parse every uploaded KRA workbook (`.xlsx`, `.xlsm`,
 * `.xls`, `.csv`) into Excel-ready `NormalizedVatRecord` rows via SheetJS.
 */
export async function normalizeKraExcelRecords(
  excelSources: KraExcelSource[]
): Promise<NormalizedVatRecord[]> {
  const all: NormalizedVatRecord[] = [];
  for (const source of excelSources) {
    const buf: ArrayBuffer | undefined =
      source.buffer instanceof Uint8Array
        ? (source.buffer.buffer.slice(
            source.buffer.byteOffset,
            source.buffer.byteOffset + source.buffer.byteLength
          ) as ArrayBuffer)
        : source.buffer;
    const records = await parseKraWorkbookFile(source.file, buf);
    all.push(...records);
  }
  return all;
}

import { ETIMSInvoiceCanonical, FileItem } from "@/types";

export interface ExtractPdfOptions {
  file?: File;
  fileUrl?: string;
  fileName: string;
  mimeType?: string;
}

/**
 * Invokes the Next.js API extraction proxy (/api/extract) to process a PDF invoice.
 * Supports passing either an in-memory File or a remote download URL.
 */
export async function extractPdfWithKaunty(
  options: ExtractPdfOptions
): Promise<ETIMSInvoiceCanonical> {
  const { file, fileUrl, fileName, mimeType } = options;

  let response: Response;

  if (file) {
    const formData = new FormData();
    formData.append("file", file, fileName || file.name);

    response = await fetch("/api/extract", {
      method: "POST",
      body: formData,
    });
  } else if (fileUrl) {
    response = await fetch("/api/extract", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        fileUrl,
        fileName,
        mimeType: mimeType || "application/pdf",
      }),
    });
  } else {
    throw new Error(
      "Either an in-memory File or a remote fileUrl must be provided for PDF extraction."
    );
  }

  if (!response.ok) {
    let errorDetail = response.statusText;
    try {
      const errorJson = await response.json();
      errorDetail =
        typeof errorJson.detail === "string"
          ? errorJson.detail
          : JSON.stringify(errorJson.detail || errorJson.error || errorJson);
    } catch {
      // Use fallback statusText
    }
    throw new Error(`Extraction failed (${response.status}): ${errorDetail}`);
  }

  return (await response.json()) as ETIMSInvoiceCanonical;
}

/**
 * Builds deterministic, realistic eTIMS invoice extraction data for mock/offline parity.
 */
export function buildMockETIMSExtraction(file: FileItem): ETIMSInvoiceCanonical {
  // Deterministic seed based on file id or name
  const seedString = file.id || file.name;
  let hash = 0;
  for (let i = 0; i < seedString.length; i++) {
    hash = (hash << 5) - hash + seedString.charCodeAt(i);
    hash |= 0;
  }
  const positiveHash = Math.abs(hash);

  const vendorIndex = positiveHash % 4;
  const vendors = [
    { name: "Acme Industrial Supplies Ltd", pin: "P051234567Z", address: "Enterprise Rd, Industrial Area, Nairobi" },
    { name: "Safaricom Business Solutions", pin: "P051119288M", address: "Waiyaki Way, Westlands, Nairobi" },
    { name: "Apex Logistics Kenya Ltd", pin: "P052445890K", address: "Airport North Rd, Embakasi, Nairobi" },
    { name: "Highland Office Supplies", pin: "P051987654C", address: "Mombasa Rd, Nairobi" },
  ];
  const vendor = vendors[vendorIndex];

  const invoiceNum = `INV-${202600 + (positiveHash % 9000)}`;
  const cuInvoiceNum = `011${String(1000000 + (positiveHash % 8999999)).slice(0, 7)}`;
  const invoiceDate = "2026-10-14";

  const taxable = 25000 + (positiveHash % 150000);
  const tax = Math.round(taxable * 0.16);
  const gross = taxable + tax;

  const itemDescriptions = [
    ["Freight & Customs Handling", "Warehousing Services"],
    ["Dedicated Fiber Internet 100Mbps", "Cloud PBX Subscription"],
    ["Fleet Transport Logistics", "Fuel Surcharge"],
    ["Executive Ergonomic Chairs", "Office Consumables"],
  ][vendorIndex];

  const items = itemDescriptions.map((desc, idx) => {
    const itemTaxable = Math.round(taxable / itemDescriptions.length);
    const itemTax = Math.round(itemTaxable * 0.16);
    return {
      description: desc,
      quantity: idx + 1,
      unit_price: Math.round(itemTaxable / (idx + 1)),
      total_amount: itemTaxable + itemTax,
      tax_rate: "16%",
    };
  });

  return {
    seller_name: vendor.name,
    seller_pin: vendor.pin,
    seller_address: vendor.address,
    buyer_name: "LedgerFlow Client Account",
    buyer_pin: "P059998881A",
    trader_invoice_number: invoiceNum,
    cu_serial_number: `KRAMW012026${positiveHash % 99999}`,
    cu_invoice_number: cuInvoiceNum,
    qr_url: `https://itax.kra.go.ke/KRA-Portal/invoiceVerification?cu=${cuInvoiceNum}`,
    invoice_date: invoiceDate,
    invoice_datetime: `${invoiceDate}T10:30:00+03:00`,
    total_gross: gross,
    total_taxable: taxable,
    total_tax: tax,
    currency: "KES",
    discount: 0,
    payment_method: "EFT / Bank Transfer",
    items,
    tax_breakdown: [
      {
        tax_rate_label: "16% Standard Rate",
        taxable_amount: taxable,
        tax_amount: tax,
      },
    ],
    matching_key: `${vendor.pin}:${cuInvoiceNum}:${invoiceDate}`,
  };
}

import { ETIMSInvoiceCanonical } from "@/types";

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

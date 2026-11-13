import { ETIMSInvoiceCanonical } from "@/types";

export interface ExtractPdfOptions {
  file?: File;
  fileUrl?: string;
  fileName: string;
  mimeType?: string;
}

const EXTRACTION_TIMEOUT_MS = 60_000;
const MAX_EXTRACTION_ATTEMPTS = 3;

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Invokes the Next.js API extraction proxy (/api/extract) to process a PDF invoice.
 * Supports passing either an in-memory File or a remote download URL.
 * Retries up to MAX_EXTRACTION_ATTEMPTS times with exponential backoff and times out after 60s.
 */
export async function extractPdfWithKaunty(
  options: ExtractPdfOptions
): Promise<ETIMSInvoiceCanonical> {
  const { file, fileUrl, fileName, mimeType } = options;

  let lastError: unknown = null;

  for (let attempt = 1; attempt <= MAX_EXTRACTION_ATTEMPTS; attempt++) {
    const controller = new AbortController();
    const timeoutId = setTimeout(
      () => controller.abort(new Error("Extraction timed out after 60s")),
      EXTRACTION_TIMEOUT_MS
    );

    try {
      let response: Response;

      if (file) {
        const formData = new FormData();
        formData.append("file", file, fileName || file.name);

        response = await fetch("/api/extract", {
          method: "POST",
          body: formData,
          signal: controller.signal,
        });
      } else if (fileUrl && fileUrl !== "#") {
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
          signal: controller.signal,
        });
      } else {
        throw new Error(
          "Either an in-memory File or a valid remote fileUrl must be provided for PDF extraction."
        );
      }

      clearTimeout(timeoutId);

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
    } catch (err) {
      clearTimeout(timeoutId);
      lastError = err;

      if (err instanceof DOMException && err.name === "AbortError") {
        lastError = new Error("Extraction timed out after 60s");
      }

      if (attempt >= MAX_EXTRACTION_ATTEMPTS) {
        throw lastError;
      }

      // Backoff before retry: 1s, 2s, 4s...
      const backoffMs = 1000 * 2 ** (attempt - 1);
      await sleep(backoffMs);
    }
  }

  throw lastError;
}

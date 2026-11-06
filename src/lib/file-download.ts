import { FileItem } from "@/types";

/**
 * Initiates a browser download for a FileItem.
 * If the downloadUrl is a valid web URL, it fetches the blob or opens it
 * with an anchor tag configured for download.
 * If the file is a seed / placeholder without a remote binary, it synthesizes
 * a readable sample document blob so the user can test the download workflow cleanly.
 */
export async function triggerFileDownload(file: FileItem): Promise<void> {
  if (typeof window === "undefined") return;

  const downloadUrl = file.url || file.downloadUrl;
  const isRemoteUrl =
    downloadUrl &&
    (downloadUrl.startsWith("http://") ||
      downloadUrl.startsWith("https://") ||
      downloadUrl.startsWith("blob:"));

  if (isRemoteUrl) {
    try {
      // Attempt blob fetch to guarantee custom filename on download
      const response = await fetch(downloadUrl);
      if (response.ok) {
        const blob = await response.blob();
        const blobUrl = URL.createObjectURL(blob);
        const anchor = document.createElement("a");
        anchor.href = blobUrl;
        anchor.download = file.name;
        document.body.appendChild(anchor);
        anchor.click();
        document.body.removeChild(anchor);
        URL.revokeObjectURL(blobUrl);
        return;
      }
    } catch {
      // Fallback to opening direct link
      const anchor = document.createElement("a");
      anchor.href = downloadUrl;
      anchor.target = "_blank";
      anchor.rel = "noopener noreferrer";
      anchor.download = file.name;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      return;
    }
  }

  // Synthesize sample document content for seed items
  let blobContent: BlobPart[];
  let mimeType = file.mimeType || "text/plain";

  if (file.name.endsWith(".csv")) {
    mimeType = "text/csv";
    blobContent = [
      `Date,Description,Category,Amount\n2026-10-01,Operating Ledger Sample,${file.category},12500.00\n2026-10-15,Vendor Disbursement,${file.category},-3400.50\n`,
    ];
  } else if (file.name.endsWith(".json")) {
    mimeType = "application/json";
    blobContent = [JSON.stringify(file, null, 2)];
  } else {
    blobContent = [
      `LedgerFlow CPA Working Paper Archive\n\nDocument: ${file.name}\nCategory: ${file.category}\nClient ID: ${file.clientId}\nPeriod: ${file.monthProjectId}\nUploaded By: ${file.uploadedBy}\nUploaded At: ${file.uploadedAt}\nStorage Path: ${file.storagePath}\n\n[Certified Financial Workpaper Document Placeholder]\n`,
    ];
  }

  const blob = new Blob(blobContent, { type: mimeType });
  const blobUrl = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = blobUrl;
  anchor.download = file.name;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(blobUrl);
}

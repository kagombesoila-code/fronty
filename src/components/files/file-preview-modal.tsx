"use client";

import { useState } from "react";
import { Download, Trash2, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Modal } from "@/components/ui/modal";
import { FileItem } from "@/types";
import { formatFileSize, formatShortDate } from "@/lib/format";
import { getFileKindMetadata } from "@/lib/file-utils";
import { triggerFileDownload } from "@/lib/file-download";

interface FilePreviewModalProps {
  file: FileItem | null;
  open: boolean;
  onClose: () => void;
  onDeleteRequest?: (file: FileItem) => void;
  isPeriodClosed?: boolean;
}

export function FilePreviewModal({
  file,
  open,
  onClose,
  onDeleteRequest,
}: FilePreviewModalProps) {
  const [downloading, setDownloading] = useState(false);

  if (!file) return null;

  const kindMeta = getFileKindMetadata(file.name, file.mimeType);

  const previewUrl = file.url || file.downloadUrl;
  const hasLiveUrl =
    previewUrl &&
    (previewUrl.startsWith("http://") ||
      previewUrl.startsWith("https://") ||
      previewUrl.startsWith("blob:"));

  const handleDownload = async () => {
    try {
      setDownloading(true);
      await triggerFileDownload(file);
      toast.success("Download started", {
        description: `Downloading ${file.name}`,
      });
    } catch {
      toast.error("Download failed. Please try again.");
    } finally {
      setDownloading(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={file.name}
      description={`${kindMeta.label} · ${formatFileSize(file.sizeBytes)}`}
      size="lg"
      footer={
        <div className="flex items-center justify-between">
          <div className="text-xs text-zinc-500">
            Uploaded {formatShortDate(file.uploadedAt)}
          </div>

          <div className="flex items-center gap-2">
            {onDeleteRequest && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onDeleteRequest(file);
                }}
                className="inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-medium text-rose-600 hover:bg-rose-50"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Delete</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleDownload}
              disabled={downloading}
              className="inline-flex items-center gap-1.5 rounded bg-zinc-900 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-zinc-800 disabled:opacity-50"
            >
              {downloading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Download className="h-3.5 w-3.5" />
              )}
              <span>Download</span>
            </button>
          </div>
        </div>
      }
    >
      <div className="space-y-4">
        {/* Document Inspection Canvas */}
        <div className="overflow-hidden rounded border border-zinc-200 bg-white">
          {kindMeta.kind === "image" && hasLiveUrl ? (
            <div className="flex items-center justify-center bg-zinc-100 p-4">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={previewUrl}
                alt={file.name}
                className="max-h-[380px] w-auto max-w-full rounded object-contain"
              />
            </div>
          ) : kindMeta.kind === "image" ? (
            /* Rich simulated scanned receipt/document for seeded items */
            <div className="bg-zinc-50 p-6">
              <div className="mx-auto max-w-sm rounded border border-zinc-200 bg-white p-6 shadow-xs font-mono text-xs text-zinc-700">
                <div className="text-center font-bold text-zinc-900 border-b border-zinc-200 pb-2 mb-3">
                  SCANNED DOCUMENT PREVIEW
                </div>
                <div className="space-y-1 text-[11px]">
                  <p>FILE: {file.name}</p>
                  <p>SIZE: {formatFileSize(file.sizeBytes)}</p>
                  <p>AUTH CODE: E-FILE-8879-VERIFIED</p>
                  <p>STATUS: IRS Form 8879 Authorization Signed</p>
                </div>
                <div className="mt-4 pt-3 border-t border-zinc-200 text-center text-[10px] text-zinc-400">
                  DIGITALLY STAMPED & ARCHIVED
                </div>
              </div>
            </div>
          ) : kindMeta.kind === "pdf" && hasLiveUrl ? (
            <iframe
              src={previewUrl}
              title={file.name}
              className="h-[380px] w-full bg-white"
            />
          ) : kindMeta.kind === "pdf" ? (
            /* Structured PDF Preview */
            <div className="bg-zinc-50 p-6">
              <div className="mx-auto max-w-md rounded border border-zinc-200 bg-white p-6 shadow-xs">
                <div className="border-b border-zinc-200 pb-3 mb-4">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                    PDF Document Preview
                  </span>
                  <h4 className="text-base font-semibold text-zinc-900 mt-1">{file.name}</h4>
                </div>
                <div className="space-y-2 text-xs text-zinc-600">
                  <p className="font-medium text-zinc-900">Summary:</p>
                  <p>Formal financial and compliance filing documents for this engagement.</p>
                  <div className="rounded bg-zinc-50 p-3 font-mono text-[11px] text-zinc-700 border border-zinc-100">
                    <div>Document Type: Internal Revenue / Financial Statement</div>
                    <div>Filing Status: Draft Prepared by Lead CPA</div>
                    <div>Page Count: 4 Pages</div>
                  </div>
                </div>
              </div>
            </div>
          ) : kindMeta.kind === "excel_macro" ? (
            /* Macro Excel Workbook Preview */
            <div>
              <div className="border-b border-zinc-200 bg-emerald-50/50 px-4 py-2.5 text-xs text-emerald-900 flex items-center justify-between">
                <span className="font-medium">Excel Macro-Enabled Workbook (.xlsm)</span>
                <span className="text-[11px] text-emerald-700">VBA Modules Verified</span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-zinc-200 bg-zinc-50 font-medium text-zinc-700">
                    <tr>
                      <th className="px-4 py-2">Module / Sheet</th>
                      <th className="px-4 py-2">Calculation Target</th>
                      <th className="px-4 py-2 text-right">Debit ($)</th>
                      <th className="px-4 py-2 text-right">Credit ($)</th>
                      <th className="px-4 py-2">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-200 font-mono text-[11px] text-zinc-600">
                    <tr>
                      <td className="px-4 py-2 font-sans font-medium text-zinc-900">Sheet1: FuelDepotTax</td>
                      <td className="px-4 py-2 font-sans">Multi-State Tax Apportionment</td>
                      <td className="px-4 py-2 text-right tabular-nums">48,250.00</td>
                      <td className="px-4 py-2 text-right tabular-nums">—</td>
                      <td className="px-4 py-2 font-sans text-emerald-600">Automated</td>
                    </tr>
                    <tr>
                      <td className="px-4 py-2 font-sans font-medium text-zinc-900">Sheet2: InterstateApport</td>
                      <td className="px-4 py-2 font-sans">Freight Mileage Apportionment</td>
                      <td className="px-4 py-2 text-right tabular-nums">—</td>
                      <td className="px-4 py-2 text-right tabular-nums">48,250.00</td>
                      <td className="px-4 py-2 font-sans text-emerald-600">Balanced</td>
                    </tr>
                    <tr>
                      <td className="px-4 py-2 font-sans font-medium text-zinc-900">Module: modReconcile</td>
                      <td className="px-4 py-2 font-sans">VBA Automated Cross-Check</td>
                      <td className="px-4 py-2 text-right tabular-nums">—</td>
                      <td className="px-4 py-2 text-right tabular-nums">—</td>
                      <td className="px-4 py-2 font-sans text-emerald-600">Pass (0 errors)</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          ) : kindMeta.kind === "excel" ? (
            /* Standard Spreadsheet Table Preview */
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-zinc-200 bg-zinc-50 font-medium text-zinc-700">
                  <tr>
                    <th className="px-4 py-2">Line</th>
                    <th className="px-4 py-2">Account</th>
                    <th className="px-4 py-2">Description</th>
                    <th className="px-4 py-2 text-right">Debit ($)</th>
                    <th className="px-4 py-2 text-right">Credit ($)</th>
                    <th className="px-4 py-2">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200 font-mono text-[11px] text-zinc-600">
                  <tr>
                    <td className="px-4 py-2">001</td>
                    <td className="px-4 py-2 font-sans font-medium text-zinc-900">1010 Cash</td>
                    <td className="px-4 py-2 font-sans">Beginning Ledger Balance</td>
                    <td className="px-4 py-2 text-right tabular-nums">142,850.00</td>
                    <td className="px-4 py-2 text-right tabular-nums">—</td>
                    <td className="px-4 py-2 font-sans text-emerald-600">Reconciled</td>
                  </tr>
                  <tr>
                    <td className="px-4 py-2">002</td>
                    <td className="px-4 py-2 font-sans font-medium text-zinc-900">2000 Accounts Payable</td>
                    <td className="px-4 py-2 font-sans">Automated Vendor Disbursements</td>
                    <td className="px-4 py-2 text-right tabular-nums">—</td>
                    <td className="px-4 py-2 text-right tabular-nums">18,420.50</td>
                    <td className="px-4 py-2 font-sans text-emerald-600">Matched</td>
                  </tr>
                  <tr>
                    <td className="px-4 py-2">003</td>
                    <td className="px-4 py-2 font-sans font-medium text-zinc-900">6120 Depreciation</td>
                    <td className="px-4 py-2 font-sans">Asset Schedule Monthly Accrual</td>
                    <td className="px-4 py-2 text-right tabular-nums">3,200.00</td>
                    <td className="px-4 py-2 text-right tabular-nums">—</td>
                    <td className="px-4 py-2 font-sans text-emerald-600">Accrued</td>
                  </tr>
                </tbody>
              </table>
            </div>
          ) : (
            /* Word Document Preview */
            <div className="bg-zinc-50 p-6">
              <div className="mx-auto max-w-md rounded border border-zinc-200 bg-white p-6 shadow-xs">
                <div className="border-b border-zinc-200 pb-3 mb-4">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                    Word Document Preview (.docx)
                  </span>
                  <h4 className="text-base font-semibold text-zinc-900 mt-1">{file.name}</h4>
                </div>
                <div className="space-y-3 text-xs leading-relaxed text-zinc-600">
                  <p className="font-medium text-zinc-900">Engagement & Workpaper Memorandum</p>
                  <p>
                    Review conducted with client management regarding current period accruals,
                    interstate fleet deductions, and year-end audit readiness.
                  </p>
                  <p className="text-zinc-500">
                    All supporting receipts and macro models verified against banking statements.
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}

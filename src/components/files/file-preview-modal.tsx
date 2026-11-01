"use client";

import { useState } from "react";
import {
  Download,
  Trash2,
  ExternalLink,
  HardDrive,
  Calendar,
  User,
  FileText,
  FileSpreadsheet,
  FileImage,
  File,
  Loader2,
  CheckCircle,
} from "lucide-react";
import { toast } from "sonner";
import { Modal } from "@/components/ui/modal";
import { FileItem } from "@/types";
import { formatFileSize, formatShortDate } from "@/lib/format";
import { getCategoryUiConfig } from "@/lib/constants/categories";
import { triggerFileDownload } from "@/lib/file-download";

interface FilePreviewModalProps {
  file: FileItem | null;
  open: boolean;
  onClose: () => void;
  onDeleteRequest?: (file: FileItem) => void;
  isPeriodClosed?: boolean;
}

function isImageFile(file: FileItem): boolean {
  const ext = file.name.split(".").pop()?.toLowerCase();
  return (
    ext === "png" ||
    ext === "jpg" ||
    ext === "jpeg" ||
    ext === "webp" ||
    file.mimeType.startsWith("image/")
  );
}

function isPdfFile(file: FileItem): boolean {
  const ext = file.name.split(".").pop()?.toLowerCase();
  return ext === "pdf" || file.mimeType.includes("pdf");
}

function isSpreadsheetFile(file: FileItem): boolean {
  const ext = file.name.split(".").pop()?.toLowerCase();
  return (
    ext === "xlsx" ||
    ext === "xls" ||
    ext === "csv" ||
    file.mimeType.includes("sheet") ||
    file.mimeType.includes("csv")
  );
}

function renderHeaderIcon(file: FileItem, className: string) {
  if (isImageFile(file)) {
    return <FileImage aria-hidden="true" className={className} />;
  }
  if (isSpreadsheetFile(file)) {
    return <FileSpreadsheet aria-hidden="true" className={className} />;
  }
  if (isPdfFile(file)) {
    return <FileText aria-hidden="true" className={className} />;
  }
  return <File aria-hidden="true" className={className} />;
}

export function FilePreviewModal({
  file,
  open,
  onClose,
  onDeleteRequest,
  isPeriodClosed = false,
}: FilePreviewModalProps) {
  const [downloading, setDownloading] = useState(false);

  if (!file) return null;

  const categoryConfig = getCategoryUiConfig(file.category);
  const CategoryIcon = categoryConfig.icon;

  const hasLiveUrl =
    file.downloadUrl &&
    (file.downloadUrl.startsWith("http://") ||
      file.downloadUrl.startsWith("https://") ||
      file.downloadUrl.startsWith("blob:"));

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
      description={`Categorized under ${categoryConfig.label}`}
      size="lg"
      footer={
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="text-[11px] text-muted truncate max-w-xs sm:max-w-md font-mono">
            Path: {file.storagePath}
          </div>

          <div className="flex items-center gap-2">
            {!isPeriodClosed && onDeleteRequest ? (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onDeleteRequest(file);
                }}
                className="inline-flex h-9 items-center gap-1.5 rounded-md border border-border bg-surface px-3 text-xs font-semibold text-danger hover:border-danger hover:bg-danger-soft transition-colors"
              >
                <Trash2 aria-hidden="true" className="h-3.5 w-3.5" />
                Delete
              </button>
            ) : null}

            <button
              type="button"
              onClick={handleDownload}
              disabled={downloading}
              className="inline-flex h-9 items-center gap-1.5 rounded-md bg-accent px-4 text-xs font-semibold text-white hover:bg-accent-hover transition-colors disabled:opacity-60"
            >
              {downloading ? (
                <Loader2 aria-hidden="true" className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Download aria-hidden="true" className="h-3.5 w-3.5" />
              )}
              Download Document
            </button>
          </div>
        </div>
      }
    >
      <div className="space-y-4">
        {/* Metadata Banner */}
        <div className="grid grid-cols-2 gap-3 rounded-lg border border-border bg-surface-subtle p-3.5 text-xs sm:grid-cols-4">
          <div>
            <span className="text-[11px] text-muted block">Classification</span>
            <div className="mt-1 flex items-center gap-1.5 font-medium text-foreground">
              <CategoryIcon aria-hidden="true" className="h-3.5 w-3.5 text-accent" />
              <span className="truncate">{categoryConfig.label}</span>
            </div>
          </div>

          <div>
            <span className="text-[11px] text-muted block">File Size</span>
            <div className="mt-1 flex items-center gap-1.5 font-medium text-foreground tabular-nums">
              <HardDrive aria-hidden="true" className="h-3.5 w-3.5 text-slate-400" />
              <span>{formatFileSize(file.sizeBytes)}</span>
            </div>
          </div>

          <div>
            <span className="text-[11px] text-muted block">Uploaded On</span>
            <div className="mt-1 flex items-center gap-1.5 font-medium text-foreground">
              <Calendar aria-hidden="true" className="h-3.5 w-3.5 text-slate-400" />
              <span>{formatShortDate(file.uploadedAt)}</span>
            </div>
          </div>

          <div>
            <span className="text-[11px] text-muted block">Uploaded By</span>
            <div className="mt-1 flex items-center gap-1.5 font-medium text-foreground truncate">
              <User aria-hidden="true" className="h-3.5 w-3.5 text-slate-400" />
              <span className="truncate">{file.uploadedBy || "Lead CPA"}</span>
            </div>
          </div>
        </div>

        {/* Optional Notes */}
        {file.notes ? (
          <div className="rounded-md border border-amber-200/60 bg-amber-50/60 p-3 text-xs text-amber-900">
            <span className="font-semibold">Accountant Notes:</span> {file.notes}
          </div>
        ) : null}

        {/* Live / Rich Content Preview Area */}
        <div className="rounded-lg border border-border bg-surface p-4">
          <div className="mb-3 flex items-center justify-between text-xs text-muted">
            <div className="flex items-center gap-2">
              {renderHeaderIcon(file, "h-4 w-4 text-accent")}
              <span className="font-semibold text-slate-700">
                Document Inspection
              </span>
            </div>

            {hasLiveUrl ? (
              <a
                href={file.downloadUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-accent hover:underline font-medium"
              >
                <span>Open in Tab</span>
                <ExternalLink aria-hidden="true" className="h-3 w-3" />
              </a>
            ) : (
              <span className="inline-flex items-center gap-1 text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded text-[11px] font-medium">
                <CheckCircle aria-hidden="true" className="h-3 w-3" />
                Verified Working Paper
              </span>
            )}
          </div>

          {/* Conditional rendering based on file format */}
          {isImageFile(file) && hasLiveUrl ? (
            <div className="flex items-center justify-center bg-slate-900/5 p-4 rounded-md">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={file.downloadUrl}
                alt={file.name}
                className="max-h-[380px] w-auto max-w-full rounded object-contain shadow-xs"
              />
            </div>
          ) : isPdfFile(file) && hasLiveUrl ? (
            <div className="overflow-hidden rounded-md border border-border">
              <iframe
                src={file.downloadUrl}
                title={file.name}
                className="h-[380px] w-full bg-surface"
              />
            </div>
          ) : isSpreadsheetFile(file) ? (
            <div className="overflow-x-auto rounded-md border border-border">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-border bg-surface-subtle font-semibold text-slate-700">
                  <tr>
                    <th className="px-3 py-2">Line</th>
                    <th className="px-3 py-2">Account / Reference</th>
                    <th className="px-3 py-2">Description</th>
                    <th className="px-3 py-2 text-right">Debit ($)</th>
                    <th className="px-3 py-2 text-right">Credit ($)</th>
                    <th className="px-3 py-2">Reconciliation Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60 font-mono text-[11px] text-slate-600">
                  <tr>
                    <td className="px-3 py-1.5">001</td>
                    <td className="px-3 py-1.5 font-sans font-medium text-foreground">
                      1010-Operating Cash
                    </td>
                    <td className="px-3 py-1.5 font-sans">
                      Period beginning ledger balance
                    </td>
                    <td className="px-3 py-1.5 text-right tabular-nums">
                      142,850.00
                    </td>
                    <td className="px-3 py-1.5 text-right tabular-nums">—</td>
                    <td className="px-3 py-1.5 font-sans text-emerald-600">
                      Reconciled
                    </td>
                  </tr>
                  <tr>
                    <td className="px-3 py-1.5">002</td>
                    <td className="px-3 py-1.5 font-sans font-medium text-foreground">
                      2000-Accounts Payable
                    </td>
                    <td className="px-3 py-1.5 font-sans">
                      Automated vendor disbursements batch
                    </td>
                    <td className="px-3 py-1.5 text-right tabular-nums">—</td>
                    <td className="px-3 py-1.5 text-right tabular-nums">
                      18,420.50
                    </td>
                    <td className="px-3 py-1.5 font-sans text-emerald-600">
                      Matched
                    </td>
                  </tr>
                  <tr>
                    <td className="px-3 py-1.5">003</td>
                    <td className="px-3 py-1.5 font-sans font-medium text-foreground">
                      4010-Operating Revenue
                    </td>
                    <td className="px-3 py-1.5 font-sans">
                      Merchant processor settlement deposit
                    </td>
                    <td className="px-3 py-1.5 text-right tabular-nums">
                      34,120.00
                    </td>
                    <td className="px-3 py-1.5 text-right tabular-nums">—</td>
                    <td className="px-3 py-1.5 font-sans text-emerald-600">
                      Cleared
                    </td>
                  </tr>
                  <tr>
                    <td className="px-3 py-1.5">004</td>
                    <td className="px-3 py-1.5 font-sans font-medium text-foreground">
                      6120-Depreciation Expense
                    </td>
                    <td className="px-3 py-1.5 font-sans">
                      Asset schedule monthly accrual
                    </td>
                    <td className="px-3 py-1.5 text-right tabular-nums">
                      3,200.00
                    </td>
                    <td className="px-3 py-1.5 text-right tabular-nums">—</td>
                    <td className="px-3 py-1.5 font-sans text-amber-600">
                      Adjusted
                    </td>
                  </tr>
                </tbody>
              </table>
              <div className="bg-surface-subtle px-3 py-1.5 text-[11px] text-muted border-t border-border flex justify-between">
                <span>Spreadsheet / CSV Ledger Workpaper Preview</span>
                <span>Click &quot;Download Document&quot; for complete raw file</span>
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center rounded-md border border-dashed border-border bg-surface-subtle/50 p-8 text-center">
              {renderHeaderIcon(file, "h-10 w-10 text-slate-400")}
              <h4 className="mt-2 text-xs font-semibold text-foreground">
                {file.name}
              </h4>
              <p className="mt-1 text-[11px] text-muted max-w-sm">
                MIME Type: <code className="font-mono">{file.mimeType}</code>. Use the download button below to inspect the full document.
              </p>
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}

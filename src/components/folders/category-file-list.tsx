"use client";

import {
  FileText,
  FileSpreadsheet,
  FileImage,
  File,
  User,
  Calendar,
  HardDrive,
  Eye,
  Download,
  Trash2,
} from "lucide-react";
import { FileItem } from "@/types";
import { formatFileSize, formatShortDate } from "@/lib/format";
import { CategoryEmptyFolder } from "./category-empty-folder";

interface CategoryFileListProps {
  files: FileItem[];
  categoryLabel: string;
  onPreview?: (file: FileItem) => void;
  onDownload?: (file: FileItem) => void;
  onDelete?: (file: FileItem) => void;
  isPeriodClosed?: boolean;
}

function getFileIcon(name: string, mimeType: string) {
  const ext = name.split(".").pop()?.toLowerCase() || "";
  if (ext === "pdf" || mimeType.includes("pdf")) {
    return {
      icon: FileText,
      color: "text-rose-600 bg-rose-50 border-rose-200/70",
    };
  }
  if (
    ext === "xlsx" ||
    ext === "xls" ||
    ext === "csv" ||
    mimeType.includes("sheet") ||
    mimeType.includes("csv")
  ) {
    return {
      icon: FileSpreadsheet,
      color: "text-emerald-600 bg-emerald-50 border-emerald-200/70",
    };
  }
  if (
    ext === "png" ||
    ext === "jpg" ||
    ext === "jpeg" ||
    ext === "webp" ||
    mimeType.includes("image")
  ) {
    return {
      icon: FileImage,
      color: "text-sky-600 bg-sky-50 border-sky-200/70",
    };
  }
  return {
    icon: File,
    color: "text-slate-600 bg-slate-100 border-slate-200",
  };
}

export function CategoryFileList({
  files,
  categoryLabel,
  onPreview,
  onDownload,
  onDelete,
  isPeriodClosed = false,
}: CategoryFileListProps) {
  if (files.length === 0) {
    return <CategoryEmptyFolder categoryLabel={categoryLabel} />;
  }

  return (
    <div className="space-y-2">
      {files.map((file) => {
        const { icon: FileTypeIcon, color: iconColor } = getFileIcon(
          file.name,
          file.mimeType
        );

        return (
          <div
            key={file.id}
            className="group flex flex-col gap-2 rounded-lg border border-border bg-surface px-4 py-3 text-xs transition-colors hover:border-slate-300 hover:bg-surface-subtle/50 sm:flex-row sm:items-center sm:justify-between"
          >
            {/* Left: Icon and Filename */}
            <div className="flex items-center gap-3 min-w-0">
              <div
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-md border ${iconColor}`}
              >
                <FileTypeIcon aria-hidden="true" className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <span className="font-semibold text-foreground group-hover:text-accent transition-colors truncate block max-w-xs sm:max-w-sm">
                  {file.name}
                </span>
                {file.notes ? (
                  <p className="text-[11px] text-muted truncate max-w-xs sm:max-w-sm mt-0.5">
                    {file.notes}
                  </p>
                ) : null}
              </div>
            </div>

            {/* Right: Meta Details & Actions */}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-[11px] text-muted sm:shrink-0">
              <span className="inline-flex items-center gap-1 tabular-nums">
                <HardDrive aria-hidden="true" className="h-3 w-3 text-slate-400" />
                {formatFileSize(file.sizeBytes)}
              </span>

              <span className="inline-flex items-center gap-1">
                <Calendar aria-hidden="true" className="h-3 w-3 text-slate-400" />
                {formatShortDate(file.uploadedAt)}
              </span>

              {file.uploadedBy ? (
                <span className="inline-flex items-center gap-1">
                  <User aria-hidden="true" className="h-3 w-3 text-slate-400" />
                  {file.uploadedBy}
                </span>
              ) : null}

              {/* Action Toolbar */}
              <div className="flex items-center gap-1 border-l border-border pl-2 sm:pl-3">
                {onPreview ? (
                  <button
                    type="button"
                    onClick={() => onPreview(file)}
                    title="Preview working paper"
                    aria-label={`Preview ${file.name}`}
                    className="rounded p-1 text-slate-500 hover:bg-surface-subtle hover:text-accent transition-colors"
                  >
                    <Eye aria-hidden="true" className="h-3.5 w-3.5" />
                  </button>
                ) : null}

                {onDownload ? (
                  <button
                    type="button"
                    onClick={() => onDownload(file)}
                    title="Download working paper"
                    aria-label={`Download ${file.name}`}
                    className="rounded p-1 text-slate-500 hover:bg-surface-subtle hover:text-accent transition-colors"
                  >
                    <Download aria-hidden="true" className="h-3.5 w-3.5" />
                  </button>
                ) : null}

                {onDelete ? (
                  <button
                    type="button"
                    onClick={() => onDelete(file)}
                    disabled={isPeriodClosed}
                    title={isPeriodClosed ? "Period closed" : "Delete working paper"}
                    aria-label={`Delete ${file.name}`}
                    className={`rounded p-1 transition-colors ${
                      isPeriodClosed
                        ? "cursor-not-allowed opacity-30 text-slate-400"
                        : "text-slate-500 hover:bg-danger-soft hover:text-danger"
                    }`}
                  >
                    <Trash2 aria-hidden="true" className="h-3.5 w-3.5" />
                  </button>
                ) : null}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

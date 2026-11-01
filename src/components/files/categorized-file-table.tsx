"use client";

import {
  FileText,
  FileSpreadsheet,
  FileImage,
  File,
  Eye,
  Download,
  Trash2,
  FolderTree,
  SearchX,
} from "lucide-react";
import { FileItem } from "@/types";
import { formatFileSize, formatShortDate } from "@/lib/format";
import { getCategoryUiConfig } from "@/lib/constants/categories";

interface CategorizedFileTableProps {
  files: FileItem[];
  totalFileCount: number;
  searchQuery: string;
  onResetToFolderTree: () => void;
  onPreview: (file: FileItem) => void;
  onDownload: (file: FileItem) => void;
  onDelete: (file: FileItem) => void;
  isPeriodClosed?: boolean;
}

function getFileTypeIcon(name: string, mimeType: string) {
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

export function CategorizedFileTable({
  files,
  totalFileCount,
  searchQuery,
  onResetToFolderTree,
  onPreview,
  onDownload,
  onDelete,
  isPeriodClosed = false,
}: CategorizedFileTableProps) {
  if (files.length === 0) {
    return (
      <div className="rounded-xl border border-border bg-surface p-12 text-center shadow-xs">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-400">
          <SearchX aria-hidden="true" className="h-6 w-6" />
        </div>
        <h3 className="mt-3 text-sm font-semibold text-foreground">
          No matching files found
        </h3>
        <p className="mt-1 text-xs text-muted max-w-sm mx-auto">
          {searchQuery
            ? `No working papers match "${searchQuery}" in this period.`
            : "No documents filed under the selected category."}
        </p>
        <div className="mt-5">
          <button
            type="button"
            onClick={onResetToFolderTree}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border-strong bg-surface px-4 py-2 text-xs font-semibold text-foreground transition-colors hover:bg-surface-subtle"
          >
            <FolderTree aria-hidden="true" className="h-3.5 w-3.5 text-slate-500" />
            <span>Reset to Folder Tree</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-xl border border-border bg-surface shadow-xs">
      {/* Table Summary Header */}
      <div className="flex flex-col gap-2 border-b border-border bg-surface-subtle/50 px-5 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="text-xs text-muted">
          Showing <strong className="text-foreground tabular-nums">{files.length}</strong> of{" "}
          <span className="tabular-nums font-semibold text-foreground">{totalFileCount}</span> files
        </div>

        <button
          type="button"
          onClick={onResetToFolderTree}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent hover:underline"
        >
          <FolderTree aria-hidden="true" className="h-3.5 w-3.5" />
          <span>Reset to Folder Tree</span>
        </button>
      </div>

      {/* Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-border bg-surface-subtle/80 font-semibold text-slate-700">
            <tr>
              <th className="px-4 py-3 sm:px-6">Document Name</th>
              <th className="px-4 py-3">Category</th>
              <th className="px-4 py-3">Size</th>
              <th className="px-4 py-3 hidden md:table-cell">Uploaded Date</th>
              <th className="px-4 py-3 hidden lg:table-cell">Uploaded By</th>
              <th className="px-4 py-3 text-right sm:px-6">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {files.map((file) => {
              const { icon: FileTypeIcon, color: iconColor } = getFileTypeIcon(
                file.name,
                file.mimeType
              );
              const categoryConfig = getCategoryUiConfig(file.category);

              return (
                <tr
                  key={file.id}
                  className="group transition-colors hover:bg-surface-subtle/40"
                >
                  {/* File Name */}
                  <td className="px-4 py-3 sm:px-6">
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
                  </td>

                  {/* Category Badge */}
                  <td className="px-4 py-3 whitespace-nowrap">
                    <span
                      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium ${categoryConfig.badgeColor}`}
                    >
                      {categoryConfig.label}
                    </span>
                  </td>

                  {/* Size */}
                  <td className="px-4 py-3 whitespace-nowrap tabular-nums text-muted">
                    {formatFileSize(file.sizeBytes)}
                  </td>

                  {/* Upload Date */}
                  <td className="px-4 py-3 whitespace-nowrap text-muted hidden md:table-cell">
                    {formatShortDate(file.uploadedAt)}
                  </td>

                  {/* Uploader */}
                  <td className="px-4 py-3 whitespace-nowrap text-muted hidden lg:table-cell">
                    {file.uploadedBy || "Lead CPA"}
                  </td>

                  {/* Row Actions */}
                  <td className="px-4 py-3 whitespace-nowrap text-right sm:px-6">
                    <div className="flex items-center justify-end gap-1">
                      <button
                        type="button"
                        onClick={() => onPreview(file)}
                        title="Preview working paper"
                        aria-label={`Preview ${file.name}`}
                        className="rounded p-1.5 text-slate-500 hover:bg-surface-subtle hover:text-accent transition-colors"
                      >
                        <Eye aria-hidden="true" className="h-4 w-4" />
                      </button>

                      <button
                        type="button"
                        onClick={() => onDownload(file)}
                        title="Download working paper"
                        aria-label={`Download ${file.name}`}
                        className="rounded p-1.5 text-slate-500 hover:bg-surface-subtle hover:text-accent transition-colors"
                      >
                        <Download aria-hidden="true" className="h-4 w-4" />
                      </button>

                      <button
                        type="button"
                        onClick={() => onDelete(file)}
                        disabled={isPeriodClosed}
                        title={isPeriodClosed ? "Period closed" : "Delete working paper"}
                        aria-label={`Delete ${file.name}`}
                        className={`rounded p-1.5 transition-colors ${
                          isPeriodClosed
                            ? "cursor-not-allowed opacity-30 text-slate-400"
                            : "text-slate-500 hover:bg-danger-soft hover:text-danger"
                        }`}
                      >
                        <Trash2 aria-hidden="true" className="h-4 w-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

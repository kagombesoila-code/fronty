"use client";

import { useMemo, useState } from "react";
import { FolderTree, Info } from "lucide-react";
import { toast } from "sonner";
import { FileCategory, FileItem, MonthProject } from "@/types";
import {
  CATEGORY_ORDER,
  getCategoryUiConfig,
} from "@/lib/constants/categories";
import { CategoryFolderRow } from "./category-folder-row";
import { CategoryFileList } from "./category-file-list";
import { FileExplorerToolbar } from "@/components/files/file-explorer-toolbar";
import { CategorizedFileTable } from "@/components/files/categorized-file-table";
import { UploadFilesModal } from "@/components/files/upload-files-modal";
import { FilePreviewModal } from "@/components/files/file-preview-modal";
import { DeleteFileModal } from "@/components/files/delete-file-modal";
import { FileDropzone } from "@/components/files/file-dropzone";
import { triggerFileDownload } from "@/lib/file-download";

interface CategoryFolderExplorerProps {
  monthProject: MonthProject;
  files: FileItem[];
  clientName?: string;
  onRefreshFiles?: () => void;
}

export function CategoryFolderExplorer({
  monthProject,
  files,
  clientName = "Client",
  onRefreshFiles,
}: CategoryFolderExplorerProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<FileCategory | "all">(
    "all"
  );
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
  const [previewFile, setPreviewFile] = useState<FileItem | null>(null);
  const [deleteFile, setDeleteFile] = useState<FileItem | null>(null);

  const isPeriodClosed = monthProject.status === "closed";

  // Compute file count per category
  const fileCountMap = useMemo(() => {
    const map: Record<FileCategory, number> = {
      bank_statements: 0,
      invoices: 0,
      receipts: 0,
      payroll: 0,
      tax: 0,
      general: 0,
    };

    for (const f of files) {
      if (map[f.category] !== undefined) {
        map[f.category] += 1;
      }
    }
    return map;
  }, [files]);

  // Default expansion: first category with files, otherwise bank_statements
  const defaultCategory = useMemo<FileCategory>(() => {
    for (const cat of CATEGORY_ORDER) {
      if ((fileCountMap[cat] ?? 0) > 0) {
        return cat;
      }
    }
    return "bank_statements";
  }, [fileCountMap]);

  // Single-expanded accordion state
  const [expandedCategoryId, setExpandedCategoryId] = useState<FileCategory | null>(
    () => defaultCategory
  );

  const handleToggle = (category: FileCategory) => {
    setExpandedCategoryId((prev) => (prev === category ? null : category));
  };

  const totalFiles = files.length;

  // Filtered files for search & quick-filter view
  const filteredFiles = useMemo(() => {
    return files.filter((f) => {
      const matchesCategory =
        selectedCategory === "all" || f.category === selectedCategory;
      if (!matchesCategory) return false;

      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      const nameMatch = f.name.toLowerCase().includes(q);
      const notesMatch = f.notes?.toLowerCase().includes(q) ?? false;
      const uploaderMatch = f.uploadedBy?.toLowerCase().includes(q) ?? false;
      return nameMatch || notesMatch || uploaderMatch;
    });
  }, [files, selectedCategory, searchQuery]);

  const isFilterViewActive =
    searchQuery.trim() !== "" || selectedCategory !== "all";

  const handleDownload = async (file: FileItem) => {
    try {
      await triggerFileDownload(file);
      toast.success("Download started", {
        description: `Downloading ${file.name}`,
      });
    } catch {
      toast.error("Failed to start download. Please try again.");
    }
  };

  const handleResetToFolderTree = () => {
    setSearchQuery("");
    setSelectedCategory("all");
  };

  return (
    <div className="space-y-4">
      {/* Search & Filter Toolbar */}
      <FileExplorerToolbar
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        selectedCategory={selectedCategory}
        onCategoryChange={setSelectedCategory}
        categoryCounts={fileCountMap}
        totalCount={totalFiles}
        isPeriodClosed={isPeriodClosed}
        onOpenUploadModal={() => setIsUploadModalOpen(true)}
      />

      {/* Adaptive View: Filtered Table vs. Collapsible Folder Explorer */}
      {isFilterViewActive ? (
        <CategorizedFileTable
          files={filteredFiles}
          totalFileCount={totalFiles}
          searchQuery={searchQuery}
          onResetToFolderTree={handleResetToFolderTree}
          onPreview={(f) => setPreviewFile(f)}
          onDownload={handleDownload}
          onDelete={(f) => setDeleteFile(f)}
          isPeriodClosed={isPeriodClosed}
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-border bg-surface shadow-xs">
          {/* Explorer Header */}
          <div className="flex flex-col gap-2 border-b border-border bg-surface-subtle/50 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <div className="flex items-center gap-2.5">
              <div className="flex h-7 w-7 items-center justify-center rounded-md bg-accent-soft text-accent">
                <FolderTree aria-hidden="true" className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-sm font-semibold tracking-tight text-foreground">
                  Accounting Folder Explorer
                </h2>
                <p className="text-xs text-muted">
                  Windows file system-inspired directory of standardized working paper classifications
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 text-xs text-muted">
              <span className="tabular-nums font-semibold text-foreground">
                {totalFiles}
              </span>{" "}
              files indexed in {monthProject.periodLabel}
            </div>
          </div>

          {/* Accordion List */}
          <div className="divide-y divide-border">
            {CATEGORY_ORDER.map((category) => {
              const config = getCategoryUiConfig(category);
              const isExpanded = expandedCategoryId === category;
              const count = fileCountMap[category] ?? 0;
              const categoryFiles = files.filter((f) => f.category === category);

              return (
                <div
                  key={category}
                  className={`transition-colors ${
                    isExpanded ? "bg-surface-subtle/20" : ""
                  }`}
                >
                  {/* Folder Row Header Primitive */}
                  <CategoryFolderRow
                    categoryConfig={config}
                    isExpanded={isExpanded}
                    fileCount={count}
                    onToggle={() => handleToggle(category)}
                  />

                  {/* Collapsible Panel Content */}
                  {isExpanded ? (
                    <div
                      id={`category-panel-${category}`}
                      role="region"
                      aria-labelledby={`category-header-${category}`}
                      className="border-t border-border/70 bg-surface-subtle/40 px-4 py-4 sm:px-6 sm:py-5 animate-in fade-in-50 duration-150 space-y-4"
                    >
                      <div className="flex items-center justify-between text-xs text-muted">
                        <span className="font-semibold text-slate-700">
                          Contents of /{config.label}
                        </span>
                        <span>
                          {count} {count === 1 ? "document" : "documents"}
                        </span>
                      </div>

                      {/* File Items in this Category */}
                      <CategoryFileList
                        files={categoryFiles}
                        categoryLabel={config.label}
                        onPreview={(f) => setPreviewFile(f)}
                        onDownload={handleDownload}
                        onDelete={(f) => setDeleteFile(f)}
                        isPeriodClosed={isPeriodClosed}
                      />

                      {/* Inline Dropzone for direct folder uploads */}
                      <div className="pt-2 border-t border-border/60">
                        <FileDropzone
                          category={category}
                          clientId={monthProject.clientId}
                          monthProjectId={monthProject.id}
                          disabled={isPeriodClosed}
                          compact
                          onUploadComplete={() => onRefreshFiles?.()}
                        />
                      </div>
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>

          {/* Explorer Footer Helper */}
          <div className="flex items-center gap-2 border-t border-border bg-surface-subtle/30 px-5 py-3 text-[11px] text-muted">
            <Info aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-slate-400" />
            <span>
              Clicking any category expands its folder while automatically collapsing other folders. Drop files directly into the expanded folder to upload.
            </span>
          </div>
        </div>
      )}

      {/* Global Upload Modal */}
      <UploadFilesModal
        open={isUploadModalOpen}
        onClose={() => setIsUploadModalOpen(false)}
        clientId={monthProject.clientId}
        monthProjectId={monthProject.id}
        defaultCategory={expandedCategoryId || "bank_statements"}
        periodLabel={monthProject.periodLabel}
        clientName={clientName}
        onSuccess={() => onRefreshFiles?.()}
      />

      {/* Preview Modal */}
      <FilePreviewModal
        file={previewFile}
        open={Boolean(previewFile)}
        onClose={() => setPreviewFile(null)}
        onDeleteRequest={(f) => setDeleteFile(f)}
        isPeriodClosed={isPeriodClosed}
      />

      {/* Delete Confirmation Modal */}
      <DeleteFileModal
        file={deleteFile}
        open={Boolean(deleteFile)}
        onClose={() => setDeleteFile(null)}
        onSuccess={() => onRefreshFiles?.()}
      />
    </div>
  );
}

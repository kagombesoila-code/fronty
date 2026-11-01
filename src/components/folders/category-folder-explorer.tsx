"use client";

import { useMemo, useState } from "react";
import { FolderTree, Info } from "lucide-react";
import { FileCategory, FileItem, MonthProject } from "@/types";
import {
  CATEGORY_ORDER,
  getCategoryUiConfig,
} from "@/lib/constants/categories";
import { CategoryFolderRow } from "./category-folder-row";
import { CategoryFileList } from "./category-file-list";

interface CategoryFolderExplorerProps {
  monthProject: MonthProject;
  files: FileItem[];
}

export function CategoryFolderExplorer({
  monthProject,
  files,
}: CategoryFolderExplorerProps) {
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

  return (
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
              className={`transition-colors ${isExpanded ? "bg-surface-subtle/20" : ""}`}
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
                  className="border-t border-border/70 bg-surface-subtle/40 px-4 py-4 sm:px-6 sm:py-5 animate-in fade-in-50 duration-150"
                >
                  <div className="mb-3 flex items-center justify-between text-xs text-muted">
                    <span className="font-semibold text-slate-700">
                      Contents of /{config.label}
                    </span>
                    <span>
                      {count} {count === 1 ? "document" : "documents"}
                    </span>
                  </div>

                  <CategoryFileList
                    files={categoryFiles}
                    categoryLabel={config.label}
                  />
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
          Clicking any category expands its folder while automatically collapsing other folders to keep focus on one classification.
        </span>
      </div>
    </div>
  );
}

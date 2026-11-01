"use client";

import { ChevronDown, ChevronRight, Folder, FolderOpen } from "lucide-react";
import { CategoryUiConfig } from "@/lib/constants/categories";
import { cn } from "@/lib/utils";

interface CategoryFolderRowProps {
  categoryConfig: CategoryUiConfig;
  isExpanded: boolean;
  fileCount: number;
  onToggle: () => void;
}

export function CategoryFolderRow({
  categoryConfig,
  isExpanded,
  fileCount,
  onToggle,
}: CategoryFolderRowProps) {
  const CategoryIcon = categoryConfig.icon;

  return (
    <button
      type="button"
      id={`category-header-${categoryConfig.id}`}
      aria-expanded={isExpanded}
      aria-controls={`category-panel-${categoryConfig.id}`}
      onClick={onToggle}
      className={cn(
        "group flex w-full items-center justify-between gap-4 px-4 py-3.5 text-left transition-colors sm:px-5",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-inset",
        isExpanded
          ? "bg-surface-subtle/80 font-medium"
          : "hover:bg-surface-subtle/50"
      )}
    >
      {/* Left: Folder icons & Category text */}
      <div className="flex items-center gap-3.5 min-w-0">
        {/* Windows Explorer Folder Icon indicator */}
        <div className="relative flex shrink-0 items-center justify-center">
          {isExpanded ? (
            <FolderOpen
              aria-hidden="true"
              className="h-5 w-5 text-amber-500 transition-transform group-hover:scale-105"
            />
          ) : (
            <Folder
              aria-hidden="true"
              className="h-5 w-5 text-amber-500/80 transition-transform group-hover:scale-105"
            />
          )}

          {/* Micro Category Icon in corner */}
          <span
            className={cn(
              "absolute -bottom-1 -right-1 flex h-3.5 w-3.5 items-center justify-center rounded-full border bg-surface text-[9px]",
              categoryConfig.badgeColor
            )}
          >
            <CategoryIcon aria-hidden="true" className="h-2 w-2" />
          </span>
        </div>

        {/* Text */}
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span
              className={cn(
                "text-sm font-semibold tracking-tight transition-colors",
                isExpanded ? "text-foreground" : "text-slate-700 group-hover:text-foreground"
              )}
            >
              {categoryConfig.label}
            </span>
          </div>
          <p className="line-clamp-1 text-xs text-muted">
            {categoryConfig.description}
          </p>
        </div>
      </div>

      {/* Right: File count badge & Chevron */}
      <div className="flex shrink-0 items-center gap-3">
        <span
          className={cn(
            "rounded-md px-2 py-0.5 text-xs font-semibold tabular-nums",
            fileCount > 0
              ? "bg-accent-soft text-accent"
              : "bg-surface-subtle text-slate-400"
          )}
        >
          {fileCount} {fileCount === 1 ? "file" : "files"}
        </span>

        {isExpanded ? (
          <ChevronDown
            aria-hidden="true"
            className="h-4 w-4 text-slate-500 transition-transform"
          />
        ) : (
          <ChevronRight
            aria-hidden="true"
            className="h-4 w-4 text-slate-400 transition-transform group-hover:text-slate-600"
          />
        )}
      </div>
    </button>
  );
}

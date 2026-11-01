"use client";

import { Search, X, Plus, Lock } from "lucide-react";
import { FileCategory } from "@/types";
import {
  CATEGORY_ORDER,
  getCategoryUiConfig,
} from "@/lib/constants/categories";

interface FileExplorerToolbarProps {
  searchQuery: string;
  onSearchChange: (query: string) => void;
  selectedCategory: FileCategory | "all";
  onCategoryChange: (category: FileCategory | "all") => void;
  categoryCounts: Record<FileCategory, number>;
  totalCount: number;
  isPeriodClosed: boolean;
  onOpenUploadModal: () => void;
}

export function FileExplorerToolbar({
  searchQuery,
  onSearchChange,
  selectedCategory,
  onCategoryChange,
  categoryCounts,
  totalCount,
  isPeriodClosed,
  onOpenUploadModal,
}: FileExplorerToolbarProps) {
  return (
    <div className="space-y-3">
      {/* Top Bar: Search Input & Action Button */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        {/* Search Box */}
        <div className="relative flex-1">
          <Search
            aria-hidden="true"
            className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search files by name, notes, or uploader..."
            className="h-10 w-full rounded-lg border border-border-strong bg-surface pl-9 pr-9 text-xs text-foreground placeholder:text-slate-400 transition-colors hover:border-slate-400 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
          />
          {searchQuery ? (
            <button
              type="button"
              onClick={() => onSearchChange("")}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-foreground"
            >
              <X aria-hidden="true" className="h-3.5 w-3.5" />
            </button>
          ) : null}
        </div>

        {/* Upload Button */}
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={onOpenUploadModal}
            disabled={isPeriodClosed}
            className={`inline-flex h-10 items-center justify-center gap-2 rounded-lg px-4 text-xs font-semibold shadow-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
              isPeriodClosed
                ? "cursor-not-allowed border border-border bg-slate-100 text-slate-400"
                : "bg-accent text-white hover:bg-accent-hover"
            }`}
          >
            {isPeriodClosed ? (
              <>
                <Lock aria-hidden="true" className="h-4 w-4" />
                <span>Period Closed</span>
              </>
            ) : (
              <>
                <Plus aria-hidden="true" className="h-4 w-4" />
                <span>Upload Files</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Category Filter Pills */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs no-scrollbar">
        {/* All Folders Pill */}
        <button
          type="button"
          onClick={() => onCategoryChange("all")}
          className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 font-medium transition-all ${
            selectedCategory === "all"
              ? "bg-foreground text-white shadow-2xs"
              : "border border-border bg-surface text-slate-600 hover:border-slate-300 hover:text-foreground"
          }`}
        >
          <span>All Folders</span>
          <span
            className={`rounded-full px-1.5 py-0.2 text-[10px] tabular-nums ${
              selectedCategory === "all"
                ? "bg-white/20 text-white"
                : "bg-slate-100 text-slate-500"
            }`}
          >
            {totalCount}
          </span>
        </button>

        {/* 6 Category Pills */}
        {CATEGORY_ORDER.map((category) => {
          const config = getCategoryUiConfig(category);
          const count = categoryCounts[category] ?? 0;
          const isSelected = selectedCategory === category;

          return (
            <button
              key={category}
              type="button"
              onClick={() => onCategoryChange(category)}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 font-medium transition-all ${
                isSelected
                  ? "bg-accent text-white shadow-2xs"
                  : "border border-border bg-surface text-slate-600 hover:border-slate-300 hover:text-foreground"
              }`}
            >
              <span>{config.label}</span>
              <span
                className={`rounded-full px-1.5 py-0.2 text-[10px] tabular-nums ${
                  isSelected
                    ? "bg-white/20 text-white"
                    : "bg-slate-100 text-slate-500"
                }`}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

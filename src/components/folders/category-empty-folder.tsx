"use client";

import { FolderOpen } from "lucide-react";

interface CategoryEmptyFolderProps {
  categoryLabel: string;
}

export function CategoryEmptyFolder({ categoryLabel }: CategoryEmptyFolderProps) {
  return (
    <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-border bg-surface-subtle/50 px-6 py-6 text-center sm:py-8">
      <div className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 text-slate-400">
        <FolderOpen aria-hidden="true" className="h-5 w-5" />
      </div>
      <h4 className="mt-2.5 text-xs font-semibold text-foreground">
        No documents stored in {categoryLabel} yet
      </h4>
      <p className="mt-1 max-w-xs text-[11px] leading-relaxed text-muted">
        This folder container is empty for this monthly accounting period.
      </p>
    </div>
  );
}

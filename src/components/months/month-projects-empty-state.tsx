"use client";

import { CalendarPlus } from "lucide-react";

interface MonthProjectsEmptyStateProps {
  onAdd: () => void;
}

export function MonthProjectsEmptyState({ onAdd }: MonthProjectsEmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-border bg-surface px-6 py-12 text-center sm:py-16">
      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-accent-soft text-accent">
        <CalendarPlus aria-hidden="true" className="h-6 w-6" />
      </div>
      <h3 className="mt-4 text-base font-semibold text-foreground">
        No monthly cycles created yet
      </h3>
      <p className="mt-1.5 max-w-sm text-sm leading-relaxed text-muted">
        Start by creating the first monthly accounting period for this client to
        organize statements, invoices, and reconciliation files.
      </p>
      <button
        type="button"
        onClick={onAdd}
        className="mt-6 inline-flex h-9 items-center justify-center gap-2 rounded-md bg-accent px-4 text-sm font-medium text-white transition-colors hover:bg-accent-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2"
      >
        <CalendarPlus aria-hidden="true" className="h-4 w-4" />
        Create Month Project
      </button>
    </div>
  );
}

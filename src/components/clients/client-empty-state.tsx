"use client";

import { Plus, RotateCcw } from "lucide-react";
import { ClientStatusFilter } from "./client-toolbar";

interface ClientEmptyStateProps {
  hasClients: boolean;
  query: string;
  status: ClientStatusFilter;
  onAdd: () => void;
  onResetFilters: () => void;
}

export function ClientEmptyState({
  hasClients,
  query,
  status,
  onAdd,
  onResetFilters,
}: ClientEmptyStateProps) {
  if (!hasClients) {
    return (
      <div className="rounded-lg border border-border bg-surface px-6 py-16 text-center">
        <h2 className="text-lg font-semibold tracking-tight text-foreground">
          No clients yet
        </h2>
        <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-muted">
          Add the firm&apos;s first client to start organizing month-end close
          cycles, source documents, and fiscal details in one place.
        </p>
        <button
          type="button"
          onClick={onAdd}
          className="mt-6 inline-flex h-10 items-center justify-center gap-2 rounded-md bg-accent px-4 text-sm font-medium text-white transition-colors hover:bg-accent-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2"
        >
          <Plus aria-hidden="true" className="h-4 w-4" />
          Add client
        </button>
      </div>
    );
  }

  const statusLabel =
    status === "active" ? "active" : status === "archived" ? "archived" : "";

  return (
    <div className="rounded-lg border border-border bg-surface px-6 py-16 text-center">
      <h2 className="text-lg font-semibold tracking-tight text-foreground">
        {query
          ? `No clients match “${query}”`
          : `No ${statusLabel} clients in the portfolio`}
      </h2>
      <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-muted">
        {query
          ? "Try a different business name, contact, email, or tax ID. You can also clear the status filter."
          : "Switch the status filter to see the rest of the client portfolio."}
      </p>
      <button
        type="button"
        onClick={onResetFilters}
        className="mt-6 inline-flex h-10 items-center justify-center gap-2 rounded-md border border-border-strong bg-surface px-4 text-sm font-medium text-foreground transition-colors hover:bg-surface-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2"
      >
        <RotateCcw aria-hidden="true" className="h-4 w-4" />
        Reset filters
      </button>
    </div>
  );
}

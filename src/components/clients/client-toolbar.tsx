"use client";

import { LayoutList, Search, Table, X } from "lucide-react";
import { ClientStatus } from "@/types";
import { cn } from "@/lib/utils";

export type ClientStatusFilter = ClientStatus | "all";
export type ClientViewMode = "list" | "table";

interface ClientToolbarProps {
  query: string;
  onQueryChange: (value: string) => void;
  status: ClientStatusFilter;
  onStatusChange: (status: ClientStatusFilter) => void;
  counts: Record<ClientStatusFilter, number>;
  view: ClientViewMode;
  onViewChange: (view: ClientViewMode) => void;
}

const FILTERS: Array<{ id: ClientStatusFilter; label: string }> = [
  { id: "all", label: "All" },
  { id: "active", label: "Active" },
  { id: "archived", label: "Archived" },
];

export function ClientToolbar({
  query,
  onQueryChange,
  status,
  onStatusChange,
  counts,
  view,
  onViewChange,
}: ClientToolbarProps) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <div className="relative w-full sm:w-80">
        <label htmlFor="client-search" className="sr-only">
          Search clients
        </label>
        <Search
          aria-hidden="true"
          className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
        />
        <input
          id="client-search"
          type="search"
          value={query}
          onChange={(event) => onQueryChange(event.target.value)}
          placeholder="Search name, contact, email, or tax ID"
          className="h-10 w-full rounded-md border border-border-strong bg-surface pl-9 pr-9 text-sm text-foreground transition-colors placeholder:text-slate-400 hover:border-slate-400 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/25 [&::-webkit-search-cancel-button]:hidden"
        />
        {query ? (
          <button
            type="button"
            onClick={() => onQueryChange("")}
            aria-label="Clear search"
            className="absolute right-2 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded text-slate-400 transition-colors hover:bg-surface-subtle hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <X aria-hidden="true" className="h-3.5 w-3.5" />
          </button>
        ) : null}
      </div>

      <div
        role="group"
        aria-label="Filter clients by status"
        className="inline-flex w-fit rounded-md bg-surface-subtle p-1"
      >
        {FILTERS.map((filter) => {
          const isSelected = status === filter.id;
          return (
            <button
              key={filter.id}
              type="button"
              aria-pressed={isSelected}
              onClick={() => onStatusChange(filter.id)}
              className={cn(
                "inline-flex h-8 items-center gap-1.5 rounded px-2.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
                isSelected
                  ? "bg-foreground text-white"
                  : "text-muted hover:text-foreground"
              )}
            >
              {filter.label}
              <span
                className={cn(
                  "tabular-nums",
                  isSelected ? "text-slate-300" : "text-slate-400"
                )}
              >
                {counts[filter.id]}
              </span>
            </button>
          );
        })}
      </div>

      <div
        role="group"
        aria-label="Client view mode"
        className="ml-auto inline-flex w-fit rounded-md border border-border bg-surface p-0.5"
      >
        <button
          type="button"
          aria-label="List view"
          aria-pressed={view === "list"}
          title="List view"
          onClick={() => onViewChange("list")}
          className={cn(
            "flex h-8 w-9 items-center justify-center rounded transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
            view === "list"
              ? "bg-foreground text-white"
              : "text-muted hover:text-foreground"
          )}
        >
          <LayoutList aria-hidden="true" className="h-4 w-4" />
        </button>
        <button
          type="button"
          aria-label="Table view"
          aria-pressed={view === "table"}
          title="Table view"
          onClick={() => onViewChange("table")}
          className={cn(
            "flex h-8 w-9 items-center justify-center rounded transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
            view === "table"
              ? "bg-foreground text-white"
              : "text-muted hover:text-foreground"
          )}
        >
          <Table aria-hidden="true" className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

"use client";

import { useMemo } from "react";
import Link from "next/link";
import { Calendar, ChevronRight, FileText } from "lucide-react";
import { MonthProject } from "@/types";
import { formatShortDate } from "@/lib/format";
import { MonthStatusBadge } from "./month-status-badge";
import { MonthProjectsEmptyState } from "./month-projects-empty-state";

interface MonthProjectsListProps {
  clientId: string;
  projects: MonthProject[];
  onAdd: () => void;
}

export function MonthProjectsList({
  clientId,
  projects,
  onAdd,
}: MonthProjectsListProps) {
  // Sort descending: newest year and month first
  const sortedProjects = useMemo(() => {
    return [...projects].sort((a, b) => {
      const valA = a.year * 12 + a.month;
      const valB = b.year * 12 + b.month;
      return valB - valA;
    });
  }, [projects]);

  if (sortedProjects.length === 0) {
    return <MonthProjectsEmptyState onAdd={onAdd} />;
  }

  return (
    <div className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-surface shadow-xs">
      {sortedProjects.map((project) => {
        const fileCount = project.fileCounts?.total ?? 0;
        const targetDate = project.targetCloseDate
          ? formatShortDate(project.targetCloseDate)
          : null;

        // Use periodKey for clean URLs (e.g. 2026-10), while keeping compatibility with project.id
        const routeId = project.periodKey || project.id;

        return (
          <Link
            key={project.id}
            href={`/clients/${clientId}/months/${routeId}`}
            className="group flex flex-col gap-3 p-4 transition-colors hover:bg-surface-subtle/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-inset sm:flex-row sm:items-center sm:justify-between sm:px-6 sm:py-4"
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-border bg-surface-subtle text-slate-500 transition-colors group-hover:border-accent/30 group-hover:bg-accent-soft group-hover:text-accent">
                <Calendar aria-hidden="true" className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="text-base font-semibold text-foreground group-hover:text-accent transition-colors">
                    {project.periodLabel}
                  </span>
                  <MonthStatusBadge status={project.status} size="sm" />
                </div>
                {targetDate ? (
                  <p className="mt-0.5 text-xs text-muted">
                    Target close:{" "}
                    <span className="font-medium text-slate-700">
                      {targetDate}
                    </span>
                  </p>
                ) : null}
              </div>
            </div>

            <div className="flex items-center justify-between gap-4 sm:justify-end">
              <div className="flex items-center gap-1.5 rounded-md bg-surface-subtle px-2.5 py-1 text-xs font-medium text-slate-600 tabular-nums">
                <FileText aria-hidden="true" className="h-3.5 w-3.5 text-slate-400" />
                <span>
                  {fileCount} {fileCount === 1 ? "document" : "documents"}
                </span>
              </div>

              <div className="flex items-center gap-1 text-xs font-medium text-muted group-hover:text-accent">
                <span className="hidden sm:inline">Open Workspace</span>
                <ChevronRight
                  aria-hidden="true"
                  className="h-4 w-4 transition-transform group-hover:translate-x-0.5 text-slate-400 group-hover:text-accent"
                />
              </div>
            </div>
          </Link>
        );
      })}
    </div>
  );
}

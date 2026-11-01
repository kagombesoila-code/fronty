"use client";

import Link from "next/link";
import { ArrowLeft, Calendar, FileText, Lock } from "lucide-react";
import { Client, MonthProject, MonthProjectStatus } from "@/types";
import { formatShortDate } from "@/lib/format";
import { MonthStatusDropdown } from "./month-status-dropdown";

interface MonthWorkspaceHeaderProps {
  client: Client;
  monthProject: MonthProject;
  onStatusChange: (newStatus: MonthProjectStatus) => void;
  isUpdatingStatus?: boolean;
}

export function MonthWorkspaceHeader({
  client,
  monthProject,
  onStatusChange,
  isUpdatingStatus = false,
}: MonthWorkspaceHeaderProps) {
  const fileCount = monthProject.fileCounts?.total ?? 0;
  const targetDate = monthProject.targetCloseDate
    ? formatShortDate(monthProject.targetCloseDate)
    : null;

  return (
    <div className="rounded-xl border border-border bg-surface p-6 shadow-xs sm:p-8">
      {/* Back to Client Link */}
      <div className="mb-4">
        <Link
          href={`/clients/${client.id}`}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-muted transition-colors hover:text-foreground"
        >
          <ArrowLeft aria-hidden="true" className="h-3.5 w-3.5" />
          Back to {client.name}
        </Link>
      </div>

      <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
              {monthProject.periodLabel}
            </h1>
            <span className="rounded-md bg-accent-soft px-2.5 py-1 text-xs font-semibold text-accent">
              Workspace
            </span>
            {monthProject.status === "closed" ? (
              <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700">
                <Lock aria-hidden="true" className="h-3 w-3" />
                Locked Period
              </span>
            ) : null}
          </div>

          <p className="mt-1.5 flex flex-wrap items-center gap-2 text-sm text-muted">
            <span>Client:</span>
            <Link
              href={`/clients/${client.id}`}
              className="font-semibold text-foreground underline-offset-2 hover:text-accent hover:underline"
            >
              {client.name}
            </Link>
            <span>&bull;</span>
            <span>Fiscal Year {monthProject.year}</span>
          </p>
        </div>

        {/* Status Dropdown */}
        <div className="flex shrink-0 items-center gap-3">
          <MonthStatusDropdown
            status={monthProject.status}
            onChange={onStatusChange}
            disabled={isUpdatingStatus}
          />
        </div>
      </div>

      {/* Quick Metrics Bar */}
      <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-border pt-4 text-xs sm:gap-6">
        <div className="flex items-center gap-2 text-slate-600">
          <FileText aria-hidden="true" className="h-4 w-4 text-slate-400" />
          <span>Total Working Papers:</span>
          <strong className="text-foreground tabular-nums font-semibold">
            {fileCount} {fileCount === 1 ? "document" : "documents"}
          </strong>
        </div>

        {targetDate ? (
          <div className="flex items-center gap-2 text-slate-600">
            <Calendar aria-hidden="true" className="h-4 w-4 text-slate-400" />
            <span>Target Reconciliation:</span>
            <strong className="text-foreground tabular-nums font-semibold">
              {targetDate}
            </strong>
          </div>
        ) : null}

        {monthProject.reconciledAt ? (
          <div className="flex items-center gap-2 text-emerald-700 bg-emerald-50/70 border border-emerald-200/50 rounded-md px-2 py-0.5">
            <span>Reconciled on:</span>
            <strong className="font-semibold tabular-nums">
              {formatShortDate(monthProject.reconciledAt)}
            </strong>
          </div>
        ) : null}

        {monthProject.notes ? (
          <div className="w-full text-xs text-muted italic bg-surface-subtle p-2.5 rounded-md mt-1">
            Period Note: &ldquo;{monthProject.notes}&rdquo;
          </div>
        ) : null}
      </div>
    </div>
  );
}

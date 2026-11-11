"use client";

import { useState } from "react";
import {
  FileText,
  ChevronDown,
  ChevronUp,
  CheckCircle2,
  RotateCcw,
} from "lucide-react";
import { ReconciliationIssue, ProjectValidationSummary, KraReconciliationSummary } from "@/types";

interface ProjectTasksIssuesListProps {
  issues: ReconciliationIssue[];
  isLoading?: boolean;
  validationSummary?: ProjectValidationSummary | null;
  reconciliationSummary?: KraReconciliationSummary | null;
  onResolveToggle: (issue: ReconciliationIssue) => void;
  onPreviewPdf?: (fileId: string) => void;
  onRunReconciliation?: () => void;
}

export function ProjectTasksIssuesList({
  issues,
  isLoading,
  validationSummary,
  reconciliationSummary,
  onResolveToggle,
  onPreviewPdf,
  onRunReconciliation,
}: ProjectTasksIssuesListProps) {
  const [filter, setFilter] = useState<"all" | "open" | "resolved">("open");
  const [expandedIssueIds, setExpandedIssueIds] = useState<Set<string>>(
    new Set()
  );

  const toggleExpand = (id: string) => {
    setExpandedIssueIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const openIssues = issues.filter((i) => i.status === "open");
  const resolvedIssues = issues.filter((i) => i.status === "resolved");

  const filteredIssues =
    filter === "open"
      ? openIssues
      : filter === "resolved"
      ? resolvedIssues
      : issues;

  if (isLoading) {
    return (
      <div className="rounded border border-zinc-200 bg-white p-12 text-center text-sm text-zinc-500">
        Running VAT reconciliation pipeline...
      </div>
    );
  }

  const showValidationSummary = validationSummary && validationSummary.totalEvaluated > 0;
  const showKraSummary = Boolean(reconciliationSummary?.hasKraWorkbook);
  const hasIssues = issues.length > 0;

  const renderSummaryPanel = () => {
    if (!showValidationSummary && !showKraSummary) return null;
    return (
      <div className="rounded border border-zinc-200 bg-white px-5 py-4">
        {showValidationSummary && (
          <>
            <p className="text-sm text-zinc-700 tabular-nums">{validationSummary!.sales.summaryText}</p>
            <p className="mt-1 text-sm text-zinc-700 tabular-nums">{validationSummary!.purchases.summaryText}</p>
          </>
        )}
        {showKraSummary && (
          <>
            <p className={`${showValidationSummary ? "mt-3 " : ""}text-sm text-zinc-700 tabular-nums`}>
              KRA Reconciliation: {reconciliationSummary!.overall.summaryText}
            </p>
            {(reconciliationSummary!.purchases.totalInvoices > 0 ||
              reconciliationSummary!.purchases.totalKraRecords > 0) && (
              <p className="mt-1 text-sm text-zinc-700 tabular-nums">
                Purchases: {reconciliationSummary!.purchases.summaryText}
              </p>
            )}
            {(reconciliationSummary!.sales.totalInvoices > 0 ||
              reconciliationSummary!.sales.totalKraRecords > 0) && (
              <p className="mt-1 text-sm text-zinc-700 tabular-nums">
                Sales: {reconciliationSummary!.sales.summaryText}
              </p>
            )}
          </>
        )}
      </div>
    );
  };

  if (!hasIssues && !showValidationSummary && !showKraSummary) {
    return (
      <div className="rounded border border-zinc-200 bg-white p-12 text-center">
        <p className="text-sm font-medium text-zinc-900">
          No reconciliation tasks or issues
        </p>
        <p className="mt-1 text-sm text-zinc-500 max-w-md mx-auto">
          Reconciliation has not been run for this project yet, or all uploaded invoices
          and KRA records match with zero discrepancies.
        </p>
        {onRunReconciliation && (
          <button
            type="button"
            onClick={onRunReconciliation}
            className="mt-4 inline-flex items-center gap-1.5 rounded bg-zinc-900 px-3.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-zinc-800"
          >
            Run Reconciliation
          </button>
        )}
      </div>
    );
  }

  if (!hasIssues && (showValidationSummary || showKraSummary)) {
    return (
      <div className="space-y-4">
        {renderSummaryPanel()}
        <div className="rounded border border-zinc-200 bg-white p-8 text-center">
          <p className="text-sm font-medium text-zinc-900">No open issues</p>
          <p className="mt-1 text-sm text-zinc-500">All validated invoices passed and no KRA discrepancies were found.</p>
          {onRunReconciliation && (
            <button
              type="button"
              onClick={onRunReconciliation}
              className="mt-4 inline-flex items-center gap-1.5 rounded bg-zinc-900 px-3.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-zinc-800"
            >
              Run Reconciliation
            </button>
          )}
        </div>
      </div>
    );
  }

  const getBadgeStyle = (badge: string) => {
    switch (badge) {
      case "INVALID":
        return "border-red-200 bg-red-50 text-red-700";
      case "SALES ERROR":
        return "border-red-200 bg-red-50 text-red-700";
      case "PURCHASE ERROR":
        return "border-red-200 bg-red-50 text-red-700";
      case "MISMATCH":
        return "border-amber-200 bg-amber-50 text-amber-700";
      case "PROBABLE":
        return "border-blue-200 bg-blue-50 text-blue-700";
      case "MISSING PDF":
        return "border-purple-200 bg-purple-50 text-purple-700";
      case "NOT IN KRA":
        return "border-zinc-200 bg-zinc-100 text-zinc-700";
      default:
        return "border-zinc-200 bg-zinc-50 text-zinc-600";
    }
  };

  return (
    <div className="space-y-4">
      {/* Quiet Validation + KRA Reconciliation Summary Lines */}
      {renderSummaryPanel()}

      {/* Quiet Status Filter Bar */}
      <div className="flex items-center justify-between border-b border-zinc-200 pb-3">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setFilter("open")}
            className={`rounded px-2.5 py-1 text-xs font-medium transition-colors ${
              filter === "open"
                ? "bg-zinc-900 text-white"
                : "text-zinc-600 hover:bg-zinc-100"
            }`}
          >
            Open ({openIssues.length})
          </button>
          <button
            type="button"
            onClick={() => setFilter("resolved")}
            className={`rounded px-2.5 py-1 text-xs font-medium transition-colors ${
              filter === "resolved"
                ? "bg-zinc-900 text-white"
                : "text-zinc-600 hover:bg-zinc-100"
            }`}
          >
            Resolved ({resolvedIssues.length})
          </button>
          <button
            type="button"
            onClick={() => setFilter("all")}
            className={`rounded px-2.5 py-1 text-xs font-medium transition-colors ${
              filter === "all"
                ? "bg-zinc-900 text-white"
                : "text-zinc-600 hover:bg-zinc-100"
            }`}
          >
            All ({issues.length})
          </button>
        </div>

        <span className="text-xs text-zinc-400">
          Showing {filteredIssues.length} of {issues.length} findings
        </span>
      </div>

      {filteredIssues.length === 0 ? (
        <div className="rounded border border-zinc-200 bg-white p-8 text-center text-sm text-zinc-500">
          No {filter} issues found.
        </div>
      ) : (
        <div className="divide-y divide-zinc-200 rounded border border-zinc-200 bg-white">
          {filteredIssues.map((issue) => {
            const isResolved = issue.status === "resolved";
            const isExpanded = expandedIssueIds.has(issue.id);
            const hasComparisons =
              issue.comparisons && issue.comparisons.length > 0;

            return (
              <div
                key={issue.id}
                className={`p-5 transition-colors ${
                  isResolved ? "bg-zinc-50/60 opacity-80" : "hover:bg-zinc-50/40"
                }`}
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  {/* Left Column: Badges + Title + Description */}
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center rounded border px-2 py-0.5 text-[10px] font-semibold tracking-wide uppercase ${getBadgeStyle(
                          issue.badge
                        )}`}
                      >
                        {issue.badge}
                      </span>

                      <span className="inline-flex items-center rounded border border-zinc-200 bg-zinc-50 px-1.5 py-0.5 text-[10px] font-medium text-zinc-600 uppercase">
                        {issue.direction}
                      </span>

                      {isResolved && (
                        <span className="inline-flex items-center rounded border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 uppercase">
                          Resolved
                        </span>
                      )}
                    </div>

                    <h3
                      className={`text-sm font-semibold tracking-tight ${
                        isResolved
                          ? "text-zinc-500 line-through decoration-zinc-300"
                          : "text-zinc-900"
                      }`}
                    >
                      {issue.title}
                    </h3>

                    <p className="text-xs text-zinc-600 leading-relaxed">
                      {issue.description}
                    </p>

                    {issue.errorMessages && issue.errorMessages.length > 0 && (
                      <ul className="mt-2 space-y-1">
                        {issue.errorMessages.map((msg, idx) => (
                          <li key={idx} className="flex items-start gap-1.5 text-xs text-zinc-600 leading-relaxed">
                            <span className="mt-1 inline-block h-1 w-1 shrink-0 rounded-full bg-zinc-400" />
                            <span>{msg}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  {/* Right Column: Variance & Action Buttons */}
                  <div className="flex items-center gap-2 sm:flex-col sm:items-end sm:gap-2">
                    {issue.varianceAmount !== undefined && (
                      <span className="text-xs font-medium tabular-nums text-zinc-900 sm:text-right">
                        Diff: KES{" "}
                        {issue.varianceAmount.toLocaleString("en-US", {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}
                      </span>
                    )}

                    <div className="flex items-center gap-1.5">
                      {issue.invoiceFileId && onPreviewPdf && (
                        <button
                          type="button"
                          onClick={() => onPreviewPdf(issue.invoiceFileId!)}
                          className="inline-flex items-center gap-1 rounded border border-zinc-200 bg-white px-2.5 py-1 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-50"
                          title="Preview Extracted PDF Invoice"
                        >
                          <FileText className="h-3.5 w-3.5 text-zinc-500" />
                          <span>Preview PDF</span>
                        </button>
                      )}

                      {hasComparisons && (
                        <button
                          type="button"
                          onClick={() => toggleExpand(issue.id)}
                          className="inline-flex items-center gap-1 rounded border border-zinc-200 bg-white px-2 py-1 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-50"
                        >
                          <span>Details</span>
                          {isExpanded ? (
                            <ChevronUp className="h-3.5 w-3.5 text-zinc-400" />
                          ) : (
                            <ChevronDown className="h-3.5 w-3.5 text-zinc-400" />
                          )}
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => onResolveToggle(issue)}
                        className={`inline-flex items-center gap-1 rounded px-2.5 py-1 text-xs font-medium transition-colors ${
                          isResolved
                            ? "border border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50"
                            : "bg-zinc-900 text-white hover:bg-zinc-800"
                        }`}
                      >
                        {isResolved ? (
                          <>
                            <RotateCcw className="h-3 w-3 text-zinc-500" />
                            <span>Reopen</span>
                          </>
                        ) : (
                          <>
                            <CheckCircle2 className="h-3 w-3 text-zinc-300" />
                            <span>Resolve</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </div>

                {/* Collapsible Comparison Details Table */}
                {isExpanded && hasComparisons && (
                  <div className="mt-4 pt-3 border-t border-zinc-100">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="border-b border-zinc-200 text-zinc-500">
                            <th className="pb-1.5 font-medium">Field</th>
                            <th className="pb-1.5 font-medium">Uploaded PDF</th>
                            <th className="pb-1.5 font-medium">KRA Prepopulated</th>
                            <th className="pb-1.5 font-medium text-right">Variance</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-zinc-100">
                          {issue.comparisons!.map((comp, idx) => (
                            <tr key={idx} className="text-zinc-800">
                              <td className="py-1.5 font-medium text-zinc-600">
                                {comp.field}
                              </td>
                              <td className="py-1.5 tabular-nums">
                                {comp.invoiceValue}
                              </td>
                              <td className="py-1.5 tabular-nums">
                                {comp.kraValue}
                              </td>
                              <td className="py-1.5 text-right font-medium tabular-nums text-zinc-900">
                                {comp.varianceKes !== undefined
                                  ? `KES ${comp.varianceKes.toLocaleString("en-US", {
                                      minimumFractionDigits: 2,
                                      maximumFractionDigits: 2,
                                    })}`
                                  : "—"}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

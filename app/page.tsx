"use client";

import React, { useState, useEffect } from "react";
import {
  FileText,
  FolderArchive,
  Landmark,
  ReceiptText,
  Receipt,
  Users,
  FileSpreadsheet,
  RefreshCw,
  ChevronRight,
} from "lucide-react";
import { toast } from "sonner";
import { useAccounting } from "@/lib/context/accounting-context";
import { MonthProjectStatus, FileCategory, CATEGORY_DEFINITIONS, FileItem } from "@/types";
import { cn } from "@/lib/utils";

const STATUS_CONFIG: Record<
  MonthProjectStatus,
  { label: string; bg: string; text: string; dot: string }
> = {
  open: {
    label: "Open Close",
    bg: "bg-sky-50 border-sky-200",
    text: "text-sky-700",
    dot: "bg-sky-500",
  },
  in_review: {
    label: "In Review",
    bg: "bg-amber-50 border-amber-200",
    text: "text-amber-700",
    dot: "bg-amber-500",
  },
  reconciled: {
    label: "Reconciled",
    bg: "bg-emerald-50 border-emerald-200",
    text: "text-emerald-700",
    dot: "bg-emerald-500",
  },
  closed: {
    label: "Archived",
    bg: "bg-slate-100 border-slate-200",
    text: "text-slate-600",
    dot: "bg-slate-400",
  },
};

const CATEGORY_ICONS: Record<FileCategory, React.ElementType> = {
  bank_statements: Landmark,
  invoices: ReceiptText,
  receipts: Receipt,
  payroll: Users,
  tax: FileSpreadsheet,
  general: FolderArchive,
};

export default function WorkspaceDashboard() {
  const {
    clients,
    monthProjects,
    activeClientId,
    activeClient,
    activeMonthProjectId,
    activeMonthProject,
    setActiveClientId,
    setActiveMonthProjectId,
    updateMonthProjectStatus,
    isLoading,
    getFiles,
  } = useAccounting();

  const [activeFiles, setActiveFiles] = useState<FileItem[]>([]);
  const [loadingFiles, setLoadingFiles] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<FileCategory | null>(null);

  // Load files when month project or category selection changes
  useEffect(() => {
    let isCancelled = false;

    if (!activeClientId || !activeMonthProjectId) {
      return;
    }

    const loadCategoryFiles = async () => {
      try {
        const files = await getFiles(
          activeClientId,
          activeMonthProjectId,
          selectedCategory || undefined
        );
        if (!isCancelled) {
          setActiveFiles(files);
          setLoadingFiles(false);
        }
      } catch {
        if (!isCancelled) {
          setLoadingFiles(false);
        }
      }
    };

    loadCategoryFiles();

    return () => {
      isCancelled = true;
    };
  }, [activeClientId, activeMonthProjectId, selectedCategory, getFiles]);

  // Aggregate metrics
  const totalClients = clients.length;
  const openCycles = monthProjects.filter((m) => m.status === "open").length;
  const reconciledCycles = monthProjects.filter((m) => m.status === "reconciled").length;
  const totalFiles = monthProjects.reduce((acc, m) => acc + (m.fileCounts?.total || 0), 0);

  const clientProjects = activeClientId
    ? monthProjects.filter((m) => m.clientId === activeClientId)
    : [];

  const handleStatusChange = async (
    projectId: string,
    newStatus: MonthProjectStatus
  ) => {
    try {
      await updateMonthProjectStatus(projectId, newStatus);
      toast.success("Period Status Updated", {
        description: `Month cycle transitioned to ${STATUS_CONFIG[newStatus].label}.`,
      });
    } catch {
      toast.error("Failed to update status");
    }
  };

  const handleSelectProject = (projectId: string) => {
    setLoadingFiles(true);
    setActiveMonthProjectId(projectId);
  };

  const handleSelectCategory = (category: FileCategory | null) => {
    setLoadingFiles(true);
    setSelectedCategory(category);
  };

  if (isLoading) {
    return (
      <div className="flex h-96 w-full items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <RefreshCw className="h-6 w-6 animate-spin text-slate-400" />
          <p className="text-sm font-medium text-slate-500">
            Hydrating accounting ledger and client portfolios...
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-6 py-8">
      {/* Viewport Header: Title & Context */}
      <div className="mb-8">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-baseline sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              {activeClient
                ? activeClient.name
                : "Client Accounting Portfolios"}
            </h1>
            <p className="mt-1 text-sm text-slate-600 max-w-2xl">
              {activeClient
                ? `EIN ${activeClient.taxId} · Fiscal Year Ending ${activeClient.fiscalYearEnd} · Contact: ${activeClient.contactPerson}`
                : "Manage monthly close cycles, financial workpapers, and client document repositories across active engagements."}
            </p>
          </div>

          {activeClient && (
            <button
              type="button"
              onClick={() => {
                setActiveClientId(null);
                setActiveMonthProjectId(null);
              }}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 px-3 py-1.5 rounded-md border border-slate-200 bg-white hover:bg-slate-50 transition-colors"
            >
              <span>Back to All Clients</span>
            </button>
          )}
        </div>
      </div>

      {/* Metric KPI Strip (Real Data that adds up) */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 mb-8">
        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">
            {activeClient ? "Active Cycles" : "Active Clients"}
          </div>
          <div className="mt-2 text-2xl font-bold tracking-tight text-slate-900 tabular-nums">
            {activeClient ? clientProjects.length : totalClients}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {activeClient ? "Tracked monthly periods" : "Corporate & partnership entities"}
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">
            Open Close Cycles
          </div>
          <div className="mt-2 text-2xl font-bold tracking-tight text-sky-700 tabular-nums">
            {activeClient
              ? clientProjects.filter((m) => m.status === "open").length
              : openCycles}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            In progress for current period
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">
            Reconciled Periods
          </div>
          <div className="mt-2 text-2xl font-bold tracking-tight text-emerald-700 tabular-nums">
            {activeClient
              ? clientProjects.filter((m) => m.status === "reconciled").length
              : reconciledCycles}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Passed balance checks
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">
            Documents Filed
          </div>
          <div className="mt-2 text-2xl font-bold tracking-tight text-slate-900 tabular-nums">
            {activeClient
              ? clientProjects.reduce((acc, m) => acc + (m.fileCounts?.total || 0), 0)
              : totalFiles}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Statements, payroll & invoices
          </div>
        </div>
      </div>

      {/* Main Content Branch: Client Directory vs Drilldown View */}
      {!activeClientId ? (
        /* Root: Client Directory View */
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">
                Client Directory
              </h2>
              <p className="text-xs text-slate-500">
                Select a client to view monthly reconciliation cycles and document repositories.
              </p>
            </div>
            <div className="text-xs text-slate-500">
              Showing <span className="font-semibold text-slate-800">{clients.length}</span> active engagements
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            {clients.map((client) => {
              const projects = monthProjects.filter((m) => m.clientId === client.id);
              const latestProject = projects[0];
              const totalClientFiles = projects.reduce(
                (sum, p) => sum + (p.fileCounts?.total || 0),
                0
              );

              return (
                <div
                  key={client.id}
                  onClick={() => {
                    setActiveClientId(client.id);
                    if (latestProject) {
                      setActiveMonthProjectId(latestProject.id);
                    }
                  }}
                  className="group relative flex flex-col justify-between rounded-lg border border-slate-200 bg-white p-6 hover:border-slate-300 hover:bg-slate-50/50 cursor-pointer transition-colors"
                >
                  <div>
                    <div className="flex items-start justify-between">
                      <div className="flex h-10 w-10 items-center justify-center rounded-md bg-slate-100 text-slate-700 font-bold text-sm">
                        {client.name.slice(0, 2).toUpperCase()}
                      </div>
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                        Active
                      </span>
                    </div>

                    <div className="mt-4">
                      <h3 className="text-base font-semibold text-slate-900 group-hover:text-slate-800">
                        {client.name}
                      </h3>
                      <div className="mt-1 text-xs text-slate-500">
                        Tax ID: <span className="font-mono text-slate-700">{client.taxId}</span>
                      </div>
                      <p className="mt-3 text-xs text-slate-600 line-clamp-2 leading-relaxed">
                        {client.notes || "No operating notes provided."}
                      </p>
                    </div>
                  </div>

                  <div className="mt-6 pt-4 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                    <div>
                      <span className="font-medium text-slate-900 tabular-nums">
                        {projects.length}
                      </span>{" "}
                      Periods ·{" "}
                      <span className="font-medium text-slate-900 tabular-nums">
                        {totalClientFiles}
                      </span>{" "}
                      Docs
                    </div>
                    <div className="flex items-center gap-1 text-slate-900 font-semibold group-hover:translate-x-0.5 transition-transform">
                      <span>Open Workspace</span>
                      <ChevronRight className="h-3.5 w-3.5" />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        /* Client Drilldown: Monthly Close Periods & Folders */
        <div className="space-y-8">
          {/* Month Period Selector Strip */}
          <div>
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-semibold text-slate-900">
                Monthly Accounting Cycles
              </h2>
              <div className="text-xs text-slate-500">
                Click a period to inspect category folders & files
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {clientProjects.map((project) => {
                const isSelected = activeMonthProjectId === project.id;
                const statusMeta = STATUS_CONFIG[project.status];

                return (
                  <button
                    key={project.id}
                    type="button"
                    onClick={() => handleSelectProject(project.id)}
                    className={cn(
                      "flex flex-col text-left p-4 rounded-lg border transition-all",
                      isSelected
                        ? "bg-white border-slate-900 ring-1 ring-slate-900 shadow-xs"
                        : "bg-white border-slate-200 hover:border-slate-300 hover:bg-slate-50"
                    )}
                  >
                    <div className="flex items-center justify-between w-full">
                      <span className="text-sm font-semibold text-slate-900">
                        {project.periodLabel}
                      </span>
                      <span
                        className={cn(
                          "inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium border",
                          statusMeta.bg,
                          statusMeta.text
                        )}
                      >
                        <span className={cn("h-1.5 w-1.5 rounded-full", statusMeta.dot)} />
                        {statusMeta.label}
                      </span>
                    </div>

                    <div className="mt-3 flex items-center justify-between text-xs text-slate-500">
                      <span>Target: {project.targetCloseDate}</span>
                      <span className="font-semibold text-slate-700 tabular-nums">
                        {project.fileCounts?.total || 0} Files
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Active Period Workspace & Category Folders */}
          {activeMonthProject && (
            <div className="space-y-6">
              {/* Period Status Control Bar */}
              <div className="rounded-lg border border-slate-200 bg-white p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-base font-bold text-slate-900">
                      {activeMonthProject.periodLabel} Workspace
                    </span>
                    <span
                      className={cn(
                        "inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium border",
                        STATUS_CONFIG[activeMonthProject.status].bg,
                        STATUS_CONFIG[activeMonthProject.status].text
                      )}
                    >
                      <span
                        className={cn(
                          "h-1.5 w-1.5 rounded-full",
                          STATUS_CONFIG[activeMonthProject.status].dot
                        )}
                      />
                      {STATUS_CONFIG[activeMonthProject.status].label}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-600">
                    {activeMonthProject.notes || "No period notes recorded."}
                  </p>
                </div>

                {/* Status Switcher Actions */}
                <div className="flex items-center gap-2">
                  <span className="text-xs text-slate-500 font-medium">Set Status:</span>
                  {(["open", "in_review", "reconciled", "closed"] as MonthProjectStatus[]).map(
                    (st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => handleStatusChange(activeMonthProject.id, st)}
                        disabled={activeMonthProject.status === st}
                        className={cn(
                          "px-2.5 py-1 text-xs rounded-md font-medium transition-colors border",
                          activeMonthProject.status === st
                            ? "bg-slate-900 text-white border-slate-900"
                            : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50 hover:text-slate-900"
                        )}
                      >
                        {STATUS_CONFIG[st].label}
                      </button>
                    )
                  )}
                </div>
              </div>

              {/* 6 Standard Accounting Category Folders */}
              <div>
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-sm font-semibold text-slate-900">
                    Standardized Category Folders
                  </h3>
                  {selectedCategory && (
                    <button
                      type="button"
                      onClick={() => handleSelectCategory(null)}
                      className="text-xs text-slate-500 hover:text-slate-800 underline underline-offset-2"
                    >
                      Show All Categories
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                  {(Object.keys(CATEGORY_DEFINITIONS) as FileCategory[]).map((catKey) => {
                    const meta = CATEGORY_DEFINITIONS[catKey];
                    const Icon = CATEGORY_ICONS[catKey];
                    const count = activeMonthProject.fileCounts?.[catKey] || 0;
                    const isFiltered = selectedCategory === catKey;

                    return (
                      <button
                        key={catKey}
                        type="button"
                        onClick={() =>
                          handleSelectCategory(isFiltered ? null : catKey)
                        }
                        className={cn(
                          "flex flex-col text-left p-3.5 rounded-lg border transition-all",
                          isFiltered
                            ? "bg-slate-900 text-white border-slate-900 shadow-xs"
                            : "bg-white border-slate-200 hover:border-slate-300 hover:bg-slate-50 text-slate-900"
                        )}
                      >
                        <div className="flex items-center justify-between w-full">
                          <Icon
                            className={cn(
                              "h-4 w-4",
                              isFiltered ? "text-slate-200" : "text-slate-500"
                            )}
                          />
                          <span
                            className={cn(
                              "text-xs font-semibold tabular-nums px-1.5 py-0.2 rounded",
                              isFiltered
                                ? "bg-slate-800 text-white"
                                : "bg-slate-100 text-slate-700"
                            )}
                          >
                            {count}
                          </span>
                        </div>

                        <div className="mt-3">
                          <div className="text-xs font-medium leading-snug truncate">
                            {meta.label}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Files in Selected Period & Category */}
              <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">
                      Document Explorer
                    </h3>
                    <p className="text-xs text-slate-500">
                      {selectedCategory
                        ? `Filtered by: ${CATEGORY_DEFINITIONS[selectedCategory].label}`
                        : "All documents filed for this monthly close cycle"}
                    </p>
                  </div>
                  <div className="text-xs text-slate-500 tabular-nums">
                    {activeFiles.length} file{activeFiles.length === 1 ? "" : "s"} listed
                  </div>
                </div>

                {loadingFiles ? (
                  <div className="p-8 text-center text-xs text-slate-400">
                    Loading category files...
                  </div>
                ) : activeFiles.length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-500">
                    No files found in this category for {activeMonthProject.periodLabel}.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {activeFiles.map((file) => {
                      const CatIcon = CATEGORY_ICONS[file.category as FileCategory] || FileText;
                      const sizeKb = Math.round(file.sizeBytes / 1024);

                      return (
                        <div
                          key={file.id}
                          className="flex items-center justify-between px-5 py-3 hover:bg-slate-50 transition-colors"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="flex h-8 w-8 items-center justify-center rounded bg-slate-100 text-slate-600 shrink-0">
                              <CatIcon className="h-4 w-4" />
                            </div>
                            <div className="min-w-0">
                              <div className="text-xs font-medium text-slate-900 truncate">
                                {file.name}
                              </div>
                              <div className="text-[11px] text-slate-500 flex items-center gap-2">
                                <span>{CATEGORY_DEFINITIONS[file.category as FileCategory]?.label}</span>
                                <span>·</span>
                                <span className="tabular-nums">{sizeKb.toLocaleString()} KB</span>
                                <span>·</span>
                                <span>Uploaded by {file.uploadedBy}</span>
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 text-xs text-slate-400">
                            <span className="tabular-nums">
                              {new Date(file.uploadedAt).toLocaleDateString()}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

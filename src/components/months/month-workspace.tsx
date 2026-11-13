"use client";

import { useEffect, useMemo, useState, useCallback } from "react";
import Link from "next/link";
import { ArrowLeft, Plus, RefreshCw, Loader2 } from "lucide-react";
import { toast } from "sonner";
import {
  FileItem,
  ReconciliationIssue,
  KraReconciliationSummary,
  ProjectPipelineState,
} from "@/types";
import { useAccounting } from "@/lib/context/accounting-context";
import { formatFileSize } from "@/lib/format";
import { getFileKindMetadata } from "@/lib/file-utils";
import { getProjectExtractionProgress } from "@/lib/utils/file-format";
import { detectIncompletePipelineWork } from "@/lib/pipeline";
import { UploadFilesModal } from "@/components/files/upload-files-modal";
import { FilePreviewModal } from "@/components/files/file-preview-modal";
import { DeleteFileModal } from "@/components/files/delete-file-modal";
import { ProjectTasksIssuesList } from "@/components/files/project-tasks-issues-list";
import { buildProjectValidationSummary } from "@/lib/validation";

interface MonthWorkspaceProps {
  clientId: string;
  monthId: string;
}

export function MonthWorkspace({ clientId, monthId }: MonthWorkspaceProps) {
  const {
    clients,
    monthProjects,
    isLoading,
    getFiles,
    deleteFile,
    processProjectDocumentExtractions,
    subscribeProjectPipeline,
    getProjectPipelineState,
    getProjectIssues,
    getProjectReconciliationSummary,
    runProjectReconciliation,
    updateIssueStatus,
  } = useAccounting();

  const [activeTab, setActiveTab] = useState<"documents" | "tasks_issues">("documents");
  const [files, setFiles] = useState<FileItem[]>([]);
  const [filesLoading, setFilesLoading] = useState(true);
  const [issues, setIssues] = useState<ReconciliationIssue[]>([]);
  const [reconciliationSummary, setReconciliationSummary] =
    useState<KraReconciliationSummary | null>(null);
  const [pipelineState, setPipelineState] = useState<ProjectPipelineState | null>(null);
  const [isReconciling, setIsReconciling] = useState(false);
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [selectedFileForPreview, setSelectedFileForPreview] = useState<FileItem | null>(null);
  const [fileToDelete, setFileToDelete] = useState<FileItem | null>(null);

  // Match client
  const client = useMemo(() => {
    return clients.find((c) => c.id === clientId) || null;
  }, [clients, clientId]);

  // Match project
  const monthProject = useMemo(() => {
    return (
      monthProjects.find(
        (p) =>
          p.clientId === clientId &&
          (p.id === monthId || p.periodKey === monthId)
      ) || null
    );
  }, [monthProjects, clientId, monthId]);

  const progress = useMemo(() => getProjectExtractionProgress(files), [files]);
  const openIssuesCount = useMemo(
    () => issues.filter((i) => i.status === "open").length,
    [issues]
  );

  const validationSummary = useMemo(() => {
    const validatedResults = files
      .filter((f) => f.validationResult)
      .map((f) => f.validationResult!);
    if (validatedResults.length === 0) {
      return null;
    }
    return buildProjectValidationSummary(validatedResults);
  }, [files]);

  const refreshIssuesAndSummary = useCallback(async () => {
    if (!client || !monthProject) return;
    try {
      const [freshIssues, freshSummary] = await Promise.all([
        getProjectIssues(client.id, monthProject.id),
        getProjectReconciliationSummary(client.id, monthProject.id),
      ]);
      setIssues(freshIssues);
      setReconciliationSummary(freshSummary);
    } catch {
      // Non-fatal: keep last-known state.
    }
  }, [client, monthProject, getProjectIssues, getProjectReconciliationSummary]);

  const refreshSummaryOnly = useCallback(async () => {
    if (!client || !monthProject) return;
    try {
      const freshSummary = await getProjectReconciliationSummary(
        client.id,
        monthProject.id
      );
      setReconciliationSummary(freshSummary);
    } catch {
      // Non-fatal
    }
  }, [client, monthProject, getProjectReconciliationSummary]);

  // Subscribe to background pipeline events for this project so navigating away
  // and returning immediately re-attaches to in-flight extraction, validation,
  // and KRA reconciliation progress.
  useEffect(() => {
    if (!client || !monthProject) return;
    let isCancelled = false;

    const unsubscribe = subscribeProjectPipeline(
      client.id,
      monthProject.id,
      (event) => {
        if (isCancelled) return;
        setPipelineState(event.state);

        if (event.updatedFile) {
          const updated = event.updatedFile;
          setFiles((prev) =>
            prev.some((f) => f.id === updated.id)
              ? prev.map((f) => (f.id === updated.id ? updated : f))
              : [updated, ...prev]
          );
        }

        if (event.files) {
          setFiles(event.files);
        }

        if (event.issues) {
          setIssues(event.issues);
        }

        if (event.reconciliationSummary !== undefined) {
          setReconciliationSummary(event.reconciliationSummary);
        }

        if (event.state.stage === "completed") {
          void Promise.all([
            getProjectIssues(client.id, monthProject.id),
            getProjectReconciliationSummary(client.id, monthProject.id),
          ])
            .then(([freshIssues, freshSummary]) => {
              if (!isCancelled) {
                setIssues(freshIssues);
                if (freshSummary) {
                  setReconciliationSummary(freshSummary);
                }
              }
            })
            .catch(() => {});
        }
      }
    );

    return () => {
      isCancelled = true;
      unsubscribe();
    };
  }, [
    client,
    monthProject,
    subscribeProjectPipeline,
    getProjectIssues,
    getProjectReconciliationSummary,
  ]);

  // Load project's files and automatically resume any incomplete stage
  // (pending/interrupted extraction, unvalidated PDFs, or stale/incomplete KRA reconciliation)
  useEffect(() => {
    if (!client || !monthProject) return;
    let isCancelled = false;

    getFiles(client.id, monthProject.id)
      .then((fetched) => {
        if (isCancelled) return;
        setFiles(fetched);
        setFilesLoading(false);

        const currentState = getProjectPipelineState(client.id, monthProject.id);
        const incomplete = detectIncompletePipelineWork(fetched, monthProject);

        if (incomplete.hasIncompleteWork || currentState.isRunning) {
          // Run in background: do not cancel when MonthWorkspace unmounts
          void processProjectDocumentExtractions(client.id, monthProject.id);
        }
      })
      .catch(() => {
        if (!isCancelled) {
          toast.error("Failed to load documents.");
          setFilesLoading(false);
        }
      });

    return () => {
      isCancelled = true;
    };
  }, [
    client,
    monthProject,
    getFiles,
    getProjectPipelineState,
    processProjectDocumentExtractions,
  ]);

  // Load project issues + reconciliation summary
  useEffect(() => {
    if (!client || !monthProject) return;
    let isCancelled = false;

    void (async () => {
      try {
        const [fetchedIssues, fetchedSummary] = await Promise.all([
          getProjectIssues(client.id, monthProject.id),
          getProjectReconciliationSummary(client.id, monthProject.id),
        ]);
        if (!isCancelled) {
          setIssues(fetchedIssues);
          setReconciliationSummary(
            fetchedSummary ?? monthProject.reconciliationSummary ?? null
          );
        }
      } catch {
        if (!isCancelled) {
          setReconciliationSummary(monthProject.reconciliationSummary ?? null);
        }
      }
    })();

    return () => {
      isCancelled = true;
    };
  }, [client, monthProject, getProjectIssues, getProjectReconciliationSummary]);

  const handleUploadSuccess = useCallback(
    (uploaded: FileItem[]) => {
      setFiles((prev) => [...uploaded, ...prev]);
      if (client && monthProject) {
        const cid = client.id;
        const pid = monthProject.id;
        // Trigger background pipeline (survives page navigation)
        void processProjectDocumentExtractions(cid, pid);
      }
    },
    [client, monthProject, processProjectDocumentExtractions]
  );

  const handleDeleteFile = async (file: FileItem) => {
    try {
      await deleteFile(file.id, client?.id, monthProject?.id);
      setFiles((prev) => prev.filter((f) => f.id !== file.id));
      await refreshIssuesAndSummary();
      toast.success("Document deleted", {
        description: `${file.name} was removed from this project.`,
      });
      setFileToDelete(null);
    } catch {
      toast.error("Failed to delete document.");
    }
  };

  const handleRunReconciliation = async () => {
    if (!client || !monthProject) return;
    try {
      setIsReconciling(true);
      // Ensure any incomplete extractions/validations finish first, then run full reconciliation
      await processProjectDocumentExtractions(client.id, monthProject.id);
      const newIssues = await runProjectReconciliation(
        client.id,
        monthProject.id
      );
      setIssues(newIssues);
      await refreshSummaryOnly();
      const count = newIssues.length;
      toast.success("Reconciliation complete", {
        description: `${count} issue${
          count === 1 ? "" : "s"
        } raised across sales and purchases.`,
      });
    } catch {
      toast.error("Failed to run reconciliation pipeline.");
    } finally {
      setIsReconciling(false);
    }
  };

  const handleResolveToggle = async (issue: ReconciliationIssue) => {
    if (!client || !monthProject) return;
    const nextStatus = issue.status === "resolved" ? "open" : "resolved";
    try {
      const updated = await updateIssueStatus(
        client.id,
        monthProject.id,
        issue.id,
        nextStatus
      );
      setIssues((prev) =>
        prev.map((i) => (i.id === updated.id ? updated : i))
      );
      toast.success(
        nextStatus === "resolved" ? "Issue resolved" : "Issue reopened",
        {
          description: updated.title,
        }
      );
    } catch {
      toast.error("Failed to update issue status.");
    }
  };

  const handlePreviewIssuePdf = (fileId: string) => {
    const found = files.find((f) => f.id === fileId);
    if (found) {
      setSelectedFileForPreview(found);
    } else {
      const targetIssue = issues.find((i) => i.invoiceFileId === fileId);
      const fallbackFile: FileItem = {
        id: fileId,
        clientId: client!.id,
        monthProjectId: monthProject!.id,
        name: targetIssue?.invoiceFileName || "Invoice.pdf",
        category: "invoices",
        sizeBytes: 0,
        mimeType: "application/pdf",
        storagePath: "",
        downloadUrl: "#",
        uploadedBy: "Lead CPA",
        uploadedAt: targetIssue?.createdAt || new Date().toISOString(),
      };
      setSelectedFileForPreview(fallbackFile);
    }
  };

  const isPipelineBusy = Boolean(pipelineState?.isRunning) || isReconciling;

  if (isLoading || filesLoading) {
    return (
      <div className="rounded border border-zinc-200 bg-white p-8 text-center text-sm text-zinc-500">
        Loading project documents...
      </div>
    );
  }

  if (!client || !monthProject) {
    return (
      <div className="rounded border border-zinc-200 bg-white p-8 text-center">
        <h2 className="text-base font-semibold text-zinc-900">Project Not Found</h2>
        <p className="mt-1 text-sm text-zinc-500">
          The requested project does not exist or may have been removed.
        </p>
        <Link
          href="/"
          className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-zinc-900 underline underline-offset-4 hover:text-zinc-700"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Projects
        </Link>
      </div>
    );
  }

  return (
    <div>
      {/* Quiet Back Link */}
      <div className="mb-4">
        <Link
          href={`/clients/${client.id}`}
          className="inline-flex items-center gap-1.5 text-xs text-zinc-500 transition-colors hover:text-zinc-900"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>{client.name}</span>
        </Link>
      </div>

      {/* Page Header: Project Type · Project Time + Single Primary CTA */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between pb-6">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-900">
            {monthProject.projectType} · {monthProject.projectTime}
          </h1>
          {progress.totalPdfs > 0 && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 bg-zinc-50 px-2.5 py-0.5 text-xs font-medium text-zinc-600 tabular-nums">
              {(progress.isExtracting || pipelineState?.stage === "extracting") && (
                <Loader2 className="h-3 w-3 animate-spin text-zinc-500" />
              )}
              <span>
                {progress.completed}/{progress.totalPdfs} extracted
              </span>
              {progress.failed > 0 && (
                <span className="font-semibold text-rose-600">
                  · {progress.failed} failed
                </span>
              )}
            </span>
          )}
          {pipelineState?.isRunning &&
            (pipelineState.stage === "validating" ||
              pipelineState.stage === "reconciling") && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 bg-zinc-50 px-2.5 py-0.5 text-xs font-medium text-zinc-600">
                <Loader2 className="h-3 w-3 animate-spin text-zinc-500" />
                <span>
                  {pipelineState.stage === "validating"
                    ? "Validating invoices..."
                    : "Reconciling KRA..."}
                </span>
              </span>
            )}
          {pipelineState?.stage === "failed" && (
            <span
              className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-xs font-medium text-rose-700"
              title={pipelineState.error}
            >
              <span>Extraction failed — will retry on reload</span>
            </span>
          )}
        </div>

        {/* Single Primary CTA Rule: + New Documents on Documents tab, Run Reconciliation on Tasks & Issues */}
        {activeTab === "documents" ? (
          <button
            type="button"
            onClick={() => setUploadModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded bg-zinc-900 px-3.5 py-2 text-sm font-medium text-white transition-colors hover:bg-zinc-800"
          >
            <Plus className="h-4 w-4" />
            <span>New Documents</span>
          </button>
        ) : (
          <button
            type="button"
            disabled={isPipelineBusy}
            onClick={handleRunReconciliation}
            className="inline-flex items-center gap-1.5 rounded bg-zinc-900 px-3.5 py-2 text-sm font-medium text-white transition-colors hover:bg-zinc-800 disabled:opacity-60"
          >
            {isPipelineBusy ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <RefreshCw className="h-4 w-4" />
            )}
            <span>{isPipelineBusy ? "Reconciling..." : "Run Reconciliation"}</span>
          </button>
        )}
      </div>

      {/* Project Sub-Tabs: Documents vs. Tasks & Issues */}
      <div className="mb-6 flex items-center border-b border-zinc-200">
        <button
          type="button"
          onClick={() => setActiveTab("documents")}
          className={`flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-medium transition-colors ${
            activeTab === "documents"
              ? "border-zinc-900 text-zinc-900"
              : "border-transparent text-zinc-500 hover:text-zinc-700"
          }`}
        >
          <span>Documents</span>
          <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-xs tabular-nums text-zinc-600">
            {files.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("tasks_issues")}
          className={`flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-medium transition-colors ${
            activeTab === "tasks_issues"
              ? "border-zinc-900 text-zinc-900"
              : "border-transparent text-zinc-500 hover:text-zinc-700"
          }`}
        >
          <span>Tasks &amp; Issues</span>
          {openIssuesCount > 0 ? (
            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold tabular-nums text-amber-800">
              {openIssuesCount}
            </span>
          ) : (
            <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-xs tabular-nums text-zinc-600">
              {issues.length}
            </span>
          )}
        </button>
      </div>

      {/* Active Tab Content */}
      {activeTab === "documents" ? (
        files.length === 0 ? (
          <div className="rounded border border-zinc-200 bg-white p-12 text-center">
            <p className="text-sm font-medium text-zinc-900">No documents yet</p>
            <p className="mt-1 text-sm text-zinc-500">
              Add images, PDFs, Macro Excel sheets, or Word docs to this project.
            </p>
            <button
              type="button"
              onClick={() => setUploadModalOpen(true)}
              className="mt-4 inline-flex items-center gap-1.5 rounded bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-zinc-800"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Documents
            </button>
          </div>
        ) : (
          <div className="divide-y divide-zinc-200 rounded border border-zinc-200 bg-white">
            {files.map((file) => {
              const kindMeta = getFileKindMetadata(file.name, file.mimeType);

              return (
                <div
                  key={file.id}
                  onClick={() => setSelectedFileForPreview(file)}
                  className="group flex cursor-pointer items-center justify-between px-5 py-4 transition-colors hover:bg-zinc-50"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <span className="inline-flex items-center rounded border border-zinc-200 bg-zinc-50 px-2 py-0.5 text-[10px] font-semibold text-zinc-700">
                      {kindMeta.badge}
                    </span>
                    <span className="truncate text-sm font-medium text-zinc-900">
                      {file.name}
                    </span>
                  </div>

                  <div className="flex items-center gap-6">
                    <span className="hidden text-xs text-zinc-500 sm:inline-block">
                      {kindMeta.label}
                    </span>

                    <span className="text-xs tabular-nums text-zinc-400">
                      {formatFileSize(file.sizeBytes)}
                    </span>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setFileToDelete(file);
                      }}
                      className="text-xs text-zinc-400 opacity-0 transition-all hover:text-rose-600 group-hover:opacity-100"
                      title="Delete document"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : (
        <ProjectTasksIssuesList
          issues={issues}
          isLoading={isReconciling && issues.length === 0}
          validationSummary={validationSummary}
          reconciliationSummary={reconciliationSummary}
          onResolveToggle={handleResolveToggle}
          onPreviewPdf={handlePreviewIssuePdf}
          onRunReconciliation={handleRunReconciliation}
        />
      )}

      {/* Upload Documents Modal */}
      <UploadFilesModal
        open={uploadModalOpen}
        onClose={() => setUploadModalOpen(false)}
        clientId={client.id}
        monthProjectId={monthProject.id}
        onSuccess={handleUploadSuccess}
      />

      {/* File Preview Modal */}
      <FilePreviewModal
        file={selectedFileForPreview}
        open={Boolean(selectedFileForPreview)}
        onClose={() => setSelectedFileForPreview(null)}
        onDeleteRequest={(file) => setFileToDelete(file)}
      />

      {/* Delete File Confirmation Modal */}
      <DeleteFileModal
        file={fileToDelete}
        open={Boolean(fileToDelete)}
        onClose={() => setFileToDelete(null)}
        onConfirm={handleDeleteFile}
      />
    </div>
  );
}

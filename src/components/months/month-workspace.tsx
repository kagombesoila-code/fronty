"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Calendar, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { FileItem, MonthProjectStatus } from "@/types";
import { useAccounting } from "@/lib/context/accounting-context";
import { MonthWorkspaceHeader } from "./month-workspace-header";
import { CloseMonthGuardModal } from "./close-month-guard-modal";
import { getStatusLabel } from "./month-status-badge";
import { CategoryFolderExplorer } from "@/components/folders/category-folder-explorer";

interface MonthWorkspaceProps {
  clientId: string;
  monthId: string;
}

export function MonthWorkspace({ clientId, monthId }: MonthWorkspaceProps) {
  const {
    clients,
    monthProjects,
    isLoading,
    setActiveClientId,
    setActiveMonthProjectId,
    updateMonthProjectStatus,
    getFiles,
  } = useAccounting();

  const [files, setFiles] = useState<FileItem[]>([]);
  const [filesLoading, setFilesLoading] = useState(true);
  const [guardModalOpen, setGuardModalOpen] = useState(false);
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);

  // Match client by ID
  const client = useMemo(() => {
    return clients.find((c) => c.id === clientId) || null;
  }, [clients, clientId]);

  // Match month project by ID or periodKey (e.g. mp-acme-2026-10 or 2026-10)
  const monthProject = useMemo(() => {
    return (
      monthProjects.find(
        (p) =>
          p.clientId === clientId &&
          (p.id === monthId || p.periodKey === monthId)
      ) || null
    );
  }, [monthProjects, clientId, monthId]);

  // Synchronize active client and active month project in AccountingContext
  useEffect(() => {
    setActiveClientId(clientId);
    if (monthProject) {
      setActiveMonthProjectId(monthProject.id);
    }
  }, [clientId, monthProject, setActiveClientId, setActiveMonthProjectId]);

  // Load files for this month project
  useEffect(() => {
    if (!client || !monthProject) return;
    let isCancelled = false;

    getFiles(client.id, monthProject.id)
      .then((fetchedFiles) => {
        if (!isCancelled) {
          setFiles(fetchedFiles);
          setFilesLoading(false);
        }
      })
      .catch(() => {
        if (!isCancelled) {
          toast.error("Failed to load working papers for this period.");
          setFilesLoading(false);
        }
      });

    return () => {
      isCancelled = true;
    };
  }, [client, monthProject, getFiles]);

  const handleRefreshFiles = useCallback(async () => {
    if (!client || !monthProject) return;
    try {
      const fetched = await getFiles(client.id, monthProject.id);
      setFiles(fetched);
    } catch {
      toast.error("Failed to refresh working papers.");
    }
  }, [client, monthProject, getFiles]);

  // Handle status transitions
  const handleStatusChange = async (newStatus: MonthProjectStatus) => {
    if (!monthProject) return;

    if (newStatus === "closed") {
      setGuardModalOpen(true);
      return;
    }

    try {
      setIsUpdatingStatus(true);
      await updateMonthProjectStatus(monthProject.id, newStatus);
      toast.success(
        `Period status updated to ${getStatusLabel(newStatus)}`,
        {
          description: `${monthProject.periodLabel} is now marked ${getStatusLabel(newStatus)}.`,
        }
      );
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Failed to update status.";
      toast.error(message);
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  const handleConfirmClose = async () => {
    if (!monthProject) return;
    try {
      setIsUpdatingStatus(true);
      await updateMonthProjectStatus(monthProject.id, "closed");
      toast.success(`Period ${monthProject.periodLabel} closed`, {
        description: "Accounting period is finalized and working papers are locked.",
      });
      setGuardModalOpen(false);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Failed to close period.";
      toast.error(message);
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  if (isLoading) {
    return (
      <div className="mx-auto w-full max-w-6xl px-5 py-16 sm:px-8">
        <div className="flex items-center gap-3 text-sm text-muted">
          <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin text-accent" />
          Loading accounting workspace...
        </div>
      </div>
    );
  }

  if (!client) {
    return (
      <div className="mx-auto w-full max-w-3xl px-5 py-16 sm:px-8">
        <div className="rounded-xl border border-border bg-surface p-8 text-center shadow-xs">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-danger-soft text-danger">
            <Calendar aria-hidden="true" className="h-6 w-6" />
          </div>
          <h2 className="mt-4 text-lg font-semibold text-foreground">
            Client Not Found
          </h2>
          <p className="mt-2 text-sm text-muted">
            The client <code className="font-mono text-xs">{clientId}</code> does not exist.
          </p>
          <div className="mt-6">
            <Link
              href="/clients"
              className="inline-flex items-center gap-2 rounded-md bg-accent px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-accent-hover"
            >
              <ArrowLeft aria-hidden="true" className="h-4 w-4" />
              Return to Client Directory
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (!monthProject) {
    return (
      <div className="mx-auto w-full max-w-3xl px-5 py-16 sm:px-8">
        <div className="rounded-xl border border-border bg-surface p-8 text-center shadow-xs">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-amber-50 text-amber-600">
            <Calendar aria-hidden="true" className="h-6 w-6" />
          </div>
          <h2 className="mt-4 text-lg font-semibold text-foreground">
            Month Project Not Found
          </h2>
          <p className="mt-2 text-sm text-muted">
            The accounting cycle <code className="font-mono text-xs">{monthId}</code> was not found for {client.name}.
          </p>
          <div className="mt-6">
            <Link
              href={`/clients/${client.id}`}
              className="inline-flex items-center gap-2 rounded-md bg-accent px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-accent-hover"
            >
              <ArrowLeft aria-hidden="true" className="h-4 w-4" />
              Return to {client.name} Profile
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-6xl px-5 py-8 sm:px-8 lg:py-10">
      {/* Month Workspace Header with Status Switcher */}
      <MonthWorkspaceHeader
        client={client}
        monthProject={monthProject}
        onStatusChange={handleStatusChange}
        isUpdatingStatus={isUpdatingStatus}
      />

      {/* Categorized Folders Explorer */}
      <div className="mt-8">
        {filesLoading ? (
          <div className="flex items-center justify-center rounded-xl border border-border bg-surface p-12 text-sm text-muted">
            <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin text-accent mr-2" />
            Loading working papers...
          </div>
        ) : (
          <CategoryFolderExplorer
            monthProject={monthProject}
            files={files}
            clientName={client.name}
            onRefreshFiles={handleRefreshFiles}
          />
        )}
      </div>

      {/* Close Guard Confirmation Modal */}
      <CloseMonthGuardModal
        open={guardModalOpen}
        onClose={() => setGuardModalOpen(false)}
        onConfirm={handleConfirmClose}
        monthLabel={monthProject.periodLabel}
        clientName={client.name}
        isSubmitting={isUpdatingStatus}
      />
    </div>
  );
}

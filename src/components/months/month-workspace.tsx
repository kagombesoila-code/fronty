"use client";

import { useEffect, useMemo, useState, useCallback } from "react";
import Link from "next/link";
import { ArrowLeft, Plus } from "lucide-react";
import { toast } from "sonner";
import { FileItem } from "@/types";
import { useAccounting } from "@/lib/context/accounting-context";
import { formatFileSize } from "@/lib/format";
import { getFileKindMetadata } from "@/lib/file-utils";
import { isPdfInvoiceFile, getProjectExtractionProgress } from "@/lib/utils/file-format";
import { UploadFilesModal } from "@/components/files/upload-files-modal";
import { FilePreviewModal } from "@/components/files/file-preview-modal";
import { DeleteFileModal } from "@/components/files/delete-file-modal";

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
  } = useAccounting();

  const [files, setFiles] = useState<FileItem[]>([]);
  const [filesLoading, setFilesLoading] = useState(true);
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

  // Load project's files (flat list) and auto-resume pending PDF extractions
  useEffect(() => {
    if (!client || !monthProject) return;
    let isCancelled = false;

    getFiles(client.id, monthProject.id)
      .then((fetched) => {
        if (!isCancelled) {
          setFiles(fetched);
          setFilesLoading(false);

          const hasPending = fetched.some(
            (f) =>
              isPdfInvoiceFile(f.name, f.mimeType) &&
              (f.extractionStatus === "pending" ||
                (!f.extractionStatus && f.mimeType === "application/pdf"))
          );

          if (hasPending) {
            void processProjectDocumentExtractions(
              client.id,
              monthProject.id,
              (updated) => {
                if (!isCancelled) {
                  setFiles((prev) =>
                    prev.map((f) => (f.id === updated.id ? updated : f))
                  );
                }
              }
            );
          }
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
  }, [client, monthProject, getFiles, processProjectDocumentExtractions]);

  const handleUploadSuccess = useCallback(
    (uploaded: FileItem[]) => {
      setFiles((prev) => [...uploaded, ...prev]);
      if (client && monthProject) {
        void processProjectDocumentExtractions(
          client.id,
          monthProject.id,
          (updated) => {
            setFiles((prev) =>
              prev.map((f) => (f.id === updated.id ? updated : f))
            );
          }
        );
      }
    },
    [client, monthProject, processProjectDocumentExtractions]
  );

  const handleDeleteFile = async (file: FileItem) => {
    try {
      await deleteFile(file.id, client?.id, monthProject?.id);
      setFiles((prev) => prev.filter((f) => f.id !== file.id));
      toast.success("Document deleted", {
        description: `${file.name} was removed from this project.`,
      });
      setFileToDelete(null);
    } catch {
      toast.error("Failed to delete document.");
    }
  };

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
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between pb-8">
        <div className="flex items-center gap-3">
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-900">
            {monthProject.projectType} · {monthProject.projectTime}
          </h1>
          {progress.totalPdfs > 0 && (
            <span className="inline-flex items-center rounded-full border border-zinc-200 bg-zinc-50 px-2.5 py-0.5 text-xs font-medium text-zinc-600 tabular-nums">
              {progress.completed}/{progress.totalPdfs} extracted
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={() => setUploadModalOpen(true)}
          className="inline-flex items-center gap-1.5 rounded bg-zinc-900 px-3.5 py-2 text-sm font-medium text-white transition-colors hover:bg-zinc-800"
        >
          <Plus className="h-4 w-4" />
          <span>New Documents</span>
        </button>
      </div>

      {/* Documents Flat List */}
      {files.length === 0 ? (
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

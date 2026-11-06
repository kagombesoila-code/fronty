"use client";

import { useState } from "react";
import { AlertTriangle, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { FileItem } from "@/types";
import { useAccounting } from "@/lib/context/accounting-context";
import { Modal } from "@/components/ui/modal";
import { formatFileSize } from "@/lib/format";
import { getCategoryUiConfig } from "@/lib/constants/categories";

interface DeleteFileModalProps {
  file: FileItem | null;
  open: boolean;
  onClose: () => void;
  onSuccess?: () => void;
  onConfirm?: (file: FileItem) => Promise<void>;
}

export function DeleteFileModal({
  file,
  open,
  onClose,
  onSuccess,
  onConfirm,
}: DeleteFileModalProps) {
  const { deleteFile } = useAccounting();
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!file) return null;

  const categoryConfig = getCategoryUiConfig(file.category);

  const handleClose = () => {
    setDeleting(false);
    setError(null);
    onClose();
  };

  const handleDelete = async () => {
    setDeleting(true);
    setError(null);

    try {
      if (onConfirm) {
        await onConfirm(file);
      } else {
        await deleteFile(file.id, file.clientId, file.monthProjectId);
        toast.success("File deleted", {
          description: `"${file.name}" was permanently removed and folder counts were updated.`,
        });
        onSuccess?.();
      }
      handleClose();
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : "The file could not be deleted. Please try again.";
      setError(msg);
      toast.error(msg);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title="Delete working paper?"
      description="This action cannot be undone."
      size="sm"
      footer={
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={handleClose}
            className="inline-flex h-9 items-center justify-center rounded-md border border-border-strong bg-surface px-4 text-xs font-semibold text-foreground transition-colors hover:bg-surface-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleDelete}
            disabled={deleting}
            className="inline-flex h-9 items-center justify-center gap-1.5 rounded-md bg-danger px-4 text-xs font-semibold text-white transition-colors hover:bg-red-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-danger disabled:cursor-not-allowed disabled:opacity-60"
          >
            {deleting ? (
              <Loader2 aria-hidden="true" className="h-3.5 w-3.5 animate-spin" />
            ) : null}
            Delete permanently
          </button>
        </div>
      }
    >
      <div className="flex gap-4">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-danger-soft text-danger">
          <AlertTriangle aria-hidden="true" className="h-5 w-5" />
        </div>
        <div className="min-w-0 space-y-3">
          <p className="text-xs leading-relaxed text-slate-600">
            You are about to permanently delete{" "}
            <span className="font-semibold text-foreground">{file.name}</span>.
            The binary file will be removed from Cloud Storage and its document metadata
            will be deleted from Cloud Firestore.
          </p>

          <dl className="grid grid-cols-2 gap-3 rounded-md bg-surface-subtle p-3 text-xs">
            <div>
              <dt className="text-[11px] text-muted">Folder Classification</dt>
              <dd className="mt-0.5 font-medium text-foreground">
                {categoryConfig.label}
              </dd>
            </div>
            <div>
              <dt className="text-[11px] text-muted">File Size</dt>
              <dd className="mt-0.5 font-medium tabular-nums text-foreground">
                {formatFileSize(file.sizeBytes)}
              </dd>
            </div>
          </dl>

          {error ? (
            <p role="alert" className="text-xs text-danger">
              {error}
            </p>
          ) : null}
        </div>
      </div>
    </Modal>
  );
}

"use client";

import { useMemo, useState } from "react";
import { AlertTriangle, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Client } from "@/types";
import { useAccounting } from "@/lib/context/accounting-context";
import { Modal } from "@/components/ui/modal";

interface DeleteClientModalProps {
  client: Client | null;
  open: boolean;
  onClose: () => void;
}

export function DeleteClientModal({
  client,
  open,
  onClose,
}: DeleteClientModalProps) {
  const { monthProjects, deleteClient } = useAccounting();
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const clientProjects = useMemo(
    () =>
      client
        ? monthProjects.filter((project) => project.clientId === client.id)
        : [],
    [client, monthProjects]
  );

  const documentCount = useMemo(
    () =>
      clientProjects.reduce(
        (total, project) => total + (project.fileCounts?.total ?? 0),
        0
      ),
    [clientProjects]
  );

  if (!client) return null;

  const handleClose = () => {
    setDeleting(false);
    setError(null);
    onClose();
  };

  const handleDelete = async () => {
    setDeleting(true);
    setError(null);

    try {
      await deleteClient(client.id);
      handleClose();
      toast.success("Client deleted", {
        description: `${client.name}, ${clientProjects.length} month close ${
          clientProjects.length === 1 ? "cycle" : "cycles"
        }, and ${documentCount} ${
          documentCount === 1 ? "document were" : "documents were"
        } removed.`,
      });
    } catch (deleteError) {
      setError(
        deleteError instanceof Error
          ? deleteError.message
          : "The client could not be deleted. Please try again."
      );
    } finally {
      setDeleting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title="Delete client profile?"
      description="This action cannot be undone."
      size="sm"
      footer={
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={handleClose}
            className="inline-flex h-10 items-center justify-center rounded-md border border-border-strong bg-surface px-4 text-sm font-medium text-foreground transition-colors hover:bg-surface-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleDelete}
            disabled={deleting}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-md bg-danger px-4 text-sm font-medium text-white transition-colors hover:bg-red-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-danger focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {deleting ? (
              <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />
            ) : null}
            Delete client
          </button>
        </div>
      }
    >
      <div className="flex gap-4">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-danger-soft text-danger">
          <AlertTriangle aria-hidden="true" className="h-5 w-5" />
        </div>
        <div className="min-w-0 space-y-4">
          <p className="text-sm leading-relaxed text-slate-600">
            You are about to delete{" "}
            <span className="font-semibold text-foreground">{client.name}</span>
            . The client profile and every record filed beneath it will be
            permanently removed.
          </p>

          <dl className="grid grid-cols-2 gap-4 rounded-md bg-surface-subtle px-4 py-3">
            <div>
              <dt className="text-xs text-muted">Month close cycles</dt>
              <dd className="mt-1 text-lg font-semibold tabular-nums text-foreground">
                {clientProjects.length}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted">Filed documents</dt>
              <dd className="mt-1 text-lg font-semibold tabular-nums text-foreground">
                {documentCount}
              </dd>
            </div>
          </dl>

          {error ? (
            <p role="alert" className="text-sm leading-relaxed text-danger">
              {error}
            </p>
          ) : null}
        </div>
      </div>
    </Modal>
  );
}

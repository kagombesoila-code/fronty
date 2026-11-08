"use client";

import { useState, useEffect } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Client, MonthProject, ProjectType } from "@/types";
import { useAccounting } from "@/lib/context/accounting-context";
import { Modal } from "@/components/ui/modal";

interface AddMonthProjectModalProps {
  open: boolean;
  onClose: () => void;
  client?: Client;
  existingProjects?: MonthProject[];
  onCreated?: (project: MonthProject) => void;
  onOpenAddClient?: () => void;
}

const PROJECT_TYPE_PRESETS: ProjectType[] = [
  "Tax Filing",
  "Monthly Bookkeeping",
  "Payroll",
  "Audit",
  "Advisory",
];

const TIME_SUGGESTIONS = [
  "November 2026",
  "October 2026",
  "Q4 2026",
  "Q3 2026",
  "FY 2026",
];

export function AddMonthProjectModal({
  open,
  onClose,
  client,
  onCreated,
  onOpenAddClient,
}: AddMonthProjectModalProps) {
  const { clients, createMonthProject } = useAccounting();

  const [clientId, setClientId] = useState<string>(client?.id || clients[0]?.id || "");
  const [projectType, setProjectType] = useState<ProjectType>("Tax Filing");
  const [customType, setCustomType] = useState<string>("");
  const [projectTime, setProjectTime] = useState<string>("");
  const [submitting, setSubmitting] = useState(false);

  // Synchronize client selection whenever modal opens or client list updates
  useEffect(() => {
    if (open) {
      if (client?.id) {
        setClientId(client.id);
      } else if (clientId && clients.some((c) => c.id === clientId)) {
        // Keep current valid selection
      } else if (clients.length > 0) {
        setClientId(clients[0].id);
      } else {
        setClientId("");
      }
    }
  }, [open, client, clients]);

  const selectedClient = client || clients.find((c) => c.id === clientId) || clients[0];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedClient) {
      toast.error("Please select a client.");
      return;
    }

    const finalType = projectType === "Custom" ? customType.trim() : projectType;
    if (!finalType) {
      toast.error("Please specify a project type.");
      return;
    }

    if (!projectTime.trim()) {
      toast.error("Please enter a project time.");
      return;
    }

    setSubmitting(true);
    try {
      const created = await createMonthProject({
        clientId: selectedClient.id,
        clientName: selectedClient.name,
        projectType: finalType,
        projectTime: projectTime.trim(),
        periodLabel: projectTime.trim(),
      });
      toast.success("Project created", {
        description: `${selectedClient.name} · ${finalType} (${projectTime.trim()})`,
      });
      setProjectTime("");
      setCustomType("");
      setProjectType("Tax Filing");
      onCreated?.(created);
      onClose();
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to create project.";
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal isOpen={open} onClose={onClose} title="New Project">
      <form onSubmit={handleSubmit} className="space-y-5">
        {/* Client Name */}
        <div>
          <label htmlFor="client-select" className="block text-sm font-medium text-zinc-900">
            Client Name
          </label>
          {client ? (
            <div className="mt-1.5 rounded border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm text-zinc-800">
              {client.name}
            </div>
          ) : clients.length === 0 ? (
            <div className="mt-1.5 flex items-center justify-between rounded border border-dashed border-zinc-300 bg-zinc-50 px-3 py-2 text-xs text-zinc-500">
              <span>No clients found.</span>
              {onOpenAddClient ? (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenAddClient();
                  }}
                  className="font-medium text-zinc-900 underline hover:text-zinc-700"
                >
                  Create a client
                </button>
              ) : null}
            </div>
          ) : (
            <select
              id="client-select"
              value={clientId || selectedClient?.id || ""}
              onChange={(e) => setClientId(e.target.value)}
              className="mt-1.5 block w-full rounded border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-zinc-900 focus:outline-none"
            >
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          )}
        </div>

        {/* Project Type */}
        <div>
          <label className="block text-sm font-medium text-zinc-900">
            Project Type
          </label>
          <div className="mt-2 flex flex-wrap gap-2">
            {PROJECT_TYPE_PRESETS.map((preset) => (
              <button
                type="button"
                key={preset}
                onClick={() => setProjectType(preset)}
                className={`rounded px-3 py-1.5 text-xs font-medium transition-colors ${
                  projectType === preset
                    ? "bg-zinc-900 text-white"
                    : "bg-zinc-100 text-zinc-700 hover:bg-zinc-200"
                }`}
              >
                {preset}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setProjectType("Custom")}
              className={`rounded px-3 py-1.5 text-xs font-medium transition-colors ${
                projectType === "Custom"
                  ? "bg-zinc-900 text-white"
                  : "bg-zinc-100 text-zinc-700 hover:bg-zinc-200"
              }`}
            >
              Other...
            </button>
          </div>
          {projectType === "Custom" && (
            <input
              type="text"
              placeholder="e.g. Sales Tax Return, Valuation"
              value={customType}
              onChange={(e) => setCustomType(e.target.value)}
              className="mt-2 block w-full rounded border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-zinc-900 focus:outline-none"
              autoFocus
            />
          )}
        </div>

        {/* Project Time */}
        <div>
          <label htmlFor="project-time" className="block text-sm font-medium text-zinc-900">
            Project Time
          </label>
          <input
            id="project-time"
            type="text"
            value={projectTime}
            onChange={(e) => setProjectTime(e.target.value)}
            placeholder="e.g. November 2026, Q4 2026, 2026-11"
            className="mt-1.5 block w-full rounded border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-zinc-900 focus:outline-none"
          />
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <span className="text-xs text-zinc-400">Suggestions:</span>
            {TIME_SUGGESTIONS.map((sug) => (
              <button
                key={sug}
                type="button"
                onClick={() => setProjectTime(sug)}
                className="text-xs text-zinc-600 underline-offset-2 hover:underline"
              >
                {sug}
              </button>
            ))}
          </div>
        </div>

        {/* Modal Actions */}
        <div className="flex justify-end gap-3 pt-3">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="rounded px-4 py-2 text-sm font-medium text-zinc-600 hover:bg-zinc-100 disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting || !selectedClient}
            className="inline-flex items-center gap-2 rounded bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800 disabled:opacity-50"
          >
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            Create Project
          </button>
        </div>
      </form>
    </Modal>
  );
}

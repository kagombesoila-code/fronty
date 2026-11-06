"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ChevronRight, Plus } from "lucide-react";
import { toast } from "sonner";
import { MonthProject } from "@/types";
import { useAccounting } from "@/lib/context/accounting-context";
import { AddMonthProjectModal } from "@/components/months/add-month-project-modal";
import { DeleteProjectModal } from "@/components/months/delete-project-modal";

interface ClientDetailDashboardProps {
  clientId: string;
}

export function ClientDetailDashboard({ clientId }: ClientDetailDashboardProps) {
  const { clients, monthProjects, isLoading, deleteMonthProject } = useAccounting();

  const [addProjectOpen, setAddProjectOpen] = useState(false);
  const [projectToDelete, setProjectToDelete] = useState<MonthProject | null>(null);

  const client = useMemo(() => {
    return clients.find((c) => c.id === clientId) || null;
  }, [clients, clientId]);

  const clientProjects = useMemo(() => {
    return monthProjects.filter((p) => p.clientId === clientId);
  }, [monthProjects, clientId]);

  const handleDeleteConfirm = async () => {
    if (!projectToDelete) return;
    try {
      await deleteMonthProject(projectToDelete.id);
      toast.success("Project deleted", {
        description: `${projectToDelete.projectType} has been removed.`,
      });
    } catch {
      toast.error("Failed to delete project.");
    }
  };

  if (isLoading) {
    return (
      <div className="rounded border border-zinc-200 bg-white p-8 text-center text-sm text-zinc-500">
        Loading client...
      </div>
    );
  }

  if (!client) {
    return (
      <div className="rounded border border-zinc-200 bg-white p-8 text-center">
        <h2 className="text-base font-semibold text-zinc-900">Client Not Found</h2>
        <p className="mt-1 text-sm text-zinc-500">
          The requested client does not exist or may have been removed.
        </p>
        <Link
          href="/clients"
          className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-zinc-900 underline underline-offset-4 hover:text-zinc-700"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Clients
        </Link>
      </div>
    );
  }

  return (
    <div>
      {/* Quiet Back Link */}
      <div className="mb-4">
        <Link
          href="/clients"
          className="inline-flex items-center gap-1.5 text-xs text-zinc-500 transition-colors hover:text-zinc-900"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Clients</span>
        </Link>
      </div>

      {/* Page Header: Client Name + Single Primary CTA */}
      <div className="flex items-center justify-between pb-8">
        <h1 className="text-2xl font-semibold tracking-tight text-zinc-900">
          {client.name}
        </h1>
        <button
          type="button"
          onClick={() => setAddProjectOpen(true)}
          className="inline-flex items-center gap-1.5 rounded bg-zinc-900 px-3.5 py-2 text-sm font-medium text-white transition-colors hover:bg-zinc-800"
        >
          <Plus className="h-4 w-4" />
          <span>New Project</span>
        </button>
      </div>

      {/* Projects List Container */}
      {clientProjects.length === 0 ? (
        <div className="rounded border border-zinc-200 bg-white p-12 text-center">
          <p className="text-sm font-medium text-zinc-900">No projects for {client.name}</p>
          <p className="mt-1 text-sm text-zinc-500">
            Create an engagement or tax filing project to store client documents.
          </p>
          <button
            type="button"
            onClick={() => setAddProjectOpen(true)}
            className="mt-4 inline-flex items-center gap-1.5 rounded bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-zinc-800"
          >
            <Plus className="h-3.5 w-3.5" />
            Create Project
          </button>
        </div>
      ) : (
        <div className="divide-y divide-zinc-200 rounded border border-zinc-200 bg-white">
          {clientProjects.map((project) => {
            const projectLink = `/clients/${client.id}/months/${project.id}`;

            return (
              <div
                key={project.id}
                className="group flex items-center justify-between px-5 py-4 transition-colors hover:bg-zinc-50"
              >
                <Link
                  href={projectLink}
                  className="flex flex-1 items-center gap-3 text-sm font-medium text-zinc-900"
                >
                  <span>{project.projectType}</span>
                </Link>

                <div className="flex items-center gap-6">
                  <span className="text-sm tabular-nums text-zinc-500">
                    {project.projectTime}
                  </span>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setProjectToDelete(project);
                    }}
                    className="text-xs text-zinc-400 opacity-0 transition-all hover:text-rose-600 group-hover:opacity-100"
                    title="Delete project"
                  >
                    Delete
                  </button>

                  <Link href={projectLink} className="text-zinc-400 hover:text-zinc-700">
                    <ChevronRight className="h-4 w-4" />
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Scoped Add Project Modal */}
      <AddMonthProjectModal
        open={addProjectOpen}
        onClose={() => setAddProjectOpen(false)}
        client={client}
      />

      {/* Delete Project Modal */}
      {projectToDelete && (
        <DeleteProjectModal
          isOpen={true}
          onClose={() => setProjectToDelete(null)}
          onConfirm={handleDeleteConfirm}
          projectName={`${client.name} · ${projectToDelete.projectType}`}
        />
      )}
    </div>
  );
}

"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronRight, Plus } from "lucide-react";
import { toast } from "sonner";
import { MonthProject } from "@/types";
import { useAccounting } from "@/lib/context/accounting-context";
import { AddMonthProjectModal } from "@/components/months/add-month-project-modal";
import { AddClientModal } from "@/components/clients/add-client-modal";
import { DeleteProjectModal } from "@/components/months/delete-project-modal";

export default function ProjectsPage() {
  const { clients, monthProjects, isLoading, deleteMonthProject } = useAccounting();

  const [addProjectOpen, setAddProjectOpen] = useState(false);
  const [addClientOpen, setAddClientOpen] = useState(false);
  const [projectToDelete, setProjectToDelete] = useState<MonthProject | null>(null);

  const handleDeleteConfirm = async () => {
    if (!projectToDelete) return;
    try {
      await deleteMonthProject(projectToDelete.id);
      toast.success("Project deleted", {
        description: `${projectToDelete.clientName || "Project"} has been removed.`,
      });
    } catch {
      toast.error("Failed to delete project.");
    }
  };

  return (
    <div>
      {/* Page Header: Strictly One Primary CTA */}
      <div className="flex items-center justify-between pb-8">
        <h1 className="text-2xl font-semibold tracking-tight text-zinc-900">
          Projects
        </h1>
        <button
          type="button"
          onClick={() => {
            if (clients.length === 0) {
              setAddClientOpen(true);
            } else {
              setAddProjectOpen(true);
            }
          }}
          className="inline-flex items-center gap-1.5 rounded bg-zinc-900 px-3.5 py-2 text-sm font-medium text-white transition-colors hover:bg-zinc-800"
        >
          <Plus className="h-4 w-4" />
          <span>New Project</span>
        </button>
      </div>

      {/* Projects List Container */}
      {isLoading ? (
        <div className="rounded border border-zinc-200 bg-white p-8 text-center text-sm text-zinc-500">
          Loading projects...
        </div>
      ) : clients.length === 0 ? (
        <div className="rounded border border-zinc-200 bg-white p-12 text-center">
          <p className="text-sm font-medium text-zinc-900">No clients yet</p>
          <p className="mt-1 text-sm text-zinc-500">
            Create your first client to get started, then add projects and upload documents.
          </p>
          <button
            type="button"
            onClick={() => setAddClientOpen(true)}
            className="mt-4 inline-flex items-center gap-1.5 rounded bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-zinc-800"
          >
            <Plus className="h-3.5 w-3.5" />
            Create Client
          </button>
        </div>
      ) : monthProjects.length === 0 ? (
        <div className="rounded border border-zinc-200 bg-white p-12 text-center">
          <p className="text-sm font-medium text-zinc-900">No projects yet</p>
          <p className="mt-1 text-sm text-zinc-500">
            Create your first accounting project to begin organizing files.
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
          {monthProjects.map((project) => {
            const projectLink = `/clients/${project.clientId}/months/${project.id}`;
            const displayName = `${project.clientName || "Client"} · ${project.projectType}`;

            return (
              <div
                key={project.id}
                className="group flex items-center justify-between px-5 py-4 transition-colors hover:bg-zinc-50"
              >
                <Link
                  href={projectLink}
                  className="flex flex-1 items-center gap-3 text-sm font-medium text-zinc-900"
                >
                  <span>{displayName}</span>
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

      {/* Add Project Modal */}
      <AddMonthProjectModal
        open={addProjectOpen}
        onClose={() => setAddProjectOpen(false)}
        onOpenAddClient={() => setAddClientOpen(true)}
      />

      {/* Add Client Modal */}
      <AddClientModal
        open={addClientOpen}
        onClose={() => setAddClientOpen(false)}
        onCreated={() => setAddProjectOpen(true)}
      />

      {/* Delete Project Modal */}
      {projectToDelete && (
        <DeleteProjectModal
          isOpen={true}
          onClose={() => setProjectToDelete(null)}
          onConfirm={handleDeleteConfirm}
          projectName={`${projectToDelete.clientName || "Client"} · ${projectToDelete.projectType}`}
        />
      )}
    </div>
  );
}

"use client";

import { ArrowUpRight, Pencil, Trash2 } from "lucide-react";
import { Client, MonthProject } from "@/types";
import { cn } from "@/lib/utils";
import { formatFiscalYearEnd, formatTaxId } from "@/lib/format";
import { ClientStatusBadge } from "./client-status-badge";

interface ClientListViewProps {
  clients: Client[];
  monthProjects: MonthProject[];
  activeClientId: string | null;
  highlightedClientId: string | null;
  onManage: (client: Client) => void;
  onEdit: (client: Client) => void;
  onDelete: (client: Client) => void;
}

export function ClientListView({
  clients,
  monthProjects,
  activeClientId,
  highlightedClientId,
  onManage,
  onEdit,
  onDelete,
}: ClientListViewProps) {
  return (
    <div className="space-y-3">
      {clients.map((client) => {
        const projects = monthProjects.filter(
          (project) => project.clientId === client.id
        );
        const documentCount = projects.reduce(
          (total, project) => total + (project.fileCounts?.total ?? 0),
          0
        );
        const isActive = activeClientId === client.id;
        const isHighlighted = highlightedClientId === client.id;

        return (
          <article
            key={client.id}
            id={`client-${client.id}`}
            tabIndex={-1}
            aria-labelledby={`client-${client.id}-name`}
            className={cn(
              "rounded-lg border bg-surface px-5 py-5 outline-none transition-colors sm:px-6",
              isHighlighted
                ? "border-accent bg-accent-soft/40"
                : isActive
                  ? "border-accent/50"
                  : "border-border hover:border-slate-300"
            )}
          >
            <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                  <h3 id={`client-${client.id}-name`}>
                    <button
                      type="button"
                      onClick={() => onManage(client)}
                      className="text-left text-base font-semibold tracking-tight text-foreground transition-colors hover:text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2"
                    >
                      {client.name}
                    </button>
                  </h3>
                  <ClientStatusBadge status={client.status} />
                </div>

                <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-slate-600">
                  <span>{client.contactPerson || "No primary contact"}</span>
                  {client.email ? (
                    <a
                      href={`mailto:${client.email}`}
                      className="text-muted underline-offset-2 transition-colors hover:text-accent hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2"
                    >
                      {client.email}
                    </a>
                  ) : null}
                  {client.phone ? (
                    <a
                      href={`tel:${client.phone.replace(/[^\d+]/g, "")}`}
                      className="tabular-nums text-muted underline-offset-2 transition-colors hover:text-accent hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2"
                    >
                      {client.phone}
                    </a>
                  ) : null}
                </p>

                <p className="mt-3 line-clamp-2 max-w-3xl text-sm leading-relaxed text-slate-600">
                  {client.notes || "No internal notes recorded."}
                </p>
              </div>

              <div className="flex shrink-0 flex-wrap gap-2 lg:justify-end">
                <button
                  type="button"
                  onClick={() => onManage(client)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-md border border-accent/25 bg-accent-soft px-3 text-xs font-medium text-accent transition-colors hover:bg-accent/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2"
                  aria-label={`Manage ${client.name}`}
                >
                  <ArrowUpRight aria-hidden="true" className="h-3.5 w-3.5" />
                  Manage
                </button>
                <button
                  type="button"
                  onClick={() => onEdit(client)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-md border border-border-strong bg-surface px-3 text-xs font-medium text-foreground transition-colors hover:bg-surface-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2"
                  aria-label={`Edit ${client.name}`}
                >
                  <Pencil aria-hidden="true" className="h-3.5 w-3.5" />
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => onDelete(client)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-md border border-transparent px-3 text-xs font-medium text-muted transition-colors hover:bg-danger-soft hover:text-danger focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-danger focus-visible:ring-offset-2"
                  aria-label={`Delete ${client.name}`}
                >
                  <Trash2 aria-hidden="true" className="h-3.5 w-3.5" />
                  Delete
                </button>
              </div>
            </div>

            <dl className="mt-5 grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-4">
              <div>
                <dt className="text-xs text-muted">Tax ID</dt>
                <dd className="mt-1 text-sm font-medium tabular-nums text-foreground">
                  {formatTaxId(client.taxId)}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted">Fiscal year end</dt>
                <dd className="mt-1 text-sm font-medium tabular-nums text-foreground">
                  {formatFiscalYearEnd(client.fiscalYearEnd)}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted">Month projects</dt>
                <dd className="mt-1 text-sm font-medium tabular-nums text-foreground">
                  {projects.length}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted">Filed documents</dt>
                <dd className="mt-1 text-sm font-medium tabular-nums text-foreground">
                  {documentCount}
                </dd>
              </div>
            </dl>
          </article>
        );
      })}
    </div>
  );
}

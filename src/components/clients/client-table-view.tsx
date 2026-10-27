"use client";

import { useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ArrowUpRight,
  Pencil,
  Trash2,
} from "lucide-react";
import { Client, MonthProject } from "@/types";
import { cn } from "@/lib/utils";
import { formatFiscalYearEnd, formatTaxId } from "@/lib/format";
import { ClientStatusBadge } from "./client-status-badge";

type SortKey = "name" | "status";
type SortDirection = "asc" | "desc";

interface ClientTableViewProps {
  clients: Client[];
  monthProjects: MonthProject[];
  activeClientId: string | null;
  highlightedClientId: string | null;
  onManage: (client: Client) => void;
  onEdit: (client: Client) => void;
  onDelete: (client: Client) => void;
}

export function ClientTableView({
  clients,
  monthProjects,
  activeClientId,
  highlightedClientId,
  onManage,
  onEdit,
  onDelete,
}: ClientTableViewProps) {
  const [sort, setSort] = useState<{ key: SortKey; direction: SortDirection }>({
    key: "name",
    direction: "asc",
  });

  const sortedClients = useMemo(() => {
    const factor = sort.direction === "asc" ? 1 : -1;
    return [...clients].sort((first, second) => {
      if (sort.key === "status") {
        const statusOrder = first.status.localeCompare(second.status) * factor;
        if (statusOrder !== 0) return statusOrder;
      }
      return first.name.localeCompare(second.name) * factor;
    });
  }, [clients, sort]);

  const toggleSort = (key: SortKey) => {
    setSort((current) =>
      current.key === key
        ? { key, direction: current.direction === "asc" ? "desc" : "asc" }
        : { key, direction: "asc" }
    );
  };

  const sortIcon = (key: SortKey) => {
    if (sort.key !== key) {
      return <ArrowUpDown aria-hidden="true" className="h-3.5 w-3.5" />;
    }
    return sort.direction === "asc" ? (
      <ArrowUp aria-hidden="true" className="h-3.5 w-3.5" />
    ) : (
      <ArrowDown aria-hidden="true" className="h-3.5 w-3.5" />
    );
  };

  return (
    <div className="overflow-hidden rounded-lg border border-border bg-surface">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[880px] text-left">
          <caption className="sr-only">
            Client portfolio with contact details and operating status
          </caption>
          <thead>
            <tr className="bg-surface-subtle/70">
              <th
                scope="col"
                aria-sort={
                  sort.key === "name"
                    ? sort.direction === "asc"
                      ? "ascending"
                      : "descending"
                    : "none"
                }
                className="whitespace-nowrap px-4 py-3 text-xs font-medium text-muted"
              >
                <button
                  type="button"
                  onClick={() => toggleSort("name")}
                  className="inline-flex items-center gap-1.5 rounded text-xs font-medium text-muted transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                >
                  Client
                  {sortIcon("name")}
                </button>
              </th>
              <th
                scope="col"
                className="whitespace-nowrap px-4 py-3 text-xs font-medium text-muted"
              >
                Primary contact
              </th>
              <th
                scope="col"
                className="whitespace-nowrap px-4 py-3 text-xs font-medium text-muted"
              >
                Phone
              </th>
              <th
                scope="col"
                className="whitespace-nowrap px-4 py-3 text-xs font-medium text-muted"
              >
                Fiscal year end
              </th>
              <th
                scope="col"
                aria-sort={
                  sort.key === "status"
                    ? sort.direction === "asc"
                      ? "ascending"
                      : "descending"
                    : "none"
                }
                className="whitespace-nowrap px-4 py-3 text-xs font-medium text-muted"
              >
                <button
                  type="button"
                  onClick={() => toggleSort("status")}
                  className="inline-flex items-center gap-1.5 rounded text-xs font-medium text-muted transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                >
                  Status
                  {sortIcon("status")}
                </button>
              </th>
              <th
                scope="col"
                className="whitespace-nowrap px-4 py-3 text-right text-xs font-medium text-muted"
              >
                Projects
              </th>
              <th
                scope="col"
                className="whitespace-nowrap px-4 py-3 text-right text-xs font-medium text-muted"
              >
                Actions
              </th>
            </tr>
          </thead>
          <tbody>
            {sortedClients.map((client) => {
              const projectCount = monthProjects.filter(
                (project) => project.clientId === client.id
              ).length;
              const isActive = activeClientId === client.id;
              const isHighlighted = highlightedClientId === client.id;

              return (
                <tr
                  key={client.id}
                  id={`client-${client.id}`}
                  tabIndex={-1}
                  className={cn(
                    "border-t border-border align-middle transition-colors",
                    isHighlighted
                      ? "bg-accent-soft/50"
                      : isActive
                        ? "bg-accent-soft/25"
                        : "hover:bg-surface-subtle/60"
                  )}
                >
                  <td className="px-4 py-4">
                    <button
                      type="button"
                      onClick={() => onManage(client)}
                      className="block max-w-[240px] truncate text-left text-sm font-medium text-foreground transition-colors hover:text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2"
                      aria-label={`Manage ${client.name}`}
                    >
                      {client.name}
                    </button>
                    <p className="mt-0.5 text-xs tabular-nums text-muted">
                      {formatTaxId(client.taxId)}
                    </p>
                  </td>
                  <td className="px-4 py-4">
                    <p className="text-sm text-foreground">
                      {client.contactPerson || "—"}
                    </p>
                    {client.email ? (
                      <a
                        href={`mailto:${client.email}`}
                        className="mt-0.5 block max-w-[220px] truncate text-xs text-muted underline-offset-2 transition-colors hover:text-accent hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                      >
                        {client.email}
                      </a>
                    ) : null}
                  </td>
                  <td className="whitespace-nowrap px-4 py-4 text-sm tabular-nums text-slate-600">
                    {client.phone || "—"}
                  </td>
                  <td className="whitespace-nowrap px-4 py-4 text-sm tabular-nums text-slate-600">
                    {formatFiscalYearEnd(client.fiscalYearEnd)}
                  </td>
                  <td className="whitespace-nowrap px-4 py-4">
                    <ClientStatusBadge status={client.status} />
                  </td>
                  <td className="whitespace-nowrap px-4 py-4 text-right text-sm tabular-nums text-slate-600">
                    {projectCount}
                  </td>
                  <td className="whitespace-nowrap px-4 py-4">
                    <div className="flex items-center justify-end gap-1">
                      <button
                        type="button"
                        onClick={() => onManage(client)}
                        aria-label={`Manage ${client.name}`}
                        title="Manage"
                        className="flex h-8 w-8 items-center justify-center rounded-md text-accent transition-colors hover:bg-accent-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                      >
                        <ArrowUpRight aria-hidden="true" className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onEdit(client)}
                        aria-label={`Edit ${client.name}`}
                        title="Edit"
                        className="flex h-8 w-8 items-center justify-center rounded-md text-muted transition-colors hover:bg-surface-subtle hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                      >
                        <Pencil aria-hidden="true" className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDelete(client)}
                        aria-label={`Delete ${client.name}`}
                        title="Delete"
                        className="flex h-8 w-8 items-center justify-center rounded-md text-muted transition-colors hover:bg-danger-soft hover:text-danger focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-danger"
                      >
                        <Trash2 aria-hidden="true" className="h-4 w-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Plus, X } from "lucide-react";
import { Client } from "@/types";
import { useAccounting } from "@/lib/context/accounting-context";
import { ClientMetricsBar } from "./client-metrics-bar";
import {
  ClientStatusFilter,
  ClientToolbar,
  ClientViewMode,
} from "./client-toolbar";
import { ClientListView } from "./client-list-view";
import { ClientTableView } from "./client-table-view";
import { ClientEmptyState } from "./client-empty-state";
import { AddClientModal } from "./add-client-modal";
import { EditClientModal } from "./edit-client-modal";
import { DeleteClientModal } from "./delete-client-modal";

const VIEW_STORAGE_KEY = "ledgerflow_clients_view_v1";

export function ClientDirectory() {
  const {
    clients,
    monthProjects,
    isLoading,
    activeClient,
    activeClientId,
    setActiveClientId,
    setActiveMonthProjectId,
  } = useAccounting();

  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<ClientStatusFilter>("all");
  const [view, setView] = useState<ClientViewMode>(() => {
    if (typeof window === "undefined") return "list";
    try {
      const storedView = window.localStorage.getItem(VIEW_STORAGE_KEY);
      return storedView === "table" ? "table" : "list";
    } catch {
      return "list";
    }
  });
  const [addOpen, setAddOpen] = useState(false);
  const [editingClient, setEditingClient] = useState<Client | null>(null);
  const [deletingClient, setDeletingClient] = useState<Client | null>(null);
  const [highlightedClientId, setHighlightedClientId] = useState<string | null>(
    null
  );

  useEffect(() => {
    if (!highlightedClientId) return;

    const element = document.getElementById(`client-${highlightedClientId}`);
    element?.scrollIntoView({ behavior: "smooth", block: "center" });
    element?.focus({ preventScroll: true });

    const timer = window.setTimeout(() => setHighlightedClientId(null), 2800);
    return () => window.clearTimeout(timer);
  }, [highlightedClientId, view]);

  const counts = useMemo(
    () => ({
      all: clients.length,
      active: clients.filter((client) => client.status === "active").length,
      archived: clients.filter((client) => client.status === "archived").length,
    }),
    [clients]
  );

  const filteredClients = useMemo(() => {
    const needle = query.trim().toLowerCase();

    return clients
      .filter((client) => {
        if (status !== "all" && client.status !== status) return false;
        if (!needle) return true;

        const haystack = [
          client.name,
          client.contactPerson,
          client.email,
          client.taxId,
        ];

        return haystack.some((value) =>
          value?.toLowerCase().includes(needle)
        );
      })
      .sort((first, second) => first.name.localeCompare(second.name));
  }, [clients, query, status]);

  const handleViewChange = (nextView: ClientViewMode) => {
    setView(nextView);
    try {
      window.localStorage.setItem(VIEW_STORAGE_KEY, nextView);
    } catch {
      // Preference persistence is best-effort.
    }
  };

  const router = useRouter();

  const handleManage = (client: Client) => {
    setActiveMonthProjectId(null);
    setActiveClientId(client.id);
    router.push(`/clients/${client.id}`);
  };

  const handleClearFocus = () => {
    setActiveClientId(null);
    setActiveMonthProjectId(null);
  };

  const handleResetFilters = () => {
    setQuery("");
    setStatus("all");
  };

  const handleCreated = (client: Client) => {
    setQuery("");
    setStatus("all");
    setHighlightedClientId(client.id);
  };

  if (isLoading) {
    return (
      <div className="mx-auto w-full max-w-6xl px-5 py-16 sm:px-8">
        <div className="flex items-center gap-3 text-sm text-muted">
          <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />
          Loading client portfolio
        </div>
      </div>
    );
  }

  const showEmptyState = filteredClients.length === 0;

  return (
    <div className="mx-auto w-full max-w-6xl px-5 py-8 sm:px-8 lg:py-10">
      <header className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight text-foreground">
            Client portfolio
          </h1>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted">
            Manage client organizations, tax profiles, and fiscal metadata
            across the firm.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setAddOpen(true)}
          className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-md bg-accent px-4 text-sm font-medium text-white transition-colors hover:bg-accent-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 sm:w-auto"
        >
          <Plus aria-hidden="true" className="h-4 w-4" />
          Add client
        </button>
      </header>

      {activeClient ? (
        <div className="mt-6 flex flex-col gap-3 rounded-lg bg-accent-soft px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm leading-relaxed text-accent">
            <span className="font-semibold">
              Focused on {activeClient.name}.
            </span>{" "}
            The client switcher and breadcrumbs now follow this client.
          </p>
          <button
            type="button"
            onClick={handleClearFocus}
            className="inline-flex w-fit items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium text-accent transition-colors hover:bg-accent/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <X aria-hidden="true" className="h-3.5 w-3.5" />
            Clear focus
          </button>
        </div>
      ) : null}

      <div className="mt-8">
        <ClientMetricsBar clients={clients} monthProjects={monthProjects} />
      </div>

      <div className="mt-8">
        <ClientToolbar
          query={query}
          onQueryChange={setQuery}
          status={status}
          onStatusChange={setStatus}
          counts={counts}
          view={view}
          onViewChange={handleViewChange}
        />
      </div>

      <div className="mt-4">
        {showEmptyState ? (
          <ClientEmptyState
            hasClients={clients.length > 0}
            query={query}
            status={status}
            onAdd={() => setAddOpen(true)}
            onResetFilters={handleResetFilters}
          />
        ) : view === "list" ? (
          <ClientListView
            clients={filteredClients}
            monthProjects={monthProjects}
            activeClientId={activeClientId}
            highlightedClientId={highlightedClientId}
            onManage={handleManage}
            onEdit={setEditingClient}
            onDelete={setDeletingClient}
          />
        ) : (
          <ClientTableView
            clients={filteredClients}
            monthProjects={monthProjects}
            activeClientId={activeClientId}
            highlightedClientId={highlightedClientId}
            onManage={handleManage}
            onEdit={setEditingClient}
            onDelete={setDeletingClient}
          />
        )}
      </div>

      <AddClientModal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        onCreated={handleCreated}
      />
      <EditClientModal
        open={Boolean(editingClient)}
        client={editingClient}
        onClose={() => setEditingClient(null)}
      />
      <DeleteClientModal
        open={Boolean(deletingClient)}
        client={deletingClient}
        onClose={() => setDeletingClient(null)}
      />
    </div>
  );
}

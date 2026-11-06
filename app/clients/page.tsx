"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronRight, Plus } from "lucide-react";
import { Client } from "@/types";
import { useAccounting } from "@/lib/context/accounting-context";
import { AddClientModal } from "@/components/clients/add-client-modal";
import { DeleteClientModal } from "@/components/clients/delete-client-modal";

export default function ClientsPage() {
  const { clients, monthProjects, isLoading } = useAccounting();

  const [addClientOpen, setAddClientOpen] = useState(false);
  const [clientToDelete, setClientToDelete] = useState<Client | null>(null);

  return (
    <div>
      {/* Page Header: Strictly One Primary CTA */}
      <div className="flex items-center justify-between pb-8">
        <h1 className="text-2xl font-semibold tracking-tight text-zinc-900">
          Clients
        </h1>
        <button
          type="button"
          onClick={() => setAddClientOpen(true)}
          className="inline-flex items-center gap-1.5 rounded bg-zinc-900 px-3.5 py-2 text-sm font-medium text-white transition-colors hover:bg-zinc-800"
        >
          <Plus className="h-4 w-4" />
          <span>New Client</span>
        </button>
      </div>

      {/* Clients List Container */}
      {isLoading ? (
        <div className="rounded border border-zinc-200 bg-white p-8 text-center text-sm text-zinc-500">
          Loading clients...
        </div>
      ) : clients.length === 0 ? (
        <div className="rounded border border-zinc-200 bg-white p-12 text-center">
          <p className="text-sm font-medium text-zinc-900">No clients yet</p>
          <p className="mt-1 text-sm text-zinc-500">
            Add your first client organization to get started.
          </p>
          <button
            type="button"
            onClick={() => setAddClientOpen(true)}
            className="mt-4 inline-flex items-center gap-1.5 rounded bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-zinc-800"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Client
          </button>
        </div>
      ) : (
        <div className="divide-y divide-zinc-200 rounded border border-zinc-200 bg-white">
          {clients.map((client) => {
            const projectCount = monthProjects.filter((p) => p.clientId === client.id).length;
            const clientLink = `/clients/${client.id}`;

            return (
              <div
                key={client.id}
                className="group flex items-center justify-between px-5 py-4 transition-colors hover:bg-zinc-50"
              >
                <Link
                  href={clientLink}
                  className="flex flex-1 items-center gap-3 text-sm font-medium text-zinc-900"
                >
                  <span>{client.name}</span>
                </Link>

                <div className="flex items-center gap-6">
                  <span className="text-sm tabular-nums text-zinc-500">
                    {projectCount} {projectCount === 1 ? "project" : "projects"}
                  </span>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setClientToDelete(client);
                    }}
                    className="text-xs text-zinc-400 opacity-0 transition-all hover:text-rose-600 group-hover:opacity-100"
                    title="Delete client"
                  >
                    Delete
                  </button>

                  <Link href={clientLink} className="text-zinc-400 hover:text-zinc-700">
                    <ChevronRight className="h-4 w-4" />
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add Client Modal */}
      <AddClientModal
        open={addClientOpen}
        onClose={() => setAddClientOpen(false)}
      />

      {/* Delete Client Modal */}
      <DeleteClientModal
        client={clientToDelete}
        open={Boolean(clientToDelete)}
        onClose={() => setClientToDelete(null)}
      />
    </div>
  );
}

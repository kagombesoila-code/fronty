"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Clock,
  Loader2,
  Plus,
} from "lucide-react";
import { useAccounting } from "@/lib/context/accounting-context";
import { ClientProfileHeader } from "./client-profile-header";
import { MonthProjectsList } from "@/components/months/month-projects-list";
import { AddMonthProjectModal } from "@/components/months/add-month-project-modal";
import { EditClientModal } from "./edit-client-modal";

interface ClientDetailDashboardProps {
  clientId: string;
}

export function ClientDetailDashboard({ clientId }: ClientDetailDashboardProps) {
  const {
    clients,
    monthProjects,
    isLoading,
    setActiveClientId,
    setActiveMonthProjectId,
  } = useAccounting();

  const [addMonthOpen, setAddMonthOpen] = useState(false);
  const [editClientOpen, setEditClientOpen] = useState(false);

  // Sync active client selection in context so sidebar highlights properly
  useEffect(() => {
    setActiveClientId(clientId);
    setActiveMonthProjectId(null);
  }, [clientId, setActiveClientId, setActiveMonthProjectId]);

  const client = useMemo(() => {
    return clients.find((c) => c.id === clientId) || null;
  }, [clients, clientId]);

  const clientProjects = useMemo(() => {
    return monthProjects.filter((p) => p.clientId === clientId);
  }, [monthProjects, clientId]);

  const metrics = useMemo(() => {
    const total = clientProjects.length;
    const open = clientProjects.filter((p) => p.status === "open").length;
    const inReview = clientProjects.filter((p) => p.status === "in_review").length;
    const reconciledOrClosed = clientProjects.filter(
      (p) => p.status === "reconciled" || p.status === "closed"
    ).length;

    return { total, open, inReview, reconciledOrClosed };
  }, [clientProjects]);

  if (isLoading) {
    return (
      <div className="mx-auto w-full max-w-6xl px-5 py-16 sm:px-8">
        <div className="flex items-center gap-3 text-sm text-muted">
          <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin text-accent" />
          Loading client profile &amp; monthly cycles...
        </div>
      </div>
    );
  }

  if (!client) {
    return (
      <div className="mx-auto w-full max-w-3xl px-5 py-16 sm:px-8">
        <div className="rounded-xl border border-border bg-surface p-8 text-center shadow-xs">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-danger-soft text-danger">
            <Calendar aria-hidden="true" className="h-6 w-6" />
          </div>
          <h2 className="mt-4 text-lg font-semibold text-foreground">
            Client Not Found
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            The client with identifier <code className="font-mono text-xs">{clientId}</code> could
            not be found in the current workspace. It may have been deleted or archived.
          </p>
          <div className="mt-6">
            <Link
              href="/clients"
              className="inline-flex items-center gap-2 rounded-md bg-accent px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-accent-hover"
            >
              <ArrowLeft aria-hidden="true" className="h-4 w-4" />
              Return to Client Directory
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-6xl px-5 py-8 sm:px-8 lg:py-10">
      {/* Client Profile Header Card */}
      <ClientProfileHeader
        client={client}
        onEdit={() => setEditClientOpen(true)}
        onAddMonth={() => setAddMonthOpen(true)}
      />

      {/* Monthly Accounting Cycles Section */}
      <section className="mt-10">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="flex items-center gap-3">
              <h2 className="text-xl font-bold tracking-tight text-foreground sm:text-2xl">
                Monthly Accounting Cycles
              </h2>
              <span className="rounded-full bg-surface-subtle px-2.5 py-0.5 text-xs font-semibold tabular-nums text-slate-700">
                {metrics.total}
              </span>
            </div>
            <p className="mt-1 text-sm text-muted">
              Chronological financial periods, close statuses, and categorized client working papers.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setAddMonthOpen(true)}
              className="inline-flex h-9 items-center justify-center gap-2 rounded-md bg-accent px-3.5 text-xs font-medium text-white transition-colors hover:bg-accent-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2"
            >
              <Plus aria-hidden="true" className="h-4 w-4" />
              Add Month Project
            </button>
          </div>
        </div>

        {/* Quick Summary Pill Bar */}
        {clientProjects.length > 0 ? (
          <div className="mt-4 flex flex-wrap gap-2.5 text-xs">
            <span className="inline-flex items-center gap-1.5 rounded-md border border-border bg-surface px-2.5 py-1 text-slate-600">
              <Calendar aria-hidden="true" className="h-3.5 w-3.5 text-slate-400" />
              Total Periods:{" "}
              <strong className="text-foreground">{metrics.total}</strong>
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-200/60 bg-emerald-50/70 px-2.5 py-1 text-emerald-800">
              <Clock aria-hidden="true" className="h-3.5 w-3.5 text-emerald-600" />
              Active / Open:{" "}
              <strong className="text-emerald-900">{metrics.open}</strong>
            </span>
            {metrics.inReview > 0 ? (
              <span className="inline-flex items-center gap-1.5 rounded-md border border-amber-200/60 bg-amber-50/70 px-2.5 py-1 text-amber-800">
                <Clock aria-hidden="true" className="h-3.5 w-3.5 text-amber-600" />
                In Review:{" "}
                <strong className="text-amber-900">{metrics.inReview}</strong>
              </span>
            ) : null}
            <span className="inline-flex items-center gap-1.5 rounded-md border border-blue-200/60 bg-blue-50/70 px-2.5 py-1 text-blue-800">
              <CheckCircle2 aria-hidden="true" className="h-3.5 w-3.5 text-blue-600" />
              Reconciled / Closed:{" "}
              <strong className="text-blue-900">
                {metrics.reconciledOrClosed}
              </strong>
            </span>
          </div>
        ) : null}

        {/* Chronological List */}
        <div className="mt-4">
          <MonthProjectsList
            clientId={client.id}
            projects={clientProjects}
            onAdd={() => setAddMonthOpen(true)}
          />
        </div>
      </section>

      {/* Modals */}
      <AddMonthProjectModal
        open={addMonthOpen}
        onClose={() => setAddMonthOpen(false)}
        client={client}
        existingProjects={clientProjects}
      />

      <EditClientModal
        open={editClientOpen}
        client={client}
        onClose={() => setEditClientOpen(false)}
      />
    </div>
  );
}

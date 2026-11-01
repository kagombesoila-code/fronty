"use client";

import Link from "next/link";
import {
  ArrowLeft,
  Building2,
  Calendar,
  FileSpreadsheet,
  Mail,
  Pencil,
  Phone,
  Plus,
  StickyNote,
  User,
} from "lucide-react";
import { Client } from "@/types";
import { formatFiscalYearEndLong, formatTaxId } from "@/lib/format";
import { ClientStatusBadge } from "./client-status-badge";

interface ClientProfileHeaderProps {
  client: Client;
  onEdit: () => void;
  onAddMonth: () => void;
}

export function ClientProfileHeader({
  client,
  onEdit,
  onAddMonth,
}: ClientProfileHeaderProps) {
  return (
    <div className="rounded-xl border border-border bg-surface p-6 shadow-xs sm:p-8">
      {/* Back Link */}
      <div className="mb-4">
        <Link
          href="/clients"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-muted transition-colors hover:text-foreground"
        >
          <ArrowLeft aria-hidden="true" className="h-3.5 w-3.5" />
          Back to all clients
        </Link>
      </div>

      {/* Main Title Row */}
      <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
              {client.name}
            </h1>
            <ClientStatusBadge status={client.status} />
          </div>

          <p className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-600">
            {client.contactPerson ? (
              <span className="inline-flex items-center gap-1.5">
                <User aria-hidden="true" className="h-3.5 w-3.5 text-slate-400" />
                {client.contactPerson}
              </span>
            ) : null}

            {client.email ? (
              <a
                href={`mailto:${client.email}`}
                className="inline-flex items-center gap-1.5 text-muted underline-offset-2 transition-colors hover:text-accent hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                <Mail aria-hidden="true" className="h-3.5 w-3.5 text-slate-400" />
                {client.email}
              </a>
            ) : null}

            {client.phone ? (
              <a
                href={`tel:${client.phone.replace(/[^\d+]/g, "")}`}
                className="inline-flex items-center gap-1.5 tabular-nums text-muted underline-offset-2 transition-colors hover:text-accent hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                <Phone aria-hidden="true" className="h-3.5 w-3.5 text-slate-400" />
                {client.phone}
              </a>
            ) : null}
          </p>
        </div>

        {/* Action Buttons */}
        <div className="flex shrink-0 flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onAddMonth}
            className="inline-flex h-9 items-center justify-center gap-2 rounded-md bg-accent px-4 text-xs font-medium text-white transition-colors hover:bg-accent-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2"
          >
            <Plus aria-hidden="true" className="h-4 w-4" />
            Add Month Project
          </button>
          <button
            type="button"
            onClick={onEdit}
            className="inline-flex h-9 items-center justify-center gap-1.5 rounded-md border border-border-strong bg-surface px-3 text-xs font-medium text-foreground transition-colors hover:bg-surface-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2"
          >
            <Pencil aria-hidden="true" className="h-3.5 w-3.5" />
            Edit Client
          </button>
        </div>
      </div>

      {/* Metadata Badges / Info Grid */}
      <dl className="mt-6 grid grid-cols-2 gap-4 border-t border-border pt-6 sm:grid-cols-4">
        <div className="rounded-lg bg-surface-subtle/70 p-3">
          <dt className="flex items-center gap-1.5 text-xs font-medium text-muted">
            <Building2 aria-hidden="true" className="h-3.5 w-3.5 text-slate-400" />
            Tax ID (EIN)
          </dt>
          <dd className="mt-1 text-sm font-semibold tabular-nums text-foreground">
            {formatTaxId(client.taxId)}
          </dd>
        </div>

        <div className="rounded-lg bg-surface-subtle/70 p-3">
          <dt className="flex items-center gap-1.5 text-xs font-medium text-muted">
            <Calendar aria-hidden="true" className="h-3.5 w-3.5 text-slate-400" />
            Fiscal Year End
          </dt>
          <dd className="mt-1 text-sm font-semibold text-foreground">
            {formatFiscalYearEndLong(client.fiscalYearEnd)}
          </dd>
        </div>

        <div className="rounded-lg bg-surface-subtle/70 p-3">
          <dt className="flex items-center gap-1.5 text-xs font-medium text-muted">
            <FileSpreadsheet aria-hidden="true" className="h-3.5 w-3.5 text-slate-400" />
            Client Since
          </dt>
          <dd className="mt-1 text-sm font-semibold text-foreground">
            {new Date(client.createdAt).toLocaleDateString("en-US", {
              month: "short",
              year: "numeric",
            })}
          </dd>
        </div>

        <div className="rounded-lg bg-surface-subtle/70 p-3">
          <dt className="flex items-center gap-1.5 text-xs font-medium text-muted">
            <User aria-hidden="true" className="h-3.5 w-3.5 text-slate-400" />
            Operating Status
          </dt>
          <dd className="mt-1 text-sm font-semibold capitalize text-foreground">
            {client.status}
          </dd>
        </div>
      </dl>

      {/* Internal CPA Notes Callout */}
      {client.notes ? (
        <div className="mt-5 flex items-start gap-3 rounded-lg border border-amber-200/60 bg-amber-50/50 p-4 text-xs leading-relaxed text-amber-900">
          <StickyNote
            aria-hidden="true"
            className="mt-0.5 h-4 w-4 shrink-0 text-amber-600"
          />
          <div>
            <span className="font-semibold text-amber-950">
              CPA Internal Notes:{" "}
            </span>
            <span>{client.notes}</span>
          </div>
        </div>
      ) : null}
    </div>
  );
}

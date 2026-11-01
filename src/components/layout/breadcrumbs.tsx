"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronRight, Home } from "lucide-react";
import { useAccounting } from "@/lib/context/accounting-context";

export function Breadcrumbs() {
  const pathname = usePathname();
  const {
    clients,
    monthProjects,
    activeClient,
    activeMonthProject,
    setActiveClientId,
    setActiveMonthProjectId,
  } = useAccounting();

  // Extract route parameters from pathname as fallback/synchronization
  const pathParts = pathname.split("/").filter(Boolean);
  // e.g. ["clients", "client-acme"] or ["clients", "client-acme", "months", "2026-10"]
  const urlClientId = pathParts[0] === "clients" && pathParts[1] ? pathParts[1] : null;
  const urlMonthId =
    pathParts[0] === "clients" && pathParts[2] === "months" && pathParts[3]
      ? pathParts[3]
      : null;

  // Resolve client from activeClient or path
  const resolvedClient =
    activeClient && (!urlClientId || activeClient.id === urlClientId)
      ? activeClient
      : urlClientId
        ? clients.find((c) => c.id === urlClientId) || null
        : null;

  // Resolve month project from activeMonthProject or path
  const resolvedMonth =
    activeMonthProject && (!urlMonthId || activeMonthProject.id === urlMonthId || activeMonthProject.periodKey === urlMonthId)
      ? activeMonthProject
      : urlClientId && urlMonthId
        ? monthProjects.find(
            (p) =>
              p.clientId === urlClientId &&
              (p.id === urlMonthId || p.periodKey === urlMonthId)
          ) || null
        : null;

  const clearFocus = () => {
    setActiveClientId(null);
    setActiveMonthProjectId(null);
  };

  const handleReturnToClient = () => {
    setActiveMonthProjectId(null);
    if (resolvedClient) {
      setActiveClientId(resolvedClient.id);
    }
  };

  const isAtClientsDirectory = !resolvedClient && pathname === "/clients";

  return (
    <nav aria-label="Breadcrumb" className="min-w-0">
      <ol className="flex items-center gap-1.5 text-sm">
        {/* Level 1: Clients Directory */}
        <li className="flex min-w-0 items-center">
          {resolvedClient || !isAtClientsDirectory ? (
            <Link
              href="/clients"
              onClick={clearFocus}
              className="flex items-center gap-1.5 rounded px-1 py-0.5 text-slate-600 transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <Home aria-hidden="true" className="h-3.5 w-3.5 text-slate-400" />
              Clients
            </Link>
          ) : (
            <span
              aria-current="page"
              className="flex items-center gap-1.5 px-1 py-0.5 font-semibold text-foreground"
            >
              <Home aria-hidden="true" className="h-3.5 w-3.5 text-slate-400" />
              Clients
            </span>
          )}
        </li>

        {/* Level 2: Client Profile */}
        {resolvedClient ? (
          <li className="flex min-w-0 items-center gap-1.5">
            <ChevronRight
              aria-hidden="true"
              className="h-3.5 w-3.5 shrink-0 text-slate-300"
            />
            {resolvedMonth ? (
              <Link
                href={`/clients/${resolvedClient.id}`}
                onClick={handleReturnToClient}
                className="truncate rounded px-1 py-0.5 text-slate-600 transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                {resolvedClient.name}
              </Link>
            ) : (
              <span
                aria-current="page"
                className="max-w-[160px] truncate px-1 py-0.5 font-semibold text-foreground sm:max-w-[320px]"
              >
                {resolvedClient.name}
              </span>
            )}
          </li>
        ) : null}

        {/* Level 3: Month Period Workspace */}
        {resolvedMonth ? (
          <li className="flex min-w-0 items-center gap-1.5">
            <ChevronRight
              aria-hidden="true"
              className="h-3.5 w-3.5 shrink-0 text-slate-300"
            />
            <span
              aria-current="page"
              className="truncate px-1 py-0.5 font-semibold text-foreground"
            >
              {resolvedMonth.periodLabel}
            </span>
          </li>
        ) : null}
      </ol>
    </nav>
  );
}

"use client";

import Link from "next/link";
import { ChevronRight, Home } from "lucide-react";
import { useAccounting } from "@/lib/context/accounting-context";

export function Breadcrumbs() {
  const {
    activeClient,
    activeMonthProject,
    setActiveClientId,
    setActiveMonthProjectId,
  } = useAccounting();

  const clearFocus = () => {
    setActiveClientId(null);
    setActiveMonthProjectId(null);
  };

  const handleSelectClient = (event: React.MouseEvent) => {
    event.preventDefault();
    setActiveMonthProjectId(null);
  };

  return (
    <nav aria-label="Breadcrumb" className="min-w-0">
      <ol className="flex items-center gap-1.5 text-sm">
        <li className="flex min-w-0 items-center">
          {activeClient ? (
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

        {activeClient ? (
          <li className="flex min-w-0 items-center gap-1.5">
            <ChevronRight
              aria-hidden="true"
              className="h-3.5 w-3.5 shrink-0 text-slate-300"
            />
            {activeMonthProject ? (
              <button
                type="button"
                onClick={handleSelectClient}
                className="truncate rounded px-1 py-0.5 text-slate-600 transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                {activeClient.name}
              </button>
            ) : (
              <span
                aria-current="page"
                className="max-w-[160px] truncate px-1 py-0.5 font-semibold text-foreground sm:max-w-[320px]"
              >
                {activeClient.name}
              </span>
            )}
          </li>
        ) : null}

        {activeMonthProject ? (
          <li className="flex min-w-0 items-center gap-1.5">
            <ChevronRight
              aria-hidden="true"
              className="h-3.5 w-3.5 shrink-0 text-slate-300"
            />
            <span
              aria-current="page"
              className="truncate px-1 py-0.5 font-semibold text-foreground"
            >
              {activeMonthProject.periodLabel}
            </span>
          </li>
        ) : null}
      </ol>
    </nav>
  );
}

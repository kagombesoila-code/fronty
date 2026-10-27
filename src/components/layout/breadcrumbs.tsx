"use client";

import React from "react";
import { ChevronRight, Home } from "lucide-react";
import { useAccounting } from "@/lib/context/accounting-context";

export function Breadcrumbs() {
  const {
    activeClient,
    activeMonthProject,
    setActiveClientId,
    setActiveMonthProjectId,
  } = useAccounting();

  const handleResetToRoot = (e: React.MouseEvent) => {
    e.preventDefault();
    setActiveClientId(null);
    setActiveMonthProjectId(null);
  };

  const handleSelectClient = (e: React.MouseEvent) => {
    e.preventDefault();
    setActiveMonthProjectId(null);
  };

  return (
    <nav aria-label="Breadcrumb" className="flex items-center text-sm font-medium">
      <ol className="flex items-center gap-1.5 text-slate-500">
        <li className="flex items-center">
          <button
            type="button"
            onClick={handleResetToRoot}
            className="flex items-center gap-1.5 text-slate-600 hover:text-slate-900 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 rounded px-1 -mx-1"
          >
            <Home className="h-3.5 w-3.5 text-slate-400" />
            <span>Clients</span>
          </button>
        </li>

        {activeClient && (
          <li className="flex items-center gap-1.5">
            <ChevronRight className="h-3.5 w-3.5 text-slate-300 shrink-0" />
            {activeMonthProject ? (
              <button
                type="button"
                onClick={handleSelectClient}
                className="text-slate-600 hover:text-slate-900 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 rounded px-1 -mx-1"
              >
                {activeClient.name}
              </button>
            ) : (
              <span className="text-slate-900 font-semibold truncate max-w-[200px] sm:max-w-[320px]">
                {activeClient.name}
              </span>
            )}
          </li>
        )}

        {activeMonthProject && (
          <li className="flex items-center gap-1.5">
            <ChevronRight className="h-3.5 w-3.5 text-slate-300 shrink-0" />
            <span className="text-slate-900 font-semibold truncate">
              {activeMonthProject.periodLabel}
            </span>
          </li>
        )}
      </ol>
    </nav>
  );
}

"use client";

import React, { useState } from "react";
import {
  Users,
  Calendar,
  FolderArchive,
  CheckCircle2,
  Building2,
  ChevronDown,
  X,
} from "lucide-react";
import { useAccounting } from "@/lib/context/accounting-context";
import { cn } from "@/lib/utils";

interface SidebarProps {
  mobileOpen?: boolean;
  onMobileClose?: () => void;
}

export function Sidebar({ mobileOpen = false, onMobileClose }: SidebarProps) {
  const {
    clients,
    activeClientId,
    setActiveClientId,
    setActiveMonthProjectId,
    activeClient,
  } = useAccounting();

  const [activeTab, setActiveTab] = useState<"clients" | "periods" | "documents">("clients");
  const [clientSelectorOpen, setClientSelectorOpen] = useState(false);

  const navItems = [
    {
      id: "clients" as const,
      label: "Clients",
      icon: Users,
      badge: clients.length,
    },
    {
      id: "periods" as const,
      label: "Recent Periods",
      icon: Calendar,
      badge: undefined,
    },
    {
      id: "documents" as const,
      label: "Documents",
      icon: FolderArchive,
      badge: undefined,
    },
  ];

  const handleSelectClient = (clientId: string | null) => {
    setActiveClientId(clientId);
    setActiveMonthProjectId(null);
    setClientSelectorOpen(false);
  };

  const content = (
    <div className="flex h-full flex-col justify-between bg-white border-r border-slate-200">
      {/* Top Header & Branding */}
      <div>
        <div className="flex h-16 items-center justify-between px-6 border-b border-slate-200">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-900 text-white font-bold tracking-tight">
              LF
            </div>
            <div>
              <div className="text-sm font-semibold text-slate-900 tracking-tight leading-none">
                LedgerFlow
              </div>
              <div className="text-xs text-slate-500 font-normal mt-1 leading-none">
                CPA Workspace
              </div>
            </div>
          </div>

          {onMobileClose && (
            <button
              type="button"
              onClick={onMobileClose}
              className="md:hidden text-slate-400 hover:text-slate-600 p-1"
              aria-label="Close navigation"
            >
              <X className="h-5 w-5" />
            </button>
          )}
        </div>

        {/* Active Client Context Switcher */}
        <div className="p-4 border-b border-slate-100 bg-slate-50/50">
          <div className="flex items-center justify-between text-xs text-slate-500 mb-1.5 font-medium">
            <span>Client Focus</span>
            {activeClient && (
              <button
                type="button"
                onClick={() => handleSelectClient(null)}
                className="text-xs text-slate-400 hover:text-slate-700 underline underline-offset-2"
              >
                Clear
              </button>
            )}
          </div>

          <div className="relative">
            <button
              type="button"
              onClick={() => setClientSelectorOpen(!clientSelectorOpen)}
              className={cn(
                "w-full flex items-center justify-between gap-2 px-3 py-2 rounded-md border text-left text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900",
                activeClient
                  ? "bg-white border-slate-300 text-slate-900 shadow-xs"
                  : "bg-white border-slate-200 text-slate-500 hover:text-slate-800"
              )}
            >
              <div className="flex items-center gap-2 truncate">
                <Building2 className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                <span className="truncate">
                  {activeClient ? activeClient.name : "All Firm Clients"}
                </span>
              </div>
              <ChevronDown className="h-3.5 w-3.5 text-slate-400 shrink-0" />
            </button>

            {clientSelectorOpen && (
              <div className="absolute left-0 right-0 top-full mt-1.5 z-30 rounded-md border border-slate-200 bg-white py-1 shadow-md">
                <button
                  type="button"
                  onClick={() => handleSelectClient(null)}
                  className={cn(
                    "w-full flex items-center justify-between px-3 py-2 text-xs text-left hover:bg-slate-50 transition-colors",
                    !activeClientId ? "font-semibold text-slate-900 bg-slate-50" : "text-slate-600"
                  )}
                >
                  <span>All Firm Clients</span>
                  {!activeClientId && <CheckCircle2 className="h-3.5 w-3.5 text-slate-900" />}
                </button>
                <div className="h-px bg-slate-100 my-1" />
                {clients.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => handleSelectClient(c.id)}
                    className={cn(
                      "w-full flex items-center justify-between px-3 py-2 text-xs text-left hover:bg-slate-50 transition-colors",
                      activeClientId === c.id
                        ? "font-semibold text-slate-900 bg-slate-50"
                        : "text-slate-700"
                    )}
                  >
                    <span className="truncate pr-2">{c.name}</span>
                    {activeClientId === c.id && (
                      <CheckCircle2 className="h-3.5 w-3.5 text-slate-900 shrink-0" />
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Primary Navigation */}
        <nav aria-label="Main Navigation" className="px-3 py-4 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isSelected = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveTab(item.id);
                  if (item.id === "clients") {
                    setActiveMonthProjectId(null);
                  }
                  if (onMobileClose) onMobileClose();
                }}
                className={cn(
                  "w-full flex items-center justify-between px-3 py-2.5 rounded-md text-sm font-medium transition-colors text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900",
                  isSelected
                    ? "bg-slate-900 text-white"
                    : "text-slate-600 hover:text-slate-900 hover:bg-slate-100"
                )}
              >
                <div className="flex items-center gap-3">
                  <Icon
                    className={cn(
                      "h-4 w-4",
                      isSelected ? "text-white" : "text-slate-400"
                    )}
                  />
                  <span>{item.label}</span>
                </div>
                {item.badge !== undefined && (
                  <span
                    className={cn(
                      "text-xs px-2 py-0.5 rounded-full font-medium tabular-nums",
                      isSelected
                        ? "bg-slate-800 text-slate-200"
                        : "bg-slate-100 text-slate-600"
                    )}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Footer: User / Firm Profile */}
      <div className="p-4 border-t border-slate-200 bg-slate-50/50">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-200 text-slate-700 text-xs font-semibold">
            SL
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-xs font-semibold text-slate-900 truncate">
              Sarah Lin, CPA
            </div>
            <div className="text-[11px] text-slate-500 truncate">
              Senior Controller
            </div>
          </div>
        </div>
        <div className="mt-3 pt-3 border-t border-slate-200/60 flex items-center justify-between text-[11px] text-slate-400">
          <span>Vance & Lin CPAs LLP</span>
          <span className="flex items-center gap-1 text-emerald-600 font-medium">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
            Ready
          </span>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Persistent Sidebar */}
      <aside className="hidden md:flex w-64 flex-col shrink-0">
        {content}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={onMobileClose}
            aria-hidden="true"
          />
          <aside className="relative flex w-72 flex-col max-w-[85vw] z-50 shadow-xl">
            {content}
          </aside>
        </div>
      )}
    </>
  );
}

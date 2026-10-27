"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Building2,
  Calendar,
  ChevronDown,
  FolderArchive,
  Loader2,
  RotateCcw,
  Users,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { useAccounting } from "@/lib/context/accounting-context";
import { cn } from "@/lib/utils";

interface SidebarProps {
  mobileOpen?: boolean;
  onMobileClose?: () => void;
}

const NAV_ITEMS = [
  {
    id: "clients",
    label: "Clients",
    icon: Users,
    href: "/clients",
  },
  {
    id: "periods",
    label: "Recent periods",
    icon: Calendar,
    href: null,
  },
  {
    id: "documents",
    label: "Documents",
    icon: FolderArchive,
    href: null,
  },
] as const;

export function Sidebar({ mobileOpen = false, onMobileClose }: SidebarProps) {
  const pathname = usePathname();
  const {
    clients,
    activeClientId,
    setActiveClientId,
    setActiveMonthProjectId,
    resetToSeed,
  } = useAccounting();
  const [resetting, setResetting] = useState(false);

  const handleClientFocus = (value: string) => {
    setActiveClientId(value || null);
    setActiveMonthProjectId(null);
  };

  const handleReset = async () => {
    setResetting(true);
    try {
      await resetToSeed();
      toast.info("Demo data restored", {
        description: "The local workspace is back to its seed portfolio.",
      });
    } catch {
      toast.error("Demo data could not be restored");
    } finally {
      setResetting(false);
    }
  };

  const content = (
    <div className="flex h-full flex-col justify-between border-r border-border bg-surface">
      <div>
        <div className="flex h-16 items-center justify-between border-b border-border px-5">
          <Link
            href="/clients"
            onClick={onMobileClose}
            className="flex items-center gap-3 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-md bg-foreground text-sm font-semibold tracking-tight text-white">
              LF
            </span>
            <span>
              <span className="block text-sm font-semibold leading-none tracking-tight text-foreground">
                LedgerFlow
              </span>
              <span className="mt-1 block text-xs leading-none text-muted">
                CPA workspace
              </span>
            </span>
          </Link>

          {onMobileClose ? (
            <button
              type="button"
              onClick={onMobileClose}
              className="rounded-md p-1.5 text-slate-400 transition-colors hover:bg-surface-subtle hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent md:hidden"
              aria-label="Close navigation"
            >
              <X className="h-5 w-5" />
            </button>
          ) : null}
        </div>

        <div className="border-b border-border px-4 py-4">
          <label className="block">
            <span className="text-xs font-medium text-muted">Client focus</span>
            <span className="relative mt-2 block">
              <Building2
                aria-hidden="true"
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              />
              <select
                aria-label="Client focus"
                value={activeClientId ?? ""}
                onChange={(event) => handleClientFocus(event.target.value)}
                className="h-10 w-full appearance-none rounded-md border border-border bg-surface pl-9 pr-8 text-sm text-foreground transition-colors hover:border-slate-400 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/25"
              >
                <option value="">All firm clients</option>
                {clients.map((client) => (
                  <option key={client.id} value={client.id}>
                    {client.name}
                  </option>
                ))}
              </select>
              <ChevronDown
                aria-hidden="true"
                className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              />
            </span>
          </label>
        </div>

        <nav aria-label="Main navigation" className="space-y-1 px-3 py-4">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isSelected =
              item.href !== null && pathname.startsWith(item.href);

            if (!item.href) {
              return (
                <div
                  key={item.id}
                  aria-disabled="true"
                  className="flex items-center justify-between rounded-md px-3 py-2.5 text-sm font-medium text-slate-400"
                >
                  <span className="flex items-center gap-3">
                    <Icon aria-hidden="true" className="h-4 w-4 text-slate-300" />
                    {item.label}
                  </span>
                  <span className="text-xs text-muted">Soon</span>
                </div>
              );
            }

            return (
              <Link
                key={item.id}
                href={item.href}
                onClick={onMobileClose}
                aria-current={isSelected ? "page" : undefined}
                className={cn(
                  "flex items-center justify-between rounded-md px-3 py-2.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
                  isSelected
                    ? "bg-foreground text-white"
                    : "text-slate-600 hover:bg-surface-subtle hover:text-foreground"
                )}
              >
                <span className="flex items-center gap-3">
                  <Icon
                    aria-hidden="true"
                    className={cn(
                      "h-4 w-4",
                      isSelected ? "text-white" : "text-slate-400"
                    )}
                  />
                  {item.label}
                </span>
                {item.id === "clients" ? (
                  <span
                    className={cn(
                      "rounded-full px-2 py-0.5 text-xs font-medium tabular-nums",
                      isSelected
                        ? "bg-white/10 text-slate-200"
                        : "bg-surface-subtle text-slate-600"
                    )}
                  >
                    {clients.length}
                  </span>
                ) : null}
              </Link>
            );
          })}
        </nav>
      </div>

      <div className="border-t border-border px-4 py-4">
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-surface-subtle text-xs font-semibold text-slate-700">
            SL
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-xs font-semibold text-foreground">
              Sarah Lin, CPA
            </span>
            <span className="block truncate text-xs text-muted">
              Senior controller
            </span>
          </span>
        </div>

        <div className="mt-3 flex items-center justify-between gap-2">
          <span className="truncate text-xs text-muted">
            Vance &amp; Lin CPAs LLP
          </span>
          <button
            type="button"
            onClick={handleReset}
            disabled={resetting}
            className="inline-flex shrink-0 items-center gap-1.5 rounded px-1.5 py-1 text-xs font-medium text-muted transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-60"
          >
            {resetting ? (
              <Loader2 aria-hidden="true" className="h-3 w-3 animate-spin" />
            ) : (
              <RotateCcw aria-hidden="true" className="h-3 w-3" />
            )}
            Reset demo
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden w-64 shrink-0 flex-col md:flex">
        {content}
      </aside>

      {mobileOpen ? (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <button
            type="button"
            className="fixed inset-0 bg-slate-950/40"
            onClick={onMobileClose}
            aria-label="Close navigation"
          />
          <aside className="relative z-50 flex w-72 max-w-[85vw] flex-col shadow-xl">
            {content}
          </aside>
        </div>
      ) : null}
    </>
  );
}

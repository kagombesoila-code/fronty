"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAccounting } from "@/lib/context/accounting-context";
import { LogOut } from "lucide-react";

export function Header() {
  const pathname = usePathname();
  const { currentUser, signOut } = useAccounting();

  const isProjectsActive = pathname === "/" || pathname.includes("/months/");
  const isClientsActive = pathname.startsWith("/clients") && !pathname.includes("/months/");

  return (
    <header className="sticky top-0 z-20 flex h-14 w-full shrink-0 items-center border-b border-zinc-200 bg-white">
      <div className="mx-auto flex w-full max-w-4xl items-center justify-between px-6">
        <div className="flex items-center gap-8">
          <Link
            href="/"
            className="text-base font-semibold tracking-tight text-zinc-900 transition-colors hover:text-zinc-700"
          >
            LedgerFlow
          </Link>

          <nav className="flex items-center gap-1" aria-label="Main Navigation">
            <Link
              href="/"
              className={`rounded px-3 py-1.5 text-sm font-medium transition-colors ${
                isProjectsActive
                  ? "bg-zinc-100 text-zinc-900"
                  : "text-zinc-600 hover:text-zinc-900 hover:bg-zinc-50"
              }`}
            >
              Projects
            </Link>
            <Link
              href="/clients"
              className={`rounded px-3 py-1.5 text-sm font-medium transition-colors ${
                isClientsActive
                  ? "bg-zinc-100 text-zinc-900"
                  : "text-zinc-600 hover:text-zinc-900 hover:bg-zinc-50"
              }`}
            >
              Clients
            </Link>
          </nav>
        </div>

        <div className="flex items-center gap-3 text-xs text-zinc-500">
          {currentUser ? (
            <div className="flex items-center gap-2">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
              <span className="max-w-[140px] truncate font-medium text-zinc-700 sm:max-w-[200px]">
                {currentUser.email || `User ${currentUser.uid.slice(0, 6)}`}
              </span>
              <button
                type="button"
                onClick={() => signOut()}
                className="inline-flex items-center gap-1 rounded border border-zinc-200 px-2 py-1 text-zinc-600 transition-colors hover:bg-zinc-50 hover:text-zinc-900"
                title="Sign out"
              >
                <LogOut className="h-3 w-3" />
                <span className="hidden sm:inline">Sign out</span>
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
              <span>Local Demo</span>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}

"use client";

import React, { useState } from "react";
import { Search, Bell, Sparkles, Database } from "lucide-react";
import { toast } from "sonner";
import { Breadcrumbs } from "./breadcrumbs";
import { useAccounting } from "@/lib/context/accounting-context";

interface HeaderProps {
  onMobileMenuToggle?: () => void;
}

export function Header({ onMobileMenuToggle }: HeaderProps) {
  const { resetToSeed } = useAccounting();
  const [isResetting, setIsResetting] = useState(false);

  const handleTestNotification = () => {
    toast.success("LedgerFlow System Ready", {
      description: "Mock accounting store initialized with 3 active client portfolios.",
    });
  };

  const handleResetData = async () => {
    try {
      setIsResetting(true);
      await resetToSeed();
      toast.info("Database Restored", {
        description: "Reverted local store back to pristine seed dataset.",
      });
    } catch {
      toast.error("Failed to reset seed data");
    } finally {
      setIsResetting(false);
    }
  };

  return (
    <header className="sticky top-0 z-20 flex h-16 w-full shrink-0 items-center justify-between border-b border-slate-200 bg-white/95 px-6 backdrop-blur-sm">
      <div className="flex items-center gap-4">
        {onMobileMenuToggle && (
          <button
            type="button"
            onClick={onMobileMenuToggle}
            className="md:hidden flex items-center justify-center p-2 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100"
            aria-label="Toggle navigation menu"
          >
            <span className="sr-only">Open sidebar</span>
            <svg
              className="h-5 w-5"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M4 6h16M4 12h16M4 18h16"
              />
            </svg>
          </button>
        )}

        <Breadcrumbs />
      </div>

      <div className="flex items-center gap-3">
        {/* Quick Search Input */}
        <div className="relative hidden lg:block w-72">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 pointer-events-none" />
          <input
            type="text"
            placeholder="Search clients, tax IDs..."
            className="w-full h-9 rounded-md border border-slate-200 bg-slate-50 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-slate-400 focus:outline-none transition-colors"
          />
        </div>

        {/* Reset Seed Button (QA / Testing helper) */}
        <button
          type="button"
          onClick={handleResetData}
          disabled={isResetting}
          title="Reset store to baseline seed data"
          className="hidden sm:inline-flex items-center gap-1.5 h-9 px-3 rounded-md border border-slate-200 bg-white text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900"
        >
          <Database className="h-3.5 w-3.5 text-slate-400" />
          <span>Reset Seed</span>
        </button>

        {/* Test Toast Trigger */}
        <button
          type="button"
          onClick={handleTestNotification}
          title="Trigger sample notification"
          className="inline-flex items-center gap-1.5 h-9 px-3 rounded-md bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2"
        >
          <Sparkles className="h-3.5 w-3.5 text-slate-300" />
          <span className="hidden sm:inline">Test Toast</span>
        </button>

        {/* Notification Bell */}
        <button
          type="button"
          aria-label="Firm notifications"
          className="relative flex h-9 w-9 items-center justify-center rounded-md border border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900"
        >
          <Bell className="h-4 w-4" />
          <span className="absolute top-2 right-2 h-2 w-2 rounded-full bg-emerald-500" />
        </button>
      </div>
    </header>
  );
}

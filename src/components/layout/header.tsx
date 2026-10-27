"use client";

import { Menu } from "lucide-react";
import { Breadcrumbs } from "./breadcrumbs";

interface HeaderProps {
  onMobileMenuToggle?: () => void;
}

export function Header({ onMobileMenuToggle }: HeaderProps) {
  return (
    <header className="sticky top-0 z-20 flex h-16 w-full shrink-0 items-center justify-between gap-4 border-b border-border bg-surface px-4 sm:px-6">
      <div className="flex min-w-0 items-center gap-3">
        {onMobileMenuToggle ? (
          <button
            type="button"
            onClick={onMobileMenuToggle}
            className="flex h-9 w-9 items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-surface-subtle hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent md:hidden"
            aria-label="Open navigation"
          >
            <Menu aria-hidden="true" className="h-5 w-5" />
          </button>
        ) : null}

        <Breadcrumbs />
      </div>

      <p
        className="hidden items-center gap-2 text-xs text-muted sm:flex"
        title="This demo stores portfolio changes in this browser's local storage"
      >
        <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-success" />
        Local demo data
      </p>
    </header>
  );
}

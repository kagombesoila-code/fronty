"use client";

import React, { Suspense, useState } from "react";
import { Sidebar } from "./sidebar";
import { Header } from "./header";

interface AppShellProps {
  children: React.ReactNode;
}

export function AppShell({ children }: AppShellProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <div className="flex h-screen w-full overflow-hidden bg-background text-foreground">
      {/* Persistent Left Sidebar */}
      <Suspense
        fallback={
          <div className="hidden w-64 shrink-0 border-r border-border bg-surface md:flex" />
        }
      >
        <Sidebar
          mobileOpen={mobileMenuOpen}
          onMobileClose={() => setMobileMenuOpen(false)}
        />
      </Suspense>

      {/* Main Content Area */}
      <div className="flex flex-1 flex-col min-w-0 overflow-hidden">
        {/* Sticky Top Header */}
        <Suspense
          fallback={
            <div className="flex h-16 w-full items-center border-b border-border bg-surface px-5" />
          }
        >
          <Header onMobileMenuToggle={() => setMobileMenuOpen(true)} />
        </Suspense>

        {/* Scrollable Page Viewport */}
        <main className="flex-1 overflow-y-auto bg-background">
          <Suspense
            fallback={
              <div className="mx-auto w-full max-w-6xl px-5 py-8 text-sm text-muted">
                Loading workspace view...
              </div>
            }
          >
            {children}
          </Suspense>
        </main>
      </div>
    </div>
  );
}

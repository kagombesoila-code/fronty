"use client";

import React, { Suspense } from "react";
import { Header } from "./header";

interface AppShellProps {
  children: React.ReactNode;
}

export function AppShell({ children }: AppShellProps) {
  return (
    <div className="flex min-h-screen w-full flex-col bg-[#FAFAFA] text-zinc-900">
      <Suspense fallback={<div className="h-14 border-b border-zinc-200 bg-white" />}>
        <Header />
      </Suspense>

      <main className="flex-1">
        <div className="mx-auto w-full max-w-4xl px-6 py-10">
          <Suspense fallback={<div className="text-sm text-zinc-500">Loading workspace...</div>}>
            {children}
          </Suspense>
        </div>
      </main>
    </div>
  );
}

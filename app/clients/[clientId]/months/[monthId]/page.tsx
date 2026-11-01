import type { Metadata } from "next";
import { Suspense } from "react";
import { MonthWorkspace } from "@/components/months/month-workspace";

export const metadata: Metadata = {
  title: "Month Workspace · LedgerFlow CPA Workspace",
  description: "Manage working papers, view categorized documents, and adjust close status.",
};

export function generateStaticParams() {
  return [
    { clientId: "client-acme", monthId: "2026-10" },
    { clientId: "client-acme", monthId: "2026-09" },
    { clientId: "client-acme", monthId: "2026-08" },
    { clientId: "client-brightwave", monthId: "2026-10" },
    { clientId: "client-brightwave", monthId: "2026-09" },
    { clientId: "client-summit", monthId: "2026-10" },
  ];
}

async function MonthWorkspaceContent({
  params,
}: {
  params: Promise<{ clientId: string; monthId: string }>;
}) {
  const { clientId, monthId } = await params;
  return <MonthWorkspace clientId={clientId} monthId={monthId} />;
}

export default function MonthWorkspacePage({
  params,
}: {
  params: Promise<{ clientId: string; monthId: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto w-full max-w-6xl px-5 py-12 text-sm text-muted">
          Loading workspace...
        </div>
      }
    >
      <MonthWorkspaceContent params={params} />
    </Suspense>
  );
}

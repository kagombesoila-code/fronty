import type { Metadata } from "next";
import { Suspense } from "react";
import { ClientDetailDashboard } from "@/components/clients/client-detail-dashboard";

export const metadata: Metadata = {
  title: "Client Detail · LedgerFlow CPA Workspace",
  description: "View client profile, tax metadata, and chronological monthly accounting cycles.",
};

export function generateStaticParams() {
  return [
    { clientId: "client-acme" },
    { clientId: "client-brightwave" },
    { clientId: "client-summit" },
  ];
}

async function ClientDetailContent({
  params,
}: {
  params: Promise<{ clientId: string }>;
}) {
  const { clientId } = await params;
  return <ClientDetailDashboard clientId={clientId} />;
}

export default function ClientDetailPage({
  params,
}: {
  params: Promise<{ clientId: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto w-full max-w-6xl px-5 py-12 text-sm text-muted">
          Loading client profile...
        </div>
      }
    >
      <ClientDetailContent params={params} />
    </Suspense>
  );
}

import type { Metadata } from "next";
import { ClientDirectory } from "@/components/clients/client-directory";

export const metadata: Metadata = {
  title: "Clients · LedgerFlow CPA Workspace",
  description:
    "Browse, search, and manage client organizations, tax profiles, and fiscal details.",
};

export default function ClientsPage() {
  return <ClientDirectory />;
}

import { Client, MonthProject } from "@/types";

interface ClientMetricsBarProps {
  clients: Client[];
  monthProjects: MonthProject[];
}

export function ClientMetricsBar({
  clients,
  monthProjects,
}: ClientMetricsBarProps) {
  const totalClients = clients.length;
  const activeClients = clients.filter((client) => client.status === "active").length;
  const archivedClients = totalClients - activeClients;

  return (
    <section
      aria-label="Portfolio summary"
      className="overflow-hidden rounded-lg border border-border bg-surface lg:grid lg:grid-cols-[1.45fr_1fr_1fr_1fr]"
    >
      <div className="bg-foreground px-5 py-5 text-white sm:px-6 lg:py-6">
        <p className="text-xs font-medium text-slate-300">Total clients</p>
        <p className="mt-2 text-4xl font-semibold leading-none tracking-tight tabular-nums">
          {totalClients}
        </p>
        <p className="mt-2 text-xs leading-relaxed text-slate-400">
          {activeClients} active · {archivedClients} archived
        </p>
      </div>

      <div className="grid grid-cols-3 lg:col-span-3 lg:grid-cols-3">
        <div className="px-4 py-4 sm:px-6 lg:py-6">
          <p className="text-xs font-medium text-muted">Active</p>
          <p className="mt-2 text-2xl font-semibold tracking-tight tabular-nums text-foreground">
            {activeClients}
          </p>
        </div>
        <div className="px-4 py-4 sm:px-6 lg:py-6">
          <p className="text-xs font-medium text-muted">Archived</p>
          <p className="mt-2 text-2xl font-semibold tracking-tight tabular-nums text-foreground">
            {archivedClients}
          </p>
        </div>
        <div className="px-4 py-4 sm:px-6 lg:py-6">
          <p className="text-xs font-medium text-muted">Projects</p>
          <p className="mt-2 text-2xl font-semibold tracking-tight tabular-nums text-foreground">
            {monthProjects.length}
          </p>
        </div>
      </div>
    </section>
  );
}

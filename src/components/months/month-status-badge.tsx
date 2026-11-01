import { MonthProjectStatus } from "@/types";
import { cn } from "@/lib/utils";

interface MonthStatusBadgeProps {
  status: MonthProjectStatus;
  className?: string;
  size?: "sm" | "md";
}

const STATUS_CONFIG: Record<
  MonthProjectStatus,
  {
    label: string;
    dotClass: string;
    badgeClass: string;
  }
> = {
  open: {
    label: "Open",
    dotClass: "bg-emerald-500",
    badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200/60",
  },
  in_review: {
    label: "In Review",
    dotClass: "bg-amber-500",
    badgeClass: "bg-amber-50 text-amber-700 border-amber-200/60",
  },
  reconciled: {
    label: "Reconciled",
    dotClass: "bg-blue-500",
    badgeClass: "bg-blue-50 text-blue-700 border-blue-200/60",
  },
  closed: {
    label: "Closed",
    dotClass: "bg-slate-400",
    badgeClass: "bg-slate-100 text-slate-600 border-slate-200/80",
  },
};

export function MonthStatusBadge({
  status,
  className,
  size = "md",
}: MonthStatusBadgeProps) {
  const config = STATUS_CONFIG[status] ?? {
    label: status,
    dotClass: "bg-slate-400",
    badgeClass: "bg-slate-100 text-slate-600 border-slate-200",
  };

  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border font-medium",
        size === "sm" ? "gap-1.5 px-2 py-0.5 text-xs" : "gap-1.5 px-2.5 py-1 text-xs",
        config.badgeClass,
        className
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "rounded-full shrink-0",
          size === "sm" ? "h-1.5 w-1.5" : "h-1.5 w-1.5",
          config.dotClass
        )}
      />
      {config.label}
    </span>
  );
}

export function getStatusLabel(status: MonthProjectStatus): string {
  return STATUS_CONFIG[status]?.label ?? status;
}

"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronDown, Check, Lock, CheckCircle2, Clock, Play } from "lucide-react";
import { MonthProjectStatus } from "@/types";
import { cn } from "@/lib/utils";

interface MonthStatusDropdownProps {
  status: MonthProjectStatus;
  onChange: (status: MonthProjectStatus) => void;
  disabled?: boolean;
}

interface StatusOption {
  value: MonthProjectStatus;
  label: string;
  description: string;
  icon: typeof Play;
  colorClass: string;
  bgHover: string;
}

const OPTIONS: StatusOption[] = [
  {
    value: "open",
    label: "Open",
    description: "Active bookkeeping in progress",
    icon: Play,
    colorClass: "text-emerald-700 bg-emerald-50 border-emerald-200/80",
    bgHover: "hover:bg-emerald-50/60",
  },
  {
    value: "in_review",
    label: "In Review",
    description: "Under CPA review and variance analysis",
    icon: Clock,
    colorClass: "text-amber-700 bg-amber-50 border-amber-200/80",
    bgHover: "hover:bg-amber-50/60",
  },
  {
    value: "reconciled",
    label: "Reconciled",
    description: "Accounts balanced and ledger matched",
    icon: CheckCircle2,
    colorClass: "text-blue-700 bg-blue-50 border-blue-200/80",
    bgHover: "hover:bg-blue-50/60",
  },
  {
    value: "closed",
    label: "Closed",
    description: "Period locked and statements finalized",
    icon: Lock,
    colorClass: "text-slate-700 bg-slate-100 border-slate-200",
    bgHover: "hover:bg-slate-100/70",
  },
];

export function MonthStatusDropdown({
  status,
  onChange,
  disabled = false,
}: MonthStatusDropdownProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const currentOption = OPTIONS.find((opt) => opt.value === status) || OPTIONS[0];

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
      }
    };

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  const handleSelect = (selectedStatus: MonthProjectStatus) => {
    setOpen(false);
    if (selectedStatus !== status) {
      onChange(selectedStatus);
    }
  };

  return (
    <div ref={containerRef} className="relative inline-block text-left">
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="listbox"
        aria-expanded={open}
        className={cn(
          "inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-semibold shadow-2xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
          currentOption.colorClass,
          disabled ? "opacity-60 cursor-not-allowed" : "hover:brightness-95 cursor-pointer"
        )}
      >
        <span
          aria-hidden="true"
          className={cn(
            "h-2 w-2 rounded-full",
            status === "open" && "bg-emerald-500",
            status === "in_review" && "bg-amber-500",
            status === "reconciled" && "bg-blue-500",
            status === "closed" && "bg-slate-400"
          )}
        />
        <span>Status: {currentOption.label}</span>
        <ChevronDown
          aria-hidden="true"
          className={cn(
            "h-3.5 w-3.5 transition-transform text-slate-500",
            open && "rotate-180"
          )}
        />
      </button>

      {open ? (
        <div
          role="listbox"
          aria-label="Accounting period status"
          className="absolute right-0 z-30 mt-1.5 w-72 origin-top-right rounded-lg border border-border bg-surface p-1 shadow-lg ring-1 ring-black/5 focus:outline-none animate-in fade-in zoom-in-95 duration-100"
        >
          <div className="px-2.5 py-1.5 text-[11px] font-semibold text-muted uppercase tracking-wider border-b border-border mb-1">
            Change Cycle Status
          </div>
          {OPTIONS.map((opt) => {
            const isSelected = opt.value === status;
            const Icon = opt.icon;

            return (
              <button
                key={opt.value}
                type="button"
                role="option"
                aria-selected={isSelected}
                onClick={() => handleSelect(opt.value)}
                className={cn(
                  "flex w-full items-start gap-2.5 rounded-md px-2.5 py-2 text-left transition-colors",
                  opt.bgHover,
                  isSelected ? "bg-surface-subtle" : ""
                )}
              >
                <div
                  className={cn(
                    "mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border",
                    opt.colorClass
                  )}
                >
                  <Icon aria-hidden="true" className="h-3 w-3" />
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-foreground">
                      {opt.label}
                    </span>
                    {isSelected ? (
                      <Check
                        aria-hidden="true"
                        className="h-3.5 w-3.5 text-accent"
                      />
                    ) : null}
                  </div>
                  <p className="mt-0.5 text-[11px] text-muted leading-tight">
                    {opt.description}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}

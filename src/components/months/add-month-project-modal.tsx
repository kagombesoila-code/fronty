"use client";

import { useMemo, useState } from "react";
import { AlertCircle, Calendar, CheckCircle2, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Client, MonthProject, MonthProjectStatus } from "@/types";
import { useAccounting } from "@/lib/context/accounting-context";
import { Modal } from "@/components/ui/modal";

interface AddMonthProjectModalProps {
  open: boolean;
  onClose: () => void;
  client: Client;
  existingProjects: MonthProject[];
  onCreated?: (project: MonthProject) => void;
}

const MONTH_OPTIONS = [
  { value: 1, label: "January" },
  { value: 2, label: "February" },
  { value: 3, label: "March" },
  { value: 4, label: "April" },
  { value: 5, label: "May" },
  { value: 6, label: "June" },
  { value: 7, label: "July" },
  { value: 8, label: "August" },
  { value: 9, label: "September" },
  { value: 10, label: "October" },
  { value: 11, label: "November" },
  { value: 12, label: "December" },
];

function calculateDefaultCloseDate(year: number, month: number): string {
  const nextMonth = month === 12 ? 1 : month + 1;
  const nextYear = month === 12 ? year + 1 : year;
  return `${nextYear}-${String(nextMonth).padStart(2, "0")}-15`;
}

interface AddMonthProjectFormProps {
  client: Client;
  existingProjects: MonthProject[];
  onClose: () => void;
  onCreated?: (project: MonthProject) => void;
}

function AddMonthProjectForm({
  client,
  existingProjects,
  onClose,
  onCreated,
}: AddMonthProjectFormProps) {
  const { createMonthProject } = useAccounting();

  const currentCalendarYear = 2026;
  const currentCalendarMonth = 11;

  // Compute initial default month
  const initialMonth = useMemo(() => {
    let defaultM = currentCalendarMonth;
    const clientMonthsInCurrentYear = existingProjects
      .filter((p) => p.year === currentCalendarYear)
      .map((p) => p.month);

    if (clientMonthsInCurrentYear.includes(defaultM)) {
      const firstUnused = MONTH_OPTIONS.find(
        (m) => !clientMonthsInCurrentYear.includes(m.value)
      );
      if (firstUnused) {
        defaultM = firstUnused.value;
      }
    }
    return defaultM;
  }, [existingProjects, currentCalendarYear, currentCalendarMonth]);

  const [year, setYear] = useState<number>(currentCalendarYear);
  const [month, setMonth] = useState<number>(initialMonth);
  const [status, setStatus] = useState<MonthProjectStatus>("open");
  const [targetCloseDate, setTargetCloseDate] = useState<string>(() =>
    calculateDefaultCloseDate(currentCalendarYear, initialMonth)
  );
  const [notes, setNotes] = useState<string>("");
  const [submitting, setSubmitting] = useState(false);

  const yearOptions = useMemo(() => {
    return [
      currentCalendarYear + 1,
      currentCalendarYear,
      currentCalendarYear - 1,
      currentCalendarYear - 2,
    ];
  }, [currentCalendarYear]);

  const selectedMonthName = useMemo(() => {
    return MONTH_OPTIONS.find((m) => m.value === month)?.label || "Selected Month";
  }, [month]);

  const selectedPeriodLabel = `${selectedMonthName} ${year}`;

  const isDuplicate = useMemo(() => {
    return existingProjects.some(
      (p) => p.year === Number(year) && p.month === Number(month)
    );
  }, [existingProjects, year, month]);

  const handleMonthChange = (newMonth: number) => {
    setMonth(newMonth);
    setTargetCloseDate(calculateDefaultCloseDate(year, newMonth));
  };

  const handleYearChange = (newYear: number) => {
    setYear(newYear);
    setTargetCloseDate(calculateDefaultCloseDate(newYear, month));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isDuplicate || submitting) return;

    setSubmitting(true);
    try {
      const newProject = await createMonthProject({
        clientId: client.id,
        year: Number(year),
        month: Number(month),
        periodLabel: selectedPeriodLabel,
        status,
        targetCloseDate,
        notes: notes.trim() || undefined,
      });

      toast.success(`Month project ${selectedPeriodLabel} created successfully`, {
        description: `Added to ${client.name}`,
      });

      onClose();
      onCreated?.(newProject);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Failed to create month project.";
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {/* Period Selection Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {/* Year selector */}
        <div>
          <label
            htmlFor="month-project-year"
            className="block text-xs font-semibold text-slate-700"
          >
            Fiscal Year <span className="text-danger">*</span>
          </label>
          <select
            id="month-project-year"
            value={year}
            onChange={(e) => handleYearChange(Number(e.target.value))}
            className="mt-1.5 h-10 w-full rounded-md border border-border bg-surface px-3 text-sm text-foreground transition-colors hover:border-slate-400 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/25"
          >
            {yearOptions.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </div>

        {/* Month selector */}
        <div>
          <label
            htmlFor="month-project-month"
            className="block text-xs font-semibold text-slate-700"
          >
            Accounting Month <span className="text-danger">*</span>
          </label>
          <select
            id="month-project-month"
            value={month}
            onChange={(e) => handleMonthChange(Number(e.target.value))}
            className="mt-1.5 h-10 w-full rounded-md border border-border bg-surface px-3 text-sm text-foreground transition-colors hover:border-slate-400 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/25"
          >
            {MONTH_OPTIONS.map((m) => (
              <option key={m.value} value={m.value}>
                {m.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Duplicate warning notification */}
      {isDuplicate ? (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-lg border border-danger/30 bg-danger-soft p-3 text-xs leading-relaxed text-danger"
        >
          <AlertCircle aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <span className="font-semibold">Period Conflict: </span>
            A month project for{" "}
            <strong className="underline">{selectedPeriodLabel}</strong> already
            exists for this client. Please select another month or year.
          </div>
        </div>
      ) : (
        <div className="flex items-center gap-2 rounded-lg border border-emerald-200/60 bg-emerald-50/60 px-3 py-2 text-xs text-emerald-800">
          <CheckCircle2 aria-hidden="true" className="h-4 w-4 text-emerald-600 shrink-0" />
          <span>
            Period <strong>{selectedPeriodLabel}</strong> is available to create.
          </span>
        </div>
      )}

      {/* Status and Target Date Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {/* Status selector */}
        <div>
          <label
            htmlFor="month-project-status"
            className="block text-xs font-semibold text-slate-700"
          >
            Initial Status
          </label>
          <select
            id="month-project-status"
            value={status}
            onChange={(e) => setStatus(e.target.value as MonthProjectStatus)}
            className="mt-1.5 h-10 w-full rounded-md border border-border bg-surface px-3 text-sm text-foreground transition-colors hover:border-slate-400 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/25"
          >
            <option value="open">Open (Active bookkeeping)</option>
            <option value="in_review">In Review (CPA review)</option>
          </select>
        </div>

        {/* Target Close Date */}
        <div>
          <label
            htmlFor="month-project-target-date"
            className="block text-xs font-semibold text-slate-700"
          >
            Target Reconciliation Close Date
          </label>
          <input
            id="month-project-target-date"
            type="date"
            value={targetCloseDate}
            onChange={(e) => setTargetCloseDate(e.target.value)}
            className="mt-1.5 h-10 w-full rounded-md border border-border bg-surface px-3 text-sm text-foreground transition-colors hover:border-slate-400 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/25"
          />
          <p className="mt-1 text-[11px] text-muted">
            Defaults to the 15th of the following month.
          </p>
        </div>
      </div>

      {/* Internal CPA Period Notes */}
      <div>
        <label
          htmlFor="month-project-notes"
          className="block text-xs font-semibold text-slate-700"
        >
          Period Notes / Special Instructions (Optional)
        </label>
        <textarea
          id="month-project-notes"
          rows={3}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="e.g. Expecting quarterly bonus distributions or tax filings this cycle..."
          className="mt-1.5 w-full rounded-md border border-border bg-surface p-3 text-sm text-foreground transition-colors placeholder:text-slate-400 hover:border-slate-400 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/25"
        />
      </div>

      {/* Modal Actions */}
      <div className="flex items-center justify-end gap-3 pt-4 border-t border-border">
        <button
          type="button"
          onClick={onClose}
          className="h-9 rounded-md border border-border px-4 text-xs font-medium text-slate-700 transition-colors hover:bg-surface-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={isDuplicate || submitting}
          className="inline-flex h-9 items-center justify-center gap-2 rounded-md bg-accent px-4 text-xs font-medium text-white transition-colors hover:bg-accent-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {submitting ? (
            <>
              <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />
              Creating Period...
            </>
          ) : (
            <>
              <Calendar aria-hidden="true" className="h-4 w-4" />
              Create Period
            </>
          )}
        </button>
      </div>
    </form>
  );
}

export function AddMonthProjectModal({
  open,
  onClose,
  client,
  existingProjects,
  onCreated,
}: AddMonthProjectModalProps) {
  if (!open) return null;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Add Month Project"
      description={`Create a new monthly accounting cycle for ${client.name}.`}
      size="md"
    >
      <AddMonthProjectForm
        client={client}
        existingProjects={existingProjects}
        onClose={onClose}
        onCreated={onCreated}
      />
    </Modal>
  );
}

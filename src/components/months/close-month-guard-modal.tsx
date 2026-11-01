"use client";

import { AlertTriangle, Lock, Loader2 } from "lucide-react";
import { Modal } from "@/components/ui/modal";

interface CloseMonthGuardModalProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => Promise<void>;
  monthLabel: string;
  clientName: string;
  isSubmitting?: boolean;
}

export function CloseMonthGuardModal({
  open,
  onClose,
  onConfirm,
  monthLabel,
  clientName,
  isSubmitting = false,
}: CloseMonthGuardModalProps) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Close Accounting Period?"
      size="sm"
    >
      <div className="space-y-4">
        <div className="flex items-start gap-3 rounded-lg border border-amber-200/80 bg-amber-50/70 p-3.5 text-xs text-amber-900">
          <AlertTriangle
            aria-hidden="true"
            className="mt-0.5 h-4 w-4 shrink-0 text-amber-600"
          />
          <div className="leading-relaxed">
            <span className="font-semibold">Protective Close Guard: </span>
            Closing a financial cycle locks period working papers. Please verify that all reconciliations, account balance adjustments, and tax schedules are finalized.
          </div>
        </div>

        <p className="text-sm leading-relaxed text-slate-600">
          Are you sure you want to mark <strong className="text-foreground">{monthLabel}</strong> as{" "}
          <strong className="text-foreground">Closed</strong> for{" "}
          <strong className="text-foreground">{clientName}</strong>? This signifies that all reconciliations and financial statements for this period are complete.
        </p>

        <div className="flex items-center justify-end gap-3 pt-4 border-t border-border">
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="h-9 rounded-md border border-border px-4 text-xs font-medium text-slate-700 transition-colors hover:bg-surface-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isSubmitting}
            className="inline-flex h-9 items-center justify-center gap-2 rounded-md bg-foreground px-4 text-xs font-medium text-white transition-colors hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-50"
          >
            {isSubmitting ? (
              <>
                <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />
                Closing Period...
              </>
            ) : (
              <>
                <Lock aria-hidden="true" className="h-3.5 w-3.5" />
                Confirm Close
              </>
            )}
          </button>
        </div>
      </div>
    </Modal>
  );
}

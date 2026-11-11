import type { KraReconciliationSummary } from "./reconciliation";

export type MonthProjectStatus = "open" | "in_review" | "reconciled" | "closed";

export type ProjectType =
  | "Tax Filing"
  | "Monthly Bookkeeping"
  | "Payroll"
  | "Audit"
  | "Advisory"
  | (string & {});

export interface MonthProjectFileCounts {
  bank_statements: number;
  invoices: number;
  receipts: number;
  payroll: number;
  tax: number;
  general: number;
  total: number;
}

export interface MonthProject {
  id: string;
  clientId: string;
  clientName?: string;
  projectTime: string;
  projectType: ProjectType;
  year: number;
  month: number;
  periodLabel: string;
  periodKey: string;
  status: MonthProjectStatus;
  targetCloseDate: string;
  fileCounts: MonthProjectFileCounts;
  reconciledAt?: string;
  notes?: string;
  reconciliationSummary?: KraReconciliationSummary;
  createdAt: string;
  updatedAt: string;
}

export interface CreateMonthProjectInput {
  clientId: string;
  clientName?: string;
  projectTime: string;
  projectType: ProjectType;
  year?: number;
  month?: number;
  periodLabel?: string;
  status?: MonthProjectStatus;
  targetCloseDate?: string;
  notes?: string;
}

export interface UpdateMonthProjectInput {
  clientName?: string;
  projectTime?: string;
  projectType?: ProjectType;
  status?: MonthProjectStatus;
  targetCloseDate?: string;
  notes?: string;
  reconciledAt?: string;
}

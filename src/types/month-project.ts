export type MonthProjectStatus = "open" | "in_review" | "reconciled" | "closed";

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
  year: number;
  month: number;
  periodLabel: string;
  periodKey: string;
  status: MonthProjectStatus;
  targetCloseDate: string;
  fileCounts: MonthProjectFileCounts;
  reconciledAt?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CreateMonthProjectInput {
  clientId: string;
  year: number;
  month: number;
  periodLabel?: string;
  status?: MonthProjectStatus;
  targetCloseDate: string;
  notes?: string;
}

export interface UpdateMonthProjectInput {
  status?: MonthProjectStatus;
  targetCloseDate?: string;
  notes?: string;
  reconciledAt?: string;
}

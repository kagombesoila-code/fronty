import type { KraReconciliationSummary, ReconciliationIssue } from "./reconciliation";
import type { FileItem } from "./file-item";
import type { ProjectValidationSummary } from "./validation";

export type MonthProjectStatus = "open" | "in_review" | "reconciled" | "closed";

export type ProjectPipelineStage =
  | "idle"
  | "extracting"
  | "validating"
  | "reconciling"
  | "completed"
  | "failed";

export interface ProjectPipelineState {
  clientId: string;
  monthProjectId: string;
  stage: ProjectPipelineStage;
  isRunning: boolean;
  activeFileId?: string;
  activeFileName?: string;
  completedExtractions: number;
  totalExtractions: number;
  completedValidations: number;
  totalValidations: number;
  error?: string;
  updatedAt: string;
}

export interface ProjectPipelineEvent {
  state: ProjectPipelineState;
  updatedFile?: FileItem;
  files?: FileItem[];
  issues?: ReconciliationIssue[];
  validationSummary?: ProjectValidationSummary;
  reconciliationSummary?: KraReconciliationSummary | null;
}

export type ProjectPipelineListener = (event: ProjectPipelineEvent) => void;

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
  pipelineStatus?: ProjectPipelineStage;
  lastReconciledAt?: string;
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

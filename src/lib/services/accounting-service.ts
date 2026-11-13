import {
  Client,
  CreateClientInput,
  UpdateClientInput,
  MonthProject,
  CreateMonthProjectInput,
  MonthProjectStatus,
  UpdateMonthProjectInput,
  FileItem,
  UploadFileInput,
  FileCategory,
  ReconciliationIssue,
  IssueStatus,
  ProjectPipelineListener,
  ProjectPipelineState,
} from "@/types";

export interface IAccountingService {
  setUserId?(userId: string | null): void;
  getUserId?(): string | null;

  // Client methods
  getClients(userId?: string): Promise<Client[]>;
  getClientById(id: string, userId?: string): Promise<Client | null>;
  createClient(input: CreateClientInput, userId?: string): Promise<Client>;
  updateClient(id: string, input: UpdateClientInput, userId?: string): Promise<Client>;
  deleteClient(id: string, userId?: string): Promise<void>;

  // Month project methods
  getMonthProjects(clientId?: string, userId?: string): Promise<MonthProject[]>;
  getMonthProjectById(id: string, clientId?: string, userId?: string): Promise<MonthProject | null>;
  createMonthProject(input: CreateMonthProjectInput, userId?: string): Promise<MonthProject>;
  updateMonthProjectStatus(
    id: string,
    status: MonthProjectStatus,
    extra?: Partial<UpdateMonthProjectInput>,
    clientId?: string,
    userId?: string
  ): Promise<MonthProject>;
  deleteMonthProject(id: string, clientId?: string, userId?: string): Promise<void>;

  // File methods
  getFiles(
    clientId: string,
    monthProjectId: string,
    category?: FileCategory,
    userId?: string
  ): Promise<FileItem[]>;
  uploadFile(
    input: UploadFileInput,
    onProgress?: (percentage: number) => void
  ): Promise<FileItem>;
  deleteFile(
    fileId: string,
    clientId?: string,
    monthProjectId?: string,
    userId?: string
  ): Promise<void>;

  // Phase 8 & 12 Extraction & Resilient Background Pipeline methods
  extractDocument(
    fileId: string,
    clientId: string,
    monthProjectId: string,
    userId?: string
  ): Promise<FileItem>;
  processProjectDocumentExtractions(
    clientId: string,
    monthProjectId: string,
    onFileUpdated?: (file: FileItem) => void,
    userId?: string
  ): Promise<void>;
  subscribeProjectPipeline?(
    clientId: string,
    monthProjectId: string,
    listener: ProjectPipelineListener,
    userId?: string
  ): () => void;
  getProjectPipelineState?(
    clientId: string,
    monthProjectId: string,
    userId?: string
  ): ProjectPipelineState;

  // Phase 11 KRA Reconciliation summary
  getProjectReconciliationSummary(
    clientId: string,
    monthProjectId: string,
    userId?: string
  ): Promise<import("@/types").KraReconciliationSummary | null>;

  // Phase 9 VAT Reconciliation methods
  getProjectIssues(
    clientId: string,
    monthProjectId: string,
    userId?: string
  ): Promise<ReconciliationIssue[]>;
  runProjectReconciliation(
    clientId: string,
    monthProjectId: string,
    userId?: string
  ): Promise<ReconciliationIssue[]>;
  updateIssueStatus(
    clientId: string,
    monthProjectId: string,
    issueId: string,
    status: IssueStatus,
    userId?: string
  ): Promise<ReconciliationIssue>;

  // Phase 10 Invoice Validation Engine methods
  validateDocument(
    fileId: string,
    clientId: string,
    monthProjectId: string,
    userId?: string
  ): Promise<FileItem>;
  validateProjectInvoices(
    clientId: string,
    monthProjectId: string,
    onFileUpdated?: (file: FileItem) => void,
    userId?: string
  ): Promise<import("@/types").ProjectValidationSummary>;
}

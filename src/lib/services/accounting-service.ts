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
} from "@/types";

export interface IAccountingService {
  // Client methods
  getClients(): Promise<Client[]>;
  getClientById(id: string): Promise<Client | null>;
  createClient(input: CreateClientInput): Promise<Client>;
  updateClient(id: string, input: UpdateClientInput): Promise<Client>;
  deleteClient(id: string): Promise<void>;

  // Month project methods
  getMonthProjects(clientId?: string): Promise<MonthProject[]>;
  getMonthProjectById(id: string): Promise<MonthProject | null>;
  createMonthProject(input: CreateMonthProjectInput): Promise<MonthProject>;
  updateMonthProjectStatus(
    id: string,
    status: MonthProjectStatus,
    extra?: Partial<UpdateMonthProjectInput>
  ): Promise<MonthProject>;
  deleteMonthProject(id: string): Promise<void>;

  // File methods
  getFiles(
    clientId: string,
    monthProjectId: string,
    category?: FileCategory
  ): Promise<FileItem[]>;
  uploadFile(
    input: UploadFileInput,
    onProgress?: (percentage: number) => void
  ): Promise<FileItem>;
  deleteFile(
    fileId: string,
    clientId?: string,
    monthProjectId?: string
  ): Promise<void>;

  // Store reset helper for testing / QA
  resetToSeed(): Promise<void>;
}

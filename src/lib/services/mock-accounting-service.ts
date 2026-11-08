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
  MonthProjectFileCounts,
} from "@/types";
import { IAccountingService } from "./accounting-service";
import {
  INITIAL_CLIENTS,
  INITIAL_MONTH_PROJECTS,
  INITIAL_FILES,
} from "./seed-data";

const STORAGE_KEYS = {
  CLIENTS: "ledgerflow_clients_v2",
  MONTH_PROJECTS: "ledgerflow_month_projects_v2",
  FILES: "ledgerflow_files_v2",
} as const;

function simulateLatency(minMs = 40, maxMs = 120): Promise<void> {
  const ms = Math.floor(Math.random() * (maxMs - minMs + 1)) + minMs;
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isBrowser(): boolean {
  return typeof window !== "undefined" && typeof window.localStorage !== "undefined";
}

export class MockAccountingService implements IAccountingService {
  private activeUserId: string = "mock-user-1";
  private memoryClients: Client[] = [...INITIAL_CLIENTS];
  private memoryMonthProjects: MonthProject[] = [...INITIAL_MONTH_PROJECTS];
  private memoryFiles: FileItem[] = [...INITIAL_FILES];

  constructor() {
    this.ensureInitialized();
  }

  setUserId(userId: string | null): void {
    this.activeUserId = userId || "mock-user-1";
  }

  getUserId(): string | null {
    return this.activeUserId;
  }

  private ensureInitialized(): void {
    if (!isBrowser()) return;

    try {
      // Clear legacy mock seed data from v1 if present
      window.localStorage.removeItem("ledgerflow_clients_v1");
      window.localStorage.removeItem("ledgerflow_month_projects_v1");
      window.localStorage.removeItem("ledgerflow_files_v1");

      if (!window.localStorage.getItem(STORAGE_KEYS.CLIENTS)) {
        window.localStorage.setItem(
          STORAGE_KEYS.CLIENTS,
          JSON.stringify(INITIAL_CLIENTS)
        );
      }
      if (!window.localStorage.getItem(STORAGE_KEYS.MONTH_PROJECTS)) {
        window.localStorage.setItem(
          STORAGE_KEYS.MONTH_PROJECTS,
          JSON.stringify(INITIAL_MONTH_PROJECTS)
        );
      }
      if (!window.localStorage.getItem(STORAGE_KEYS.FILES)) {
        window.localStorage.setItem(
          STORAGE_KEYS.FILES,
          JSON.stringify(INITIAL_FILES)
        );
      }
    } catch {
      // LocalStorage access restricted; fallback to in-memory store
    }
  }

  private loadClients(): Client[] {
    if (!isBrowser()) return [...this.memoryClients];
    try {
      const data = window.localStorage.getItem(STORAGE_KEYS.CLIENTS);
      if (!data) return [...this.memoryClients];
      return JSON.parse(data) as Client[];
    } catch {
      return [...this.memoryClients];
    }
  }

  private saveClients(clients: Client[]): void {
    this.memoryClients = clients;
    if (!isBrowser()) return;
    try {
      window.localStorage.setItem(STORAGE_KEYS.CLIENTS, JSON.stringify(clients));
    } catch {
      // Silently fall back to in-memory
    }
  }

  private loadMonthProjects(): MonthProject[] {
    if (!isBrowser()) return [...this.memoryMonthProjects];
    try {
      const data = window.localStorage.getItem(STORAGE_KEYS.MONTH_PROJECTS);
      if (!data) return [...this.memoryMonthProjects];
      return JSON.parse(data) as MonthProject[];
    } catch {
      return [...this.memoryMonthProjects];
    }
  }

  private saveMonthProjects(projects: MonthProject[]): void {
    this.memoryMonthProjects = projects;
    if (!isBrowser()) return;
    try {
      window.localStorage.setItem(
        STORAGE_KEYS.MONTH_PROJECTS,
        JSON.stringify(projects)
      );
    } catch {
      // Silently fall back to in-memory
    }
  }

  private loadFiles(): FileItem[] {
    if (!isBrowser()) return [...this.memoryFiles];
    try {
      const data = window.localStorage.getItem(STORAGE_KEYS.FILES);
      if (!data) return [...this.memoryFiles];
      return JSON.parse(data) as FileItem[];
    } catch {
      return [...this.memoryFiles];
    }
  }

  private saveFiles(files: FileItem[]): void {
    this.memoryFiles = files;
    if (!isBrowser()) return;
    try {
      window.localStorage.setItem(STORAGE_KEYS.FILES, JSON.stringify(files));
    } catch {
      // Silently fall back to in-memory
    }
  }

  // --- Client Methods ---

  async getClients(): Promise<Client[]> {
    await simulateLatency();
    return this.loadClients();
  }

  async getClientById(id: string): Promise<Client | null> {
    await simulateLatency();
    const clients = this.loadClients();
    return clients.find((c) => c.id === id) || null;
  }

  async createClient(input: CreateClientInput): Promise<Client> {
    await simulateLatency();
    const clients = this.loadClients();
    const newId = `client-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    const now = new Date().toISOString();

    const newClient: Client = {
      id: newId,
      name: input.name,
      contactPerson: input.contactPerson || "",
      email: input.email || "",
      phone: input.phone || "",
      taxId: input.taxId || "",
      fiscalYearEnd: input.fiscalYearEnd || "12-31",
      status: input.status || "active",
      notes: input.notes || "",
      createdAt: now,
      updatedAt: now,
    };

    clients.unshift(newClient);
    this.saveClients(clients);
    return newClient;
  }

  async updateClient(id: string, input: UpdateClientInput): Promise<Client> {
    await simulateLatency();
    const clients = this.loadClients();
    const idx = clients.findIndex((c) => c.id === id);
    if (idx === -1) {
      throw new Error(`Client with id "${id}" was not found.`);
    }

    const updated: Client = {
      ...clients[idx],
      ...input,
      updatedAt: new Date().toISOString(),
    };

    clients[idx] = updated;
    this.saveClients(clients);
    return updated;
  }

  async deleteClient(id: string): Promise<void> {
    await simulateLatency();
    // 1. Remove client
    const clients = this.loadClients().filter((c) => c.id !== id);
    this.saveClients(clients);

    // 2. Cascade delete month projects
    const allProjects = this.loadMonthProjects();
    const projectsToDelete = allProjects.filter((p) => p.clientId === id);
    const remainingProjects = allProjects.filter((p) => p.clientId !== id);
    this.saveMonthProjects(remainingProjects);

    // 3. Cascade delete files
    const projectIdsToDelete = new Set(projectsToDelete.map((p) => p.id));
    const remainingFiles = this.loadFiles().filter(
      (f) => f.clientId !== id && !projectIdsToDelete.has(f.monthProjectId)
    );
    this.saveFiles(remainingFiles);
  }

  // --- Month Project Methods ---

  async getMonthProjects(clientId?: string): Promise<MonthProject[]> {
    await simulateLatency();
    const projects = this.loadMonthProjects();
    const clients = this.loadClients();
    const clientMap = new Map(clients.map((c) => [c.id, c.name]));

    const hydrated = projects.map((p) => ({
      ...p,
      clientName: p.clientName || clientMap.get(p.clientId) || "Unknown Client",
      projectTime: p.projectTime || p.periodLabel || `${p.year}-${p.month}`,
      projectType: p.projectType || "Monthly Bookkeeping",
    }));

    if (clientId) {
      return hydrated.filter((p) => p.clientId === clientId);
    }
    return hydrated;
  }

  async getMonthProjectById(id: string): Promise<MonthProject | null> {
    await simulateLatency();
    const projects = this.loadMonthProjects();
    const p = projects.find((proj) => proj.id === id || proj.periodKey === id) || null;
    if (!p) return null;
    const clients = this.loadClients();
    const client = clients.find((c) => c.id === p.clientId);
    return {
      ...p,
      clientName: p.clientName || client?.name || "Unknown Client",
      projectTime: p.projectTime || p.periodLabel || `${p.year}-${p.month}`,
      projectType: p.projectType || "Monthly Bookkeeping",
    };
  }

  async createMonthProject(input: CreateMonthProjectInput): Promise<MonthProject> {
    await simulateLatency();
    const projects = this.loadMonthProjects();
    const clients = this.loadClients();
    const client = clients.find((c) => c.id === input.clientId);
    const clientName = input.clientName || client?.name || "Client";

    const year = input.year || new Date().getFullYear();
    const month = input.month || new Date().getMonth() + 1;
    const periodKey = `${year}-${String(month).padStart(2, "0")}`;
    const periodLabel = input.periodLabel || input.projectTime || `${year}-${month}`;

    const newId = `mp-${input.clientId.replace("client-", "")}-${Date.now().toString(36)}`;
    const now = new Date().toISOString();

    const emptyCounts: MonthProjectFileCounts = {
      bank_statements: 0,
      invoices: 0,
      receipts: 0,
      payroll: 0,
      tax: 0,
      general: 0,
      total: 0,
    };

    const newProject: MonthProject = {
      id: newId,
      clientId: input.clientId,
      clientName,
      projectTime: input.projectTime || periodLabel,
      projectType: input.projectType || "Tax Filing",
      year,
      month,
      periodLabel,
      periodKey,
      status: input.status || "open",
      targetCloseDate: input.targetCloseDate || now.split("T")[0],
      fileCounts: emptyCounts,
      notes: input.notes,
      createdAt: now,
      updatedAt: now,
    };

    projects.unshift(newProject);
    this.saveMonthProjects(projects);
    return newProject;
  }

  async updateMonthProjectStatus(
    id: string,
    status: MonthProjectStatus,
    extra?: Partial<UpdateMonthProjectInput>
  ): Promise<MonthProject> {
    await simulateLatency();
    const projects = this.loadMonthProjects();
    const idx = projects.findIndex((p) => p.id === id);
    if (idx === -1) {
      throw new Error(`Month project with id "${id}" was not found.`);
    }

    const now = new Date().toISOString();
    const updated: MonthProject = {
      ...projects[idx],
      status,
      ...extra,
      reconciledAt:
        status === "reconciled" || status === "closed"
          ? projects[idx].reconciledAt || now
          : undefined,
      updatedAt: now,
    };

    projects[idx] = updated;
    this.saveMonthProjects(projects);
    return updated;
  }

  async deleteMonthProject(id: string): Promise<void> {
    await simulateLatency();
    const projects = this.loadMonthProjects().filter((p) => p.id !== id);
    this.saveMonthProjects(projects);

    // Cascade delete files belonging to this project
    const remainingFiles = this.loadFiles().filter((f) => f.monthProjectId !== id);
    this.saveFiles(remainingFiles);
  }

  // --- File Methods ---

  async getFiles(
    clientId: string,
    monthProjectId: string,
    category?: FileCategory
  ): Promise<FileItem[]> {
    await simulateLatency();
    const files = this.loadFiles();
    return files.filter((f) => {
      const matchProject =
        f.clientId === clientId && f.monthProjectId === monthProjectId;
      return category ? matchProject && f.category === category : matchProject;
    });
  }

  async uploadFile(
    input: UploadFileInput,
    onProgress?: (percentage: number) => void
  ): Promise<FileItem> {
    if (onProgress) {
      onProgress(30);
      await new Promise((r) => setTimeout(r, 40));
      onProgress(70);
      await new Promise((r) => setTimeout(r, 40));
      onProgress(100);
    } else {
      await simulateLatency();
    }
    const files = this.loadFiles();
    const newId = `file-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    const now = new Date().toISOString();

    let downloadUrl = "#";
    if (typeof window !== "undefined" && input.file) {
      try {
        downloadUrl = URL.createObjectURL(input.file);
      } catch {
        downloadUrl = "#";
      }
    }

    const userId = input.userId || this.activeUserId;
    const sanitizedName = input.name.replace(/[^a-zA-Z0-9._-]/g, "_");

    const newFile: FileItem = {
      id: newId,
      userId,
      clientId: input.clientId,
      monthProjectId: input.monthProjectId,
      name: input.name,
      url: downloadUrl,
      category: input.category || "general",
      sizeBytes: input.sizeBytes,
      mimeType: input.mimeType,
      storagePath:
        input.storagePath ||
        `users/${userId}/projects/${input.monthProjectId}/docs/${newId}_${sanitizedName}`,
      downloadUrl,
      uploadedBy: input.uploadedBy || "Lead CPA",
      uploadedAt: now,
      notes: input.notes,
    };

    files.unshift(newFile);
    this.saveFiles(files);

    // Update parent month project file counts
    const projects = this.loadMonthProjects();
    const pIdx = projects.findIndex((p) => p.id === input.monthProjectId);
    if (pIdx !== -1) {
      const p = projects[pIdx];
      const counts = { ...p.fileCounts };
      const cat = input.category || "general";
      counts[cat] = (counts[cat] || 0) + 1;
      counts.total = (counts.total || 0) + 1;
      projects[pIdx] = { ...p, fileCounts: counts, updatedAt: now };
      this.saveMonthProjects(projects);
    }

    return newFile;
  }

  async deleteFile(
    fileId: string,
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    _clientId?: string,
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    _monthProjectId?: string
  ): Promise<void> {
    await simulateLatency();
    const files = this.loadFiles();
    const targetFile = files.find((f) => f.id === fileId);
    if (!targetFile) return;

    const remainingFiles = files.filter((f) => f.id !== fileId);
    this.saveFiles(remainingFiles);

    // Decrement parent month project file counts
    const projects = this.loadMonthProjects();
    const pIdx = projects.findIndex((p) => p.id === targetFile.monthProjectId);
    if (pIdx !== -1) {
      const p = projects[pIdx];
      const counts = { ...p.fileCounts };
      if (counts[targetFile.category] > 0) {
        counts[targetFile.category] -= 1;
      }
      if (counts.total > 0) {
        counts.total -= 1;
      }
      projects[pIdx] = {
        ...p,
        fileCounts: counts,
        updatedAt: new Date().toISOString(),
      };
      this.saveMonthProjects(projects);
    }
  }

  async resetToSeed(): Promise<void> {
    await simulateLatency(10, 30);
    this.memoryClients = [...INITIAL_CLIENTS];
    this.memoryMonthProjects = [...INITIAL_MONTH_PROJECTS];
    this.memoryFiles = [...INITIAL_FILES];

    if (isBrowser()) {
      try {
        window.localStorage.setItem(
          STORAGE_KEYS.CLIENTS,
          JSON.stringify(INITIAL_CLIENTS)
        );
        window.localStorage.setItem(
          STORAGE_KEYS.MONTH_PROJECTS,
          JSON.stringify(INITIAL_MONTH_PROJECTS)
        );
        window.localStorage.setItem(
          STORAGE_KEYS.FILES,
          JSON.stringify(INITIAL_FILES)
        );
      } catch {
        // Fallback
      }
    }
  }
}

// Singleton instance for client context
export const defaultAccountingService = new MockAccountingService();

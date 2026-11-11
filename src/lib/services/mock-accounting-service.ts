/* eslint-disable @typescript-eslint/no-explicit-any */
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
  ReconciliationIssue,
  IssueStatus,
} from "@/types";
import { isPdfInvoiceFile, getInitialExtractionStatus } from "@/lib/utils/file-format";
import { buildMockETIMSExtraction } from "./kaunty-extraction-client";
import {
  normalizeKraExcelRecords,
  isKraWorkbookFileName,
  normalizeExtractedInvoices,
  partitionNormalizedData,
  runBidirectionalKraReconciliation,
  runProjectReconciliationEngine,
  NormalizedVatRecord,
} from "@/lib/reconciliation";
import type { KraReconciliationSummary } from "@/types";
import {
  validateSingleInvoice,
  runInvoiceValidationLoop,
  mapFailedValidationsToIssues,
} from "@/lib/validation";
import { ProjectValidationSummary } from "@/types";
import {
  INITIAL_CLIENTS,
  INITIAL_MONTH_PROJECTS,
  INITIAL_FILES,
} from "./seed-data";
import { IAccountingService } from "./accounting-service";

function simulateLatency(minMs = 20, maxMs = 60): Promise<void> {
  const ms = Math.floor(Math.random() * (maxMs - minMs + 1)) + minMs;
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isBrowser(): boolean {
  return typeof window !== "undefined" && typeof window.localStorage !== "undefined";
}

function getStorageKey(
  userId: string,
  entity: "clients" | "projects" | "files" | "issues"
): string {
  return `ledgerflow_u_${userId}_${entity}_v3`;
}

export class MockAccountingService implements IAccountingService {
  private activeUserId: string = "mock-user-1";
  private memoryClients = new Map<string, Client[]>();
  private memoryMonthProjects = new Map<string, MonthProject[]>();
  private memoryFiles = new Map<string, FileItem[]>();
  private memoryIssues = new Map<string, ReconciliationIssue[]>();

  constructor() {
    this.ensureInitialized();
  }

  setUserId(userId: string | null): void {
    this.activeUserId = userId || "mock-user-1";
  }

  getUserId(): string | null {
    return this.activeUserId;
  }

  private resolveUid(userId?: string): string {
    return userId || this.activeUserId || "mock-user-1";
  }

  private ensureInitialized(): void {
    if (!isBrowser()) return;

    try {
      // Clear legacy mock seed data from v1, v2, and unversioned keys if present
      const legacyKeys = [
        "ledgerflow_clients_v1",
        "ledgerflow_month_projects_v1",
        "ledgerflow_files_v1",
        "ledgerflow_clients_v2",
        "ledgerflow_month_projects_v2",
        "ledgerflow_files_v2",
        "ledgerflow_clients",
        "ledgerflow_month_projects",
        "ledgerflow_files",
      ];
      for (const key of legacyKeys) {
        window.localStorage.removeItem(key);
      }
    } catch {
      // LocalStorage access restricted; fallback to in-memory store
    }
  }

  private loadClients(userId?: string): Client[] {
    const uid = this.resolveUid(userId);
    if (!this.memoryClients.has(uid)) {
      this.memoryClients.set(uid, []);
    }
    if (!isBrowser()) return [...(this.memoryClients.get(uid) || [])];
    try {
      const data = window.localStorage.getItem(getStorageKey(uid, "clients"));
      if (!data) {
        this.saveClients([], uid);
        return [];
      }
      return JSON.parse(data) as Client[];
    } catch {
      return [...(this.memoryClients.get(uid) || [])];
    }
  }

  private saveClients(clients: Client[], userId?: string): void {
    const uid = this.resolveUid(userId);
    this.memoryClients.set(uid, clients);
    if (!isBrowser()) return;
    try {
      window.localStorage.setItem(getStorageKey(uid, "clients"), JSON.stringify(clients));
    } catch {
      // Silently fall back to in-memory
    }
  }

  private loadMonthProjects(userId?: string): MonthProject[] {
    const uid = this.resolveUid(userId);
    if (!this.memoryMonthProjects.has(uid)) {
      this.memoryMonthProjects.set(uid, []);
    }
    if (!isBrowser()) return [...(this.memoryMonthProjects.get(uid) || [])];
    try {
      const data = window.localStorage.getItem(getStorageKey(uid, "projects"));
      if (!data) {
        this.saveMonthProjects([], uid);
        return [];
      }
      return JSON.parse(data) as MonthProject[];
    } catch {
      return [...(this.memoryMonthProjects.get(uid) || [])];
    }
  }

  private saveMonthProjects(projects: MonthProject[], userId?: string): void {
    const uid = this.resolveUid(userId);
    this.memoryMonthProjects.set(uid, projects);
    if (!isBrowser()) return;
    try {
      window.localStorage.setItem(
        getStorageKey(uid, "projects"),
        JSON.stringify(projects)
      );
    } catch {
      // Silently fall back to in-memory
    }
  }

  private loadFiles(userId?: string): FileItem[] {
    const uid = this.resolveUid(userId);
    if (!this.memoryFiles.has(uid)) {
      this.memoryFiles.set(uid, []);
    }
    if (!isBrowser()) return [...(this.memoryFiles.get(uid) || [])];
    try {
      const data = window.localStorage.getItem(getStorageKey(uid, "files"));
      if (!data) {
        this.saveFiles([], uid);
        return [];
      }
      return JSON.parse(data) as FileItem[];
    } catch {
      return [...(this.memoryFiles.get(uid) || [])];
    }
  }

  private saveFiles(files: FileItem[], userId?: string): void {
    const uid = this.resolveUid(userId);
    this.memoryFiles.set(uid, files);
    if (!isBrowser()) return;
    try {
      window.localStorage.setItem(getStorageKey(uid, "files"), JSON.stringify(files));
    } catch {
      // Silently fall back to in-memory
    }
  }

  private loadIssues(userId?: string): ReconciliationIssue[] {
    const uid = this.resolveUid(userId);
    if (!this.memoryIssues.has(uid)) {
      this.memoryIssues.set(uid, []);
    }
    if (!isBrowser()) return [...(this.memoryIssues.get(uid) || [])];
    try {
      const data = window.localStorage.getItem(getStorageKey(uid, "issues"));
      if (!data) {
        this.saveIssues([], uid);
        return [];
      }
      return JSON.parse(data) as ReconciliationIssue[];
    } catch {
      return [...(this.memoryIssues.get(uid) || [])];
    }
  }

  private saveIssues(issues: ReconciliationIssue[], userId?: string): void {
    const uid = this.resolveUid(userId);
    this.memoryIssues.set(uid, issues);
    if (!isBrowser()) return;
    try {
      window.localStorage.setItem(getStorageKey(uid, "issues"), JSON.stringify(issues));
    } catch {
      // Silently fall back to in-memory
    }
  }

  // --- Client Methods ---

  async getClients(userId?: string): Promise<Client[]> {
    await simulateLatency();
    return this.loadClients(userId);
  }

  async getClientById(id: string, userId?: string): Promise<Client | null> {
    await simulateLatency();
    const clients = this.loadClients(userId);
    return clients.find((c) => c.id === id) || null;
  }

  async createClient(input: CreateClientInput, userId?: string): Promise<Client> {
    await simulateLatency();
    const uid = this.resolveUid(userId);
    const clients = this.loadClients(uid);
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
    this.saveClients(clients, uid);
    return newClient;
  }

  async updateClient(id: string, input: UpdateClientInput, userId?: string): Promise<Client> {
    await simulateLatency();
    const uid = this.resolveUid(userId);
    const clients = this.loadClients(uid);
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
    this.saveClients(clients, uid);
    return updated;
  }

  async deleteClient(id: string, userId?: string): Promise<void> {
    await simulateLatency();
    const uid = this.resolveUid(userId);
    // 1. Remove client
    const clients = this.loadClients(uid).filter((c) => c.id !== id);
    this.saveClients(clients, uid);

    // 2. Cascade delete month projects
    const allProjects = this.loadMonthProjects(uid);
    const projectsToDelete = allProjects.filter((p) => p.clientId === id);
    const remainingProjects = allProjects.filter((p) => p.clientId !== id);
    this.saveMonthProjects(remainingProjects, uid);

    // 3. Cascade delete files
    const projectIdsToDelete = new Set(projectsToDelete.map((p) => p.id));
    const remainingFiles = this.loadFiles(uid).filter(
      (f) => f.clientId !== id && !projectIdsToDelete.has(f.monthProjectId)
    );
    this.saveFiles(remainingFiles, uid);

    // 4. Cascade delete issues
    const remainingIssues = this.loadIssues(uid).filter(
      (i) => i.clientId !== id && !projectIdsToDelete.has(i.monthProjectId)
    );
    this.saveIssues(remainingIssues, uid);
  }

  // --- Month Project Methods ---

  async getMonthProjects(clientId?: string, userId?: string): Promise<MonthProject[]> {
    await simulateLatency();
    const uid = this.resolveUid(userId);
    const projects = this.loadMonthProjects(uid);
    const clients = this.loadClients(uid);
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

  async getMonthProjectById(id: string, clientId?: string, userId?: string): Promise<MonthProject | null> {
    await simulateLatency();
    const uid = this.resolveUid(userId);
    const projects = this.loadMonthProjects(uid);
    const p = projects.find((proj) => proj.id === id || proj.periodKey === id) || null;
    if (!p) return null;
    if (clientId && p.clientId !== clientId) return null;
    const clients = this.loadClients(uid);
    const client = clients.find((c) => c.id === p.clientId);
    return {
      ...p,
      clientName: p.clientName || client?.name || "Unknown Client",
      projectTime: p.projectTime || p.periodLabel || `${p.year}-${p.month}`,
      projectType: p.projectType || "Monthly Bookkeeping",
    };
  }

  async createMonthProject(input: CreateMonthProjectInput, userId?: string): Promise<MonthProject> {
    await simulateLatency();
    const uid = this.resolveUid(userId);
    const projects = this.loadMonthProjects(uid);
    const clients = this.loadClients(uid);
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
    this.saveMonthProjects(projects, uid);
    return newProject;
  }

  async updateMonthProjectStatus(
    id: string,
    status: MonthProjectStatus,
    extra?: Partial<UpdateMonthProjectInput>,
    _clientId?: string,
    userId?: string
  ): Promise<MonthProject> {
    await simulateLatency();
    const uid = this.resolveUid(userId);
    const projects = this.loadMonthProjects(uid);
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
    this.saveMonthProjects(projects, uid);
    return updated;
  }

  async deleteMonthProject(id: string, _clientId?: string, userId?: string): Promise<void> {
    await simulateLatency();
    const uid = this.resolveUid(userId);
    const projects = this.loadMonthProjects(uid).filter((p) => p.id !== id);
    this.saveMonthProjects(projects, uid);

    // Cascade delete files belonging to this project
    const remainingFiles = this.loadFiles(uid).filter((f) => f.monthProjectId !== id);
    this.saveFiles(remainingFiles, uid);

    // Cascade delete issues belonging to this project
    const remainingIssues = this.loadIssues(uid).filter((i) => i.monthProjectId !== id);
    this.saveIssues(remainingIssues, uid);
  }

  // --- File Methods ---

  async getFiles(
    clientId: string,
    monthProjectId: string,
    category?: FileCategory,
    userId?: string
  ): Promise<FileItem[]> {
    await simulateLatency();
    const uid = this.resolveUid(userId);
    const files = this.loadFiles(uid);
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
    const uid = this.resolveUid(input.userId);
    const files = this.loadFiles(uid);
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

    const sanitizedName = input.name.replace(/[^a-zA-Z0-9._-]/g, "_");
    const initialStatus = getInitialExtractionStatus(input.name, input.mimeType);

    const newFile: FileItem = {
      id: newId,
      userId: uid,
      clientId: input.clientId,
      monthProjectId: input.monthProjectId,
      name: input.name,
      url: downloadUrl,
      category: input.category || "general",
      sizeBytes: input.sizeBytes,
      mimeType: input.mimeType,
      storagePath:
        input.storagePath ||
        `users/${uid}/projects/${input.monthProjectId}/docs/${newId}_${sanitizedName}`,
      downloadUrl,
      uploadedBy: input.uploadedBy || "Lead CPA",
      uploadedAt: now,
      notes: input.notes,
      extractionStatus: initialStatus,
    };

    files.unshift(newFile);
    this.saveFiles(files, uid);

    // Update parent month project file counts
    const projects = this.loadMonthProjects(uid);
    const pIdx = projects.findIndex((p) => p.id === input.monthProjectId);
    if (pIdx !== -1) {
      const p = projects[pIdx];
      const counts = { ...p.fileCounts };
      const cat = input.category || "general";
      counts[cat] = (counts[cat] || 0) + 1;
      counts.total = (counts.total || 0) + 1;
      projects[pIdx] = { ...p, fileCounts: counts, updatedAt: now };
      this.saveMonthProjects(projects, uid);
    }

    // Phase 11: uploading a KRA workbook to a project whose PDFs are
    // already extracted/validated auto-runs KRA reconciliation.
    if (isKraWorkbookFileName(input.name)) {
      try {
        await this.syncKraAfterValidation(input.clientId, input.monthProjectId, uid);
      } catch {
        // Non-fatal
      }
    }

    return newFile;
  }

  async deleteFile(
    fileId: string,
    _clientId?: string,
    _monthProjectId?: string,
    userId?: string
  ): Promise<void> {
    await simulateLatency();
    const uid = this.resolveUid(userId);
    const files = this.loadFiles(uid);
    const targetFile = files.find((f) => f.id === fileId);
    if (!targetFile) return;

    const remainingFiles = files.filter((f) => f.id !== fileId);
    this.saveFiles(remainingFiles, uid);

    // Decrement parent month project file counts
    const projects = this.loadMonthProjects(uid);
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
      this.saveMonthProjects(projects, uid);
    }

    // Phase 11: removing a PDF or KRA workbook re-runs the full
    // validation + KRA pipeline so duplicate flags and summaries stay fresh.
    try {
      await this.runProjectReconciliation(
        targetFile.clientId,
        targetFile.monthProjectId,
        uid
      );
    } catch {
      // Non-fatal
    }
  }

  private activeProjectLocks = new Set<string>();

  async extractDocument(
    fileId: string,
    clientId: string,
    monthProjectId: string,
    userId?: string
  ): Promise<FileItem> {
    const uid = this.resolveUid(userId);
    const files = this.loadFiles(uid);
    const idx = files.findIndex((f) => f.id === fileId);
    if (idx === -1) {
      throw new Error(`File ${fileId} not found.`);
    }

    const file = files[idx];
    if (!isPdfInvoiceFile(file.name, file.mimeType)) {
      const skipped: FileItem = { ...file, extractionStatus: "skipped" };
      files[idx] = skipped;
      this.saveFiles(files, uid);
      return skipped;
    }

    // Mark extracting
    files[idx] = { ...file, extractionStatus: "extracting" };
    this.saveFiles(files, uid);

    // Realistic sequential delay (~600ms per PDF)
    await new Promise((r) => setTimeout(r, 600));

    const canonical = buildMockETIMSExtraction(file);
    const now = new Date().toISOString();
    const completedFile: FileItem = {
      ...files[idx],
      extractionStatus: "completed",
      extractionData: canonical,
      extractedAt: now,
      extractionError: undefined,
    };

    files[idx] = completedFile;
    this.saveFiles(files, uid);

    // Phase 10: Automatic post-extraction validation
    try {
      const validated = await this.validateDocument(fileId, clientId, monthProjectId, uid);
      return validated;
    } catch {
      return completedFile;
    }
  }

  async validateDocument(
    fileId: string,
    clientId: string,
    monthProjectId: string,
    userId?: string
  ): Promise<FileItem> {
    const uid = this.resolveUid(userId);
    const files = this.loadFiles(uid);
    const idx = files.findIndex((f) => f.id === fileId);
    if (idx === -1) throw new Error(`File ${fileId} not found.`);
    const file = files[idx];
    if (file.extractionStatus !== "completed" || !file.extractionData) {
      // Non-extracted PDFs get skipped validation
      const skipped: FileItem = { ...file, validationStatus: file.validationStatus ?? "skipped" };
      files[idx] = skipped;
      this.saveFiles(files, uid);
      return skipped;
    }
    const client = (await this.getClientById(clientId, uid)) ?? undefined;
    const project = (await this.getMonthProjectById(monthProjectId, clientId, uid)) ?? undefined;
    const result = validateSingleInvoice(file, {
      clientName: client?.name,
      clientPin: undefined,
      project: project as any,
    });
    const updated: FileItem = {
      ...file,
      validationStatus: result.status,
      validationResult: result,
      validatedAt: result.validatedAt,
    };
    files[idx] = updated;
    this.saveFiles(files, uid);

    // Sync grouped validation issues for this project (preserve KRA issues & resolved states)
    try {
      const allProjectFiles = files.filter((f) => f.clientId === clientId && f.monthProjectId === monthProjectId);
      const { summary, updatedFiles } = runInvoiceValidationLoop(allProjectFiles, {
        clientName: client?.name,
        project: project as any,
      });
      // Persist all file validations from loop (includes this file's peers)
      const allFiles = this.loadFiles(uid);
      for (const uf of updatedFiles) {
        const i = allFiles.findIndex((f) => f.id === uf.id);
        if (i !== -1) allFiles[i] = uf;
      }
      this.saveFiles(allFiles, uid);

      const newValidationIssues = mapFailedValidationsToIssues(
        summary.failedInvoices,
        clientId,
        monthProjectId,
        uid
      );
      const existing = this.loadIssues(uid).filter(
        (i) => i.clientId === clientId && i.monthProjectId === monthProjectId
      );
      const preservedStatus = new Map(existing.map((e) => [e.id, e.status]));
      for (const ni of newValidationIssues) {
        const prev = preservedStatus.get(ni.id);
        if (prev === "resolved" || prev === "ignored") ni.status = prev;
      }
      const nonValidation = existing.filter((i) => i.taskType !== "validation");
      const merged = [...newValidationIssues, ...nonValidation];
      // Remove old issues for this project, keep others
      const others = this.loadIssues(uid).filter(
        (i) => !(i.clientId === clientId && i.monthProjectId === monthProjectId)
      );
      this.saveIssues([...merged, ...others], uid);
      // Phase 11: automatically re-run KRA matching right after validation.
      await this.syncKraAfterValidation(clientId, monthProjectId, uid);
    } catch {
      // Non-fatal
    }
    return updated;
  }

  async validateProjectInvoices(
    clientId: string,
    monthProjectId: string,
    onFileUpdated?: (file: FileItem) => void,
    userId?: string
  ): Promise<ProjectValidationSummary> {
    await simulateLatency(20, 80);
    const uid = this.resolveUid(userId);
    const files = this.loadFiles(uid).filter((f) => f.clientId === clientId && f.monthProjectId === monthProjectId);
    const client = (await this.getClientById(clientId, uid)) ?? undefined;
    const project = (await this.getMonthProjectById(monthProjectId, clientId, uid)) ?? undefined;

    const { summary, updatedFiles } = runInvoiceValidationLoop(files, {
      clientName: client?.name,
      project: project as any,
    });
    // Persist all updated files
    const all = this.loadFiles(uid);
    for (const uf of updatedFiles) {
      const i = all.findIndex((f) => f.id === uf.id);
      if (i !== -1) all[i] = uf;
      onFileUpdated?.(uf);
    }
    this.saveFiles(all, uid);

    // Sync validation issues (preserve KRA issues)
    const newValidationIssues = mapFailedValidationsToIssues(
      summary.failedInvoices,
      clientId,
      monthProjectId,
      uid
    );
    const existing = this.loadIssues(uid).filter(
      (i) => i.clientId === clientId && i.monthProjectId === monthProjectId
    );
    const preserved = new Map(existing.map((e) => [e.id, e.status]));
    for (const ni of newValidationIssues) {
      const p = preserved.get(ni.id);
      if (p === "resolved" || p === "ignored") ni.status = p;
    }
    const nonValidation = existing.filter((i) => i.taskType !== "validation");
    const merged = [...newValidationIssues, ...nonValidation];
    const others = this.loadIssues(uid).filter(
      (i) => !(i.clientId === clientId && i.monthProjectId === monthProjectId)
    );
    this.saveIssues([...merged, ...others], uid);

    // Phase 11: automatically re-run KRA matching right after validation.
    try {
      await this.syncKraAfterValidation(clientId, monthProjectId, uid);
    } catch {
      // Non-fatal
    }

    return summary;
  }

  async processProjectDocumentExtractions(
    clientId: string,
    monthProjectId: string,
    onFileUpdated?: (file: FileItem) => void,
    userId?: string
  ): Promise<void> {
    const uid = this.resolveUid(userId);
    const lockKey = `${uid}:${clientId}:${monthProjectId}`;
    if (this.activeProjectLocks.has(lockKey)) {
      return;
    }
    this.activeProjectLocks.add(lockKey);

    try {
      while (true) {
        const files = this.loadFiles(uid).filter(
          (f) => f.clientId === clientId && f.monthProjectId === monthProjectId
        );
        const nextPending = files.find(
          (f) =>
            isPdfInvoiceFile(f.name, f.mimeType) &&
            (f.extractionStatus === "pending" ||
              (!f.extractionStatus && f.mimeType === "application/pdf"))
        );

        if (!nextPending) {
          break;
        }

        try {
          const updated = await this.extractDocument(
            nextPending.id,
            clientId,
            monthProjectId,
            uid
          );
          onFileUpdated?.(updated);
        } catch (err) {
          console.error("Mock extraction error:", err);
        }
      }
    } finally {
      this.activeProjectLocks.delete(lockKey);
    }
  }

  // --- Phase 9 VAT Reconciliation Methods ---

  async getProjectIssues(
    clientId: string,
    monthProjectId: string,
    userId?: string
  ): Promise<ReconciliationIssue[]> {
    await simulateLatency();
    const uid = this.resolveUid(userId);
    const issues = this.loadIssues(uid).filter(
      (i) => i.clientId === clientId && i.monthProjectId === monthProjectId
    );
    return issues;
  }

  async getProjectReconciliationSummary(
    clientId: string,
    monthProjectId: string,
    userId?: string
  ): Promise<KraReconciliationSummary | null> {
    await simulateLatency();
    const uid = this.resolveUid(userId);
    const project = this.loadMonthProjects(uid).find(
      (p) => p.id === monthProjectId && p.clientId === clientId
    );
    return project?.reconciliationSummary ?? null;
  }

  private saveProjectReconciliationSummary(
    monthProjectId: string,
    uid: string,
    summary: KraReconciliationSummary
  ): void {
    const projects = this.loadMonthProjects(uid);
    const idx = projects.findIndex((p) => p.id === monthProjectId);
    if (idx === -1) return;
    projects[idx] = {
      ...projects[idx],
      reconciliationSummary: summary,
      updatedAt: new Date().toISOString(),
    };
    this.saveMonthProjects(projects, uid);
  }

  /**
   * KRA-only sync after validation: rebuilds KRA comparison issues and
   * `reconciliationSummary` from the already-validated file set while
   * preserving existing validation tiles and resolved states.
   */
  private async syncKraAfterValidation(
    clientId: string,
    monthProjectId: string,
    uid: string
  ): Promise<void> {
    const files = this.loadFiles(uid).filter(
      (f) => f.clientId === clientId && f.monthProjectId === monthProjectId
    );
    const excelFiles = files.filter((f) => isKraWorkbookFileName(f.name));
    if (excelFiles.length === 0) return;
    const client = this.loadClients(uid).find((c) => c.id === clientId);
    const kraRecords: NormalizedVatRecord[] = await normalizeKraExcelRecords(
      excelFiles.map((file) => ({ file }))
    );
    const invoiceRecords = normalizeExtractedInvoices(files, {
      clientName: client?.name,
    });
    const partitioned = partitionNormalizedData(invoiceRecords, kraRecords);
    const { summary, comparisonIssues } = runBidirectionalKraReconciliation(
      partitioned,
      { clientId, monthProjectId, userId: uid },
      { hasKraWorkbook: true }
    );
    const existing = this.loadIssues(uid).filter(
      (i) => i.clientId === clientId && i.monthProjectId === monthProjectId
    );
    const statusMap = new Map(existing.map((e) => [e.id, e.status]));
    for (const ni of comparisonIssues) {
      const prev = statusMap.get(ni.id);
      if (prev === "resolved" || prev === "ignored") ni.status = prev;
    }
    const validationIssues = existing.filter((i) => i.taskType === "validation");
    const merged = [...validationIssues, ...comparisonIssues];
    const others = this.loadIssues(uid).filter(
      (i) => !(i.clientId === clientId && i.monthProjectId === monthProjectId)
    );
    this.saveIssues([...merged, ...others], uid);
    this.saveProjectReconciliationSummary(monthProjectId, uid, summary);
  }

  async runProjectReconciliation(
    clientId: string,
    monthProjectId: string,
    userId?: string
  ): Promise<ReconciliationIssue[]> {
    await simulateLatency(100, 250);
    const uid = this.resolveUid(userId);
    const files = await this.getFiles(clientId, monthProjectId, undefined, uid);
    const client = await this.getClientById(clientId, uid);
    const clientName = client?.name;
    const project = await this.getMonthProjectById(monthProjectId, clientId, uid);

    const excelFiles = files.filter((f) => isKraWorkbookFileName(f.name));
    const hasKraWorkbook = excelFiles.length > 0;
    const kraRecords: NormalizedVatRecord[] = hasKraWorkbook
      ? await normalizeKraExcelRecords(excelFiles.map((file) => ({ file })))
      : [];

    const engineResult = runProjectReconciliationEngine({
      files,
      kraRecords,
      clientId,
      monthProjectId,
      userId: uid,
      clientName,
      project: (project ?? undefined) as MonthProject | undefined,
      hasKraWorkbook,
    });

    // Persist per-document validation fields produced by the engine loop.
    const allFiles = this.loadFiles(uid);
    for (const uf of engineResult.updatedFiles) {
      const i = allFiles.findIndex((f) => f.id === uf.id);
      if (i !== -1) allFiles[i] = uf;
    }
    this.saveFiles(allFiles, uid);

    const newIssues = engineResult.issues;

    // Preserve resolved/ignored states where possible (by deterministic id)
    const existingIssues = this.loadIssues(uid).filter(
      (i) => i.clientId === clientId && i.monthProjectId === monthProjectId
    );
    const statusMap = new Map(existingIssues.map((e) => [e.id, e.status]));
    for (const ni of newIssues) {
      const prev = statusMap.get(ni.id);
      if (prev === "resolved" || prev === "ignored") ni.status = prev;
    }

    // Save issues to mock store (replacing previous issues for this project)
    const existing = this.loadIssues(uid).filter(
      (i) => !(i.clientId === clientId && i.monthProjectId === monthProjectId)
    );
    const updated = [...newIssues, ...existing];
    this.saveIssues(updated, uid);
    this.saveProjectReconciliationSummary(
      monthProjectId,
      uid,
      engineResult.reconciliationSummary
    );

    return newIssues;
  }

  async updateIssueStatus(
    clientId: string,
    monthProjectId: string,
    issueId: string,
    status: IssueStatus,
    userId?: string
  ): Promise<ReconciliationIssue> {
    await simulateLatency(30, 80);
    const uid = this.resolveUid(userId);
    const issues = this.loadIssues(uid);
    const idx = issues.findIndex(
      (i) =>
        i.id === issueId &&
        i.clientId === clientId &&
        i.monthProjectId === monthProjectId
    );
    if (idx === -1) {
      throw new Error(`Issue ${issueId} not found.`);
    }

    const updated: ReconciliationIssue = {
      ...issues[idx],
      status,
      updatedAt: new Date().toISOString(),
    };
    issues[idx] = updated;
    this.saveIssues(issues, uid);
    return updated;
  }

  async resetToSeed(userId?: string): Promise<void> {
    await simulateLatency(10, 30);
    const uid = this.resolveUid(userId);
    this.saveClients([...INITIAL_CLIENTS], uid);
    this.saveMonthProjects([...INITIAL_MONTH_PROJECTS], uid);
    this.saveFiles([...INITIAL_FILES], uid);
    this.saveIssues([], uid);
  }
}

export const defaultAccountingService = new MockAccountingService();
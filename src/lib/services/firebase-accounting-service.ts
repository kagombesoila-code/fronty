/* eslint-disable @typescript-eslint/no-explicit-any */
import {
  collection,
  doc,
  getDocs,
  getDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  increment,
  deleteField,
  CollectionReference,
  DocumentData,
} from "firebase/firestore";
import {
  ref,
  uploadBytesResumable,
  getDownloadURL,
  deleteObject,
} from "firebase/storage";
import { db, storage, auth } from "@/lib/firebase";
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
  ProjectPipelineListener,
  ProjectPipelineStage,
  ProjectPipelineState,
  ProjectValidationSummary,
} from "@/types";
import { isPdfInvoiceFile, getInitialExtractionStatus } from "@/lib/utils/file-format";
import { extractPdfWithKaunty } from "./kaunty-extraction-client";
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
import { ProjectPipelineRunner } from "@/lib/pipeline";
import { IAccountingService } from "./accounting-service";

/**
 * Sanitizes a filename to remove directory traversal tokens, spaces, and unsafe characters
 * while preserving extensions (.xlsm, .xlsx, .pdf, .docx, .png, etc.).
 */
export function sanitizeFileName(fileName: string): string {
  const baseName = fileName.replace(/^.*[\\/]/, "");
  return baseName.replace(/[^a-zA-Z0-9._-]/g, "_");
}

/**
 * Resolves standard Firebase Cloud Storage path:
 * users/{userId}/projects/{projectId}/docs/{docId}_{sanitizedFileName}
 */
export function getDocumentStoragePath(
  userId: string,
  projectId: string,
  docId: string,
  fileName: string
): string {
  const sanitized = sanitizeFileName(fileName);
  return `users/${userId}/projects/${projectId}/docs/${docId}_${sanitized}`;
}

export class FirebaseAccountingService implements IAccountingService {
  private activeUserId: string | null = null;
  private cachedInMemoryFiles = new Map<string, File>();
  private cachedWorkbookBuffers = new Map<string, ArrayBuffer>();
  private pipelineRunner = new ProjectPipelineRunner();

  setUserId(userId: string | null): void {
    if (this.activeUserId !== userId) {
      this.activeUserId = userId;
    }
  }

  getUserId(): string | null {
    return this.activeUserId || auth.currentUser?.uid || null;
  }

  private resolveUserId(explicitUserId?: string): string {
    const uid = explicitUserId || this.activeUserId || auth.currentUser?.uid;
    if (!uid) {
      throw new Error(
        "Authentication required: Active user ID is required for user-scoped Firestore and Storage operations."
      );
    }
    return uid;
  }

  // --- Subcollection Reference Helpers ---

  getUserClientsRef(userId: string): CollectionReference<DocumentData> {
    return collection(db, "users", userId, "clients");
  }

  getUserProjectsRef(
    userId: string,
    clientId: string
  ): CollectionReference<DocumentData> {
    return collection(db, "users", userId, "clients", clientId, "projects");
  }

  getUserDocumentsRef(
    userId: string,
    clientId: string,
    projectId: string
  ): CollectionReference<DocumentData> {
    return collection(
      db,
      "users",
      userId,
      "clients",
      clientId,
      "projects",
      projectId,
      "documents"
    );
  }

  getUserIssuesRef(
    userId: string,
    clientId: string,
    projectId: string
  ): CollectionReference<DocumentData> {
    return collection(
      db,
      "users",
      userId,
      "clients",
      clientId,
      "projects",
      projectId,
      "issues"
    );
  }

  // --- Client Methods ---

  async getClients(userId?: string): Promise<Client[]> {
    const uid = this.resolveUserId(userId);
    const clientsRef = this.getUserClientsRef(uid);
    const snapshot = await getDocs(clientsRef);
    const clients = snapshot.docs.map((d) => d.data() as Client);
    return clients.sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }

  async getClientById(id: string, userId?: string): Promise<Client | null> {
    const uid = this.resolveUserId(userId);
    const clientRef = doc(db, "users", uid, "clients", id);
    const snap = await getDoc(clientRef);
    if (snap.exists()) {
      return snap.data() as Client;
    }
    return null;
  }

  async createClient(input: CreateClientInput, userId?: string): Promise<Client> {
    const uid = this.resolveUserId(userId);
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

    const clientRef = doc(db, "users", uid, "clients", newId);
    await setDoc(clientRef, newClient);
    return newClient;
  }

  async updateClient(
    id: string,
    input: UpdateClientInput,
    userId?: string
  ): Promise<Client> {
    const uid = this.resolveUserId(userId);
    const now = new Date().toISOString();
    const clientRef = doc(db, "users", uid, "clients", id);
    const snap = await getDoc(clientRef);
    if (!snap.exists()) {
      throw new Error(`Client not found: ${id}`);
    }
    const existing = snap.data() as Client;
    const updated: Client = {
      ...existing,
      ...input,
      updatedAt: now,
    };
    await updateDoc(clientRef, { ...input, updatedAt: now });
    return updated;
  }

  async deleteClient(id: string, userId?: string): Promise<void> {
    const uid = this.resolveUserId(userId);
    // 1. Query all projects under users/{userId}/clients/{clientId}/projects
    const projectsRef = this.getUserProjectsRef(uid, id);
    const projectSnaps = await getDocs(projectsRef);

    for (const pDoc of projectSnaps.docs) {
      // Query all documents under users/{userId}/clients/{clientId}/projects/{projectId}/documents
      const docsRef = this.getUserDocumentsRef(uid, id, pDoc.id);
      const docSnaps = await getDocs(docsRef);
      for (const fDoc of docSnaps.docs) {
        const fileData = fDoc.data() as FileItem;
        if (fileData.storagePath) {
          deleteObject(ref(storage, fileData.storagePath)).catch(() => {});
        }
        this.cachedInMemoryFiles.delete(fDoc.id);
        this.cachedWorkbookBuffers.delete(fDoc.id);
        await deleteDoc(fDoc.ref);
      }

      // Query all issues under users/{userId}/clients/{clientId}/projects/{projectId}/issues
      const issuesRef = this.getUserIssuesRef(uid, id, pDoc.id);
      const issueSnaps = await getDocs(issuesRef);
      for (const iDoc of issueSnaps.docs) {
        await deleteDoc(iDoc.ref);
      }

      await deleteDoc(pDoc.ref);
    }

    // Delete the client doc
    await deleteDoc(doc(db, "users", uid, "clients", id));
  }

  // --- Month Project Methods ---

  async getMonthProjects(
    clientId?: string,
    userId?: string
  ): Promise<MonthProject[]> {
    const uid = this.resolveUserId(userId);
    if (clientId) {
      const projectsRef = this.getUserProjectsRef(uid, clientId);
      const snap = await getDocs(projectsRef);
      return snap.docs
        .map((d) => d.data() as MonthProject)
        .sort(
          (a, b) =>
            b.year - a.year ||
            b.month - a.month ||
            new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        );
    } else {
      // Retrieve projects across all clients for this user
      const clientsRef = this.getUserClientsRef(uid);
      const clientsSnap = await getDocs(clientsRef);
      const allProjects: MonthProject[] = [];

      await Promise.all(
        clientsSnap.docs.map(async (cDoc) => {
          const projectsRef = this.getUserProjectsRef(uid, cDoc.id);
          const pSnap = await getDocs(projectsRef);
          const clientData = cDoc.data() as Client;
          pSnap.docs.forEach((pDoc) => {
            const pData = pDoc.data() as MonthProject;
            allProjects.push({
              ...pData,
              clientName: pData.clientName || clientData?.name || "Client",
            });
          });
        })
      );

      return allProjects.sort(
        (a, b) =>
          b.year - a.year ||
          b.month - a.month ||
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
    }
  }

  async getMonthProjectById(
    id: string,
    clientId?: string,
    userId?: string
  ): Promise<MonthProject | null> {
    const uid = this.resolveUserId(userId);
    if (clientId) {
      const projectRef = doc(db, "users", uid, "clients", clientId, "projects", id);
      const snap = await getDoc(projectRef);
      if (snap.exists()) {
        return snap.data() as MonthProject;
      }
      return null;
    } else {
      const clients = await this.getClients(uid);
      for (const client of clients) {
        const projectRef = doc(db, "users", uid, "clients", client.id, "projects", id);
        const snap = await getDoc(projectRef);
        if (snap.exists()) {
          return snap.data() as MonthProject;
        }
      }
      return null;
    }
  }

  async createMonthProject(
    input: CreateMonthProjectInput,
    userId?: string
  ): Promise<MonthProject> {
    const uid = this.resolveUserId(userId);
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
      clientName: input.clientName,
      projectTime: input.projectTime || periodLabel,
      projectType: input.projectType || "Tax Filing",
      year,
      month,
      periodLabel,
      periodKey,
      status: input.status || "open",
      targetCloseDate: input.targetCloseDate || now.split("T")[0],
      fileCounts: emptyCounts,
      notes: input.notes || "",
      pipelineStatus: "idle",
      createdAt: now,
      updatedAt: now,
    };

    const projectRef = doc(
      db,
      "users",
      uid,
      "clients",
      input.clientId,
      "projects",
      newId
    );
    await setDoc(projectRef, newProject);
    return newProject;
  }

  async updateMonthProjectStatus(
    id: string,
    status: MonthProjectStatus,
    extra?: Partial<UpdateMonthProjectInput>,
    clientId?: string,
    userId?: string
  ): Promise<MonthProject> {
    const uid = this.resolveUserId(userId);
    const now = new Date().toISOString();
    let resolvedClientId = clientId;
    if (!resolvedClientId) {
      const clients = await this.getClients(uid);
      for (const c of clients) {
        const pRef = doc(db, "users", uid, "clients", c.id, "projects", id);
        const pSnap = await getDoc(pRef);
        if (pSnap.exists()) {
          resolvedClientId = c.id;
          break;
        }
      }
    }

    if (!resolvedClientId) {
      throw new Error(`Project not found: ${id}`);
    }

    const projectRef = doc(
      db,
      "users",
      uid,
      "clients",
      resolvedClientId,
      "projects",
      id
    );
    const snap = await getDoc(projectRef);
    if (!snap.exists()) {
      throw new Error(`Project not found: ${id}`);
    }
    const existing = snap.data() as MonthProject;
    const updated: MonthProject = {
      ...existing,
      status,
      ...extra,
      reconciledAt:
        status === "reconciled" || status === "closed"
          ? existing.reconciledAt || now
          : undefined,
      updatedAt: now,
    };
    await updateDoc(projectRef, {
      status,
      ...extra,
      reconciledAt: updated.reconciledAt || null,
      updatedAt: now,
    });
    return updated;
  }

  async deleteMonthProject(
    id: string,
    clientId?: string,
    userId?: string
  ): Promise<void> {
    const uid = this.resolveUserId(userId);
    let resolvedClientId = clientId;
    if (!resolvedClientId) {
      const clients = await this.getClients(uid);
      for (const c of clients) {
        const pRef = doc(db, "users", uid, "clients", c.id, "projects", id);
        const pSnap = await getDoc(pRef);
        if (pSnap.exists()) {
          resolvedClientId = c.id;
          break;
        }
      }
    }

    if (resolvedClientId) {
      // Query documents under users/{userId}/clients/{clientId}/projects/{projectId}/documents
      const docsRef = this.getUserDocumentsRef(uid, resolvedClientId, id);
      const docSnaps = await getDocs(docsRef);
      for (const fDoc of docSnaps.docs) {
        const fileData = fDoc.data() as FileItem;
        if (fileData.storagePath) {
          deleteObject(ref(storage, fileData.storagePath)).catch(() => {});
        }
        this.cachedInMemoryFiles.delete(fDoc.id);
        this.cachedWorkbookBuffers.delete(fDoc.id);
        await deleteDoc(fDoc.ref);
      }

      // Query issues under users/{userId}/clients/{clientId}/projects/{projectId}/issues
      const issuesRef = this.getUserIssuesRef(uid, resolvedClientId, id);
      const issueSnaps = await getDocs(issuesRef);
      for (const iDoc of issueSnaps.docs) {
        await deleteDoc(iDoc.ref);
      }

      const projectRef = doc(
        db,
        "users",
        uid,
        "clients",
        resolvedClientId,
        "projects",
        id
      );
      await deleteDoc(projectRef);
    }
  }

  // --- Document Methods ---

  async getFiles(
    clientId: string,
    monthProjectId: string,
    category?: FileCategory,
    userId?: string
  ): Promise<FileItem[]> {
    const uid = this.resolveUserId(userId);
    const docsRef = this.getUserDocumentsRef(uid, clientId, monthProjectId);
    const snap = await getDocs(docsRef);
    const files = snap.docs.map((d) => {
      const data = d.data() as FileItem;
      const resolvedUrl = data.url || data.downloadUrl || "#";
      return {
        ...data,
        url: resolvedUrl,
        downloadUrl: data.downloadUrl || resolvedUrl,
      };
    });
    const filtered = category
      ? files.filter((f) => f.category === category)
      : files;
    return filtered.sort(
      (a, b) =>
        new Date(b.uploadedAt).getTime() - new Date(a.uploadedAt).getTime()
    );
  }

  async uploadFile(
    input: UploadFileInput,
    onProgress?: (percentage: number) => void
  ): Promise<FileItem> {
    const uid = this.resolveUserId(input.userId);
    const docId = `doc-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

    // Standardized Storage path: users/{userId}/projects/{projectId}/docs/{docId}_{sanitizedFileName}
    const storagePath =
      input.storagePath ||
      getDocumentStoragePath(uid, input.monthProjectId, docId, input.name);

    let downloadUrl = "#";

    if (input.file) {
      const storageRef = ref(storage, storagePath);
      const uploadTask = uploadBytesResumable(storageRef, input.file, {
        contentType: input.mimeType,
      });

      await new Promise<void>((resolve, reject) => {
        uploadTask.on(
          "state_changed",
          (snapshot) => {
            const pct = Math.round(
              (snapshot.bytesTransferred / snapshot.totalBytes) * 100
            );
            onProgress?.(pct);
          },
          (error) => {
            reject(error);
          },
          async () => {
            downloadUrl = await getDownloadURL(uploadTask.snapshot.ref);
            onProgress?.(100);
            resolve();
          }
        );
      });
    } else {
      onProgress?.(100);
    }

    if (input.file) {
      this.cachedInMemoryFiles.set(docId, input.file);
      if (isKraWorkbookFileName(input.name)) {
        try {
          const buf = await input.file.arrayBuffer();
          this.cachedWorkbookBuffers.set(docId, buf);
        } catch {
          // Non-fatal
        }
      }
      // Clean up cached File instance after 15 minutes to avoid memory leaks
      setTimeout(() => {
        this.cachedInMemoryFiles.delete(docId);
      }, 15 * 60 * 1000);
    }

    const now = new Date().toISOString();
    const initialExtractionStatus = getInitialExtractionStatus(input.name, input.mimeType);

    const newDoc: FileItem = {
      id: docId,
      userId: uid,
      clientId: input.clientId,
      monthProjectId: input.monthProjectId,
      name: input.name,
      url: downloadUrl,
      downloadUrl,
      category: input.category || "general",
      sizeBytes: input.sizeBytes,
      mimeType: input.mimeType,
      storagePath,
      uploadedBy: input.uploadedBy || "Lead CPA",
      uploadedAt: now,
      notes: input.notes || "",
      extractionStatus: initialExtractionStatus,
    };

    // Write document metadata to users/{userId}/clients/{clientId}/projects/{projectId}/documents/{docId}
    const docRef = doc(
      db,
      "users",
      uid,
      "clients",
      input.clientId,
      "projects",
      input.monthProjectId,
      "documents",
      docId
    );

    // Increment file counts on parent project
    const projectRef = doc(
      db,
      "users",
      uid,
      "clients",
      input.clientId,
      "projects",
      input.monthProjectId
    );

    await Promise.all([
      setDoc(docRef, newDoc),
      updateDoc(projectRef, {
        [`fileCounts.${input.category || "general"}`]: increment(1),
        "fileCounts.total": increment(1),
        updatedAt: now,
      }).catch(() => {}),
    ]);

    // Phase 11 & 12: uploading a KRA workbook to a project whose PDFs are
    // already extracted/validated auto-runs KRA reconciliation in the background.
    if (isKraWorkbookFileName(input.name)) {
      try {
        await this.syncKraAfterValidation(input.clientId, input.monthProjectId, uid);
      } catch {
        // Non-fatal
      }
    }

    return newDoc;
  }

  async deleteFile(
    fileId: string,
    clientId?: string,
    monthProjectId?: string,
    userId?: string
  ): Promise<void> {
    const uid = this.resolveUserId(userId);
    let targetFile: FileItem | null = null;
    let targetDocRef = null;
    let resolvedClientId = clientId;
    let resolvedProjectId = monthProjectId;

    if (resolvedClientId && resolvedProjectId) {
      const fileRef = doc(
        db,
        "users",
        uid,
        "clients",
        resolvedClientId,
        "projects",
        resolvedProjectId,
        "documents",
        fileId
      );
      const snap = await getDoc(fileRef);
      if (snap.exists()) {
        targetFile = snap.data() as FileItem;
        targetDocRef = fileRef;
      }
    }

    if (!targetFile) {
      const clients = await this.getClients(uid);
      searchLoop: for (const c of clients) {
        const projectsRef = this.getUserProjectsRef(uid, c.id);
        const pSnaps = await getDocs(projectsRef);
        for (const p of pSnaps.docs) {
          const fRef = doc(
            db,
            "users",
            uid,
            "clients",
            c.id,
            "projects",
            p.id,
            "documents",
            fileId
          );
          const fSnap = await getDoc(fRef);
          if (fSnap.exists()) {
            targetFile = fSnap.data() as FileItem;
            targetDocRef = fRef;
            resolvedClientId = c.id;
            resolvedProjectId = p.id;
            break searchLoop;
          }
        }
      }
    }

    this.cachedInMemoryFiles.delete(fileId);
    this.cachedWorkbookBuffers.delete(fileId);

    if (targetFile && targetDocRef) {
      if (targetFile.storagePath) {
        await deleteObject(ref(storage, targetFile.storagePath)).catch(() => {});
      }
      await deleteDoc(targetDocRef);

      if (resolvedClientId && resolvedProjectId) {
        const projectRef = doc(
          db,
          "users",
          uid,
          "clients",
          resolvedClientId,
          "projects",
          resolvedProjectId
        );
        await updateDoc(projectRef, {
          [`fileCounts.${targetFile.category || "general"}`]: increment(-1),
          "fileCounts.total": increment(-1),
          updatedAt: new Date().toISOString(),
        }).catch(() => {});
      }
    }

    // Phase 11 & 12: removing a PDF or KRA workbook re-runs the full
    // validation + KRA pipeline so duplicate flags and summaries stay fresh.
    if (resolvedClientId && resolvedProjectId) {
      try {
        await this.runProjectReconciliation(resolvedClientId, resolvedProjectId, uid);
      } catch {
        // Non-fatal
      }
    }
  }

  // --- Phase 8 & 12 Extraction & Resilient Background Pipeline Methods ---

  subscribeProjectPipeline(
    clientId: string,
    monthProjectId: string,
    listener: ProjectPipelineListener,
    userId?: string
  ): () => void {
    const uid = this.resolveUserId(userId);
    return this.pipelineRunner.subscribe(uid, clientId, monthProjectId, listener);
  }

  getProjectPipelineState(
    clientId: string,
    monthProjectId: string,
    userId?: string
  ): ProjectPipelineState {
    const uid = this.resolveUserId(userId);
    return this.pipelineRunner.getState(uid, clientId, monthProjectId);
  }

  private async persistProjectPipelineStage(
    clientId: string,
    monthProjectId: string,
    uid: string,
    stage: ProjectPipelineStage
  ): Promise<void> {
    try {
      const projectRef = doc(
        db,
        "users",
        uid,
        "clients",
        clientId,
        "projects",
        monthProjectId
      );
      await updateDoc(projectRef, {
        pipelineStatus: stage,
        updatedAt: new Date().toISOString(),
      });
    } catch {
      // Best-effort status checkpoint
    }
  }

  /**
   * Extracts a single PDF document via Kaunty API and runs per-file validation
   * without triggering an O(N^2) project-wide reconciliation loop per file.
   * Includes automatic retry (up to 2 retries) for transient Kaunty 5xx / timeout failures
   * before marking the document as failed, so a single flaky request no longer
   * leaves a project stuck at e.g. 14/15 extracted.
   */
  private async extractSingleFileStep(
    fileData: FileItem,
    clientId: string,
    monthProjectId: string,
    uid: string
  ): Promise<FileItem> {
    const fileRef = doc(
      db,
      "users",
      uid,
      "clients",
      clientId,
      "projects",
      monthProjectId,
      "documents",
      fileData.id
    );

    if (!isPdfInvoiceFile(fileData.name, fileData.mimeType)) {
      if (fileData.extractionStatus !== "skipped") {
        await updateDoc(fileRef, { extractionStatus: "skipped" }).catch(() => {});
      }
      return { ...fileData, extractionStatus: "skipped" };
    }

    let lastErrorMessage = "Extraction failed";
    const maxAttempts = 3;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      const startedAt = new Date().toISOString();
      await updateDoc(fileRef, {
        extractionStatus: "extracting",
        extractionStartedAt: startedAt,
        extractionError: deleteField(),
      }).catch(() => {});

      const inMemoryFile = this.cachedInMemoryFiles.get(fileData.id);
      // Only consume in-memory file on final attempt; keep for retry if transient failure
      if (attempt === maxAttempts) {
        this.cachedInMemoryFiles.delete(fileData.id);
      }

      try {
        const canonical = await extractPdfWithKaunty({
          file: inMemoryFile,
          fileUrl: fileData.downloadUrl || fileData.url,
          fileName: fileData.name,
          mimeType: fileData.mimeType,
        });

        const now = new Date().toISOString();
        await updateDoc(fileRef, {
          extractionStatus: "completed",
          extractionData: canonical,
          extractedAt: now,
          extractionError: deleteField(),
          validationStatus: "validating",
          validationStartedAt: now,
        }).catch(() => {});

        const extractedFile: FileItem = {
          ...fileData,
          extractionStatus: "completed",
          extractionStartedAt: startedAt,
          extractionData: canonical,
          extractedAt: now,
          validationStatus: "validating",
          validationStartedAt: now,
        };
        delete extractedFile.extractionError;

        // Immediately validate the single extracted file so its status is checkpointed
        try {
          const [client, project] = await Promise.all([
            this.getClientById(clientId, uid).catch(() => null),
            this.getMonthProjectById(monthProjectId, clientId, uid).catch(() => null),
          ]);
          const result = validateSingleInvoice(extractedFile, {
            clientName: client?.name,
            project: project as any,
          });
          await updateDoc(fileRef, {
            validationStatus: result.status,
            validationResult: result,
            validatedAt: result.validatedAt,
          }).catch(() => {});
          return {
            ...extractedFile,
            validationStatus: result.status,
            validationResult: result,
            validatedAt: result.validatedAt,
          };
        } catch {
          return extractedFile;
        }
      } catch (err) {
        lastErrorMessage =
          err instanceof Error ? err.message : "Extraction failed";

        // If this was the last attempt, persist failure
        if (attempt === maxAttempts) {
          await updateDoc(fileRef, {
            extractionStatus: "failed",
            extractionError: lastErrorMessage,
          }).catch(() => {});
          return {
            ...fileData,
            extractionStatus: "failed",
            extractionStartedAt: startedAt,
            extractionError: lastErrorMessage,
          };
        }

        // Otherwise pause and retry in next iteration (backoff handled inside extractPdfWithKaunty too,
        // but we add a short delay here to let Kaunty recover for 5xx/timeout)
        await new Promise((r) => setTimeout(r, 1500 * attempt));
        continue;
      }
    }

    // Fallback (unreachable)
    await updateDoc(fileRef, {
      extractionStatus: "failed",
      extractionError: lastErrorMessage,
    }).catch(() => {});
    return {
      ...fileData,
      extractionStatus: "failed",
      extractionError: lastErrorMessage,
    };
  }

  async extractDocument(
    fileId: string,
    clientId: string,
    monthProjectId: string,
    userId?: string
  ): Promise<FileItem> {
    const uid = this.resolveUserId(userId);
    const fileRef = doc(
      db,
      "users",
      uid,
      "clients",
      clientId,
      "projects",
      monthProjectId,
      "documents",
      fileId
    );

    const snap = await getDoc(fileRef);
    if (!snap.exists()) {
      throw new Error(`Document not found: ${fileId}`);
    }

    const fileData = snap.data() as FileItem;
    const updated = await this.extractSingleFileStep(
      fileData,
      clientId,
      monthProjectId,
      uid
    );

    // Sync project-level validation & KRA reconciliation
    try {
      await this.validateProjectInvoices(clientId, monthProjectId, undefined, uid);
    } catch {
      // Non-fatal
    }

    return updated;
  }

  async processProjectDocumentExtractions(
    clientId: string,
    monthProjectId: string,
    onFileUpdated?: (file: FileItem) => void,
    userId?: string
  ): Promise<void> {
    const uid = this.resolveUserId(userId);

    await this.pipelineRunner.ensureRunning(
      {
        clientId,
        monthProjectId,
        userId: uid,
        fetchFiles: () => this.getFiles(clientId, monthProjectId, undefined, uid),
        fetchProject: () =>
          this.getMonthProjectById(monthProjectId, clientId, uid),
        extractSingleFile: (file) =>
          this.extractSingleFileStep(file, clientId, monthProjectId, uid),
        validateProjectFiles: (onUpdated) =>
          this.validateProjectFilesInternal(
            clientId,
            monthProjectId,
            uid,
            onUpdated
          ),
        reconcileProject: () =>
          this.reconcileProjectInternal(clientId, monthProjectId, uid),
        persistProjectStage: (stage) =>
          this.persistProjectPipelineStage(clientId, monthProjectId, uid, stage),
      },
      onFileUpdated
    );
  }

  // --- Phase 10 Invoice Validation Engine Methods ---

  private async validateProjectFilesInternal(
    clientId: string,
    monthProjectId: string,
    uid: string,
    onFileUpdated?: (file: FileItem) => void
  ): Promise<{
    summary: ProjectValidationSummary;
    updatedFiles: FileItem[];
    issues: ReconciliationIssue[];
  }> {
    const [files, client, project] = await Promise.all([
      this.getFiles(clientId, monthProjectId, undefined, uid),
      this.getClientById(clientId, uid).catch(() => null),
      this.getMonthProjectById(monthProjectId, clientId, uid).catch(() => null),
    ]);

    const { summary, updatedFiles } = runInvoiceValidationLoop(files, {
      clientName: client?.name,
      project: project as any,
    });

    const docsRef = this.getUserDocumentsRef(uid, clientId, monthProjectId);
    for (const uf of updatedFiles) {
      const refDoc = doc(docsRef, uf.id);
      await updateDoc(refDoc, {
        validationStatus: uf.validationStatus,
        validationResult: uf.validationResult,
        validatedAt: uf.validatedAt,
      }).catch(() => {});
      onFileUpdated?.(uf);
    }

    const newValidationIssues = mapFailedValidationsToIssues(
      summary.failedInvoices,
      clientId,
      monthProjectId,
      uid
    );
    const issuesRef = this.getUserIssuesRef(uid, clientId, monthProjectId);
    const existingSnaps = await getDocs(issuesRef);
    const existingIssues = existingSnaps.docs.map(
      (d) => d.data() as ReconciliationIssue
    );
    const statusMap = new Map(existingIssues.map((e) => [e.id, e.status]));
    for (const ni of newValidationIssues) {
      const p = statusMap.get(ni.id);
      if (p === "resolved" || p === "ignored") ni.status = p;
    }
    for (const d of existingSnaps.docs) {
      const data = d.data() as ReconciliationIssue;
      if (data.taskType === "validation") {
        await deleteDoc(d.ref).catch(() => {});
      }
    }
    for (const ni of newValidationIssues) {
      const refDoc = doc(issuesRef, ni.id);
      await setDoc(refDoc, ni).catch(() => {});
    }

    const preservedComparisonIssues = existingIssues.filter(
      (i) => i.taskType !== "validation"
    );

    return {
      summary,
      updatedFiles,
      issues: [...newValidationIssues, ...preservedComparisonIssues],
    };
  }

  async validateDocument(
    fileId: string,
    clientId: string,
    monthProjectId: string,
    userId?: string
  ): Promise<FileItem> {
    const uid = this.resolveUserId(userId);
    const fileRef = doc(
      db,
      "users",
      uid,
      "clients",
      clientId,
      "projects",
      monthProjectId,
      "documents",
      fileId
    );
    const snap = await getDoc(fileRef);
    if (!snap.exists()) {
      throw new Error(`Document not found: ${fileId}`);
    }
    const fileData = snap.data() as FileItem;
    if (fileData.extractionStatus !== "completed" || !fileData.extractionData) {
      const skipped: FileItem = {
        ...fileData,
        validationStatus: fileData.validationStatus ?? "skipped",
      };
      await updateDoc(fileRef, { validationStatus: skipped.validationStatus }).catch(
        () => {}
      );
      return skipped;
    }

    const client = await this.getClientById(clientId, uid).catch(() => null);
    const project = await this.getMonthProjectById(
      monthProjectId,
      clientId,
      uid
    ).catch(() => null);
    const result = validateSingleInvoice(fileData, {
      clientName: client?.name,
      project: project as any,
    });

    const updated: FileItem = {
      ...fileData,
      validationStatus: result.status,
      validationResult: result,
      validatedAt: result.validatedAt,
    };

    await updateDoc(fileRef, {
      validationStatus: result.status,
      validationResult: result,
      validatedAt: result.validatedAt,
    }).catch(() => {});

    try {
      await this.validateProjectFilesInternal(clientId, monthProjectId, uid);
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
    const uid = this.resolveUserId(userId);
    const { summary } = await this.validateProjectFilesInternal(
      clientId,
      monthProjectId,
      uid,
      onFileUpdated
    );

    try {
      await this.syncKraAfterValidation(clientId, monthProjectId, uid);
    } catch {
      // Non-fatal
    }

    return summary;
  }

  // --- Phase 11 & 12 KRA Reconciliation Summary & Durable Workbook Loading ---

  async getProjectReconciliationSummary(
    clientId: string,
    monthProjectId: string,
    userId?: string
  ): Promise<KraReconciliationSummary | null> {
    const uid = this.resolveUserId(userId);
    const project = await this.getMonthProjectById(monthProjectId, clientId, uid);
    return project?.reconciliationSummary ?? null;
  }

  private async saveProjectReconciliationSummary(
    clientId: string,
    monthProjectId: string,
    uid: string,
    summary: KraReconciliationSummary
  ): Promise<void> {
    try {
      const projectRef = doc(
        db,
        "users",
        uid,
        "clients",
        clientId,
        "projects",
        monthProjectId
      );
      await updateDoc(projectRef, {
        reconciliationSummary: summary,
        lastReconciledAt: summary.reconciledAt,
        updatedAt: new Date().toISOString(),
      });
    } catch {
      // Best-effort persistence
    }
  }

  private async buildKraSources(
    excelFiles: FileItem[]
  ): Promise<Array<{ file: FileItem; buffer?: ArrayBuffer }>> {
    const sources: Array<{ file: FileItem; buffer?: ArrayBuffer }> = [];
    for (const f of excelFiles) {
      let buffer: ArrayBuffer | undefined = this.cachedWorkbookBuffers.get(f.id);

      if (!buffer && this.cachedInMemoryFiles.has(f.id)) {
        const cachedFile = this.cachedInMemoryFiles.get(f.id);
        buffer = await cachedFile?.arrayBuffer();
        if (buffer) {
          this.cachedWorkbookBuffers.set(f.id, buffer);
        }
      }

      if (!buffer) {
        const remoteUrl =
          f.downloadUrl && f.downloadUrl !== "#"
            ? f.downloadUrl
            : f.url && f.url !== "#"
            ? f.url
            : null;
        if (remoteUrl) {
          try {
            const res = await fetch(remoteUrl);
            if (res.ok) {
              buffer = await res.arrayBuffer();
              if (buffer && buffer.byteLength > 0) {
                this.cachedWorkbookBuffers.set(f.id, buffer);
              }
            }
          } catch {
            // Fall through; parseKraWorkbookFile will also attempt remoteUrl
          }
        }
      }

      sources.push({ file: f, buffer });
    }
    return sources;
  }

  /**
   * KRA-only sync after validation: rebuilds KRA comparison issues and
   * `reconciliationSummary` while preserving validation tiles and resolved
   * states.
   */
  private async syncKraAfterValidation(
    clientId: string,
    monthProjectId: string,
    uid: string
  ): Promise<{
    issues: ReconciliationIssue[];
    reconciliationSummary: KraReconciliationSummary;
  }> {
    const files = await this.getFiles(clientId, monthProjectId, undefined, uid);
    const excelFiles = files.filter((f) => isKraWorkbookFileName(f.name));
    const hasKraWorkbook = excelFiles.length > 0;
    const client = await this.getClientById(clientId, uid).catch(() => null);
    const kraRecords: NormalizedVatRecord[] = hasKraWorkbook
      ? await normalizeKraExcelRecords(await this.buildKraSources(excelFiles))
      : [];
    const invoiceRecords = normalizeExtractedInvoices(files, {
      clientName: client?.name,
    });
    const partitioned = partitionNormalizedData(invoiceRecords, kraRecords);
    const { summary, comparisonIssues } = runBidirectionalKraReconciliation(
      partitioned,
      { clientId, monthProjectId, userId: uid },
      { hasKraWorkbook }
    );
    const issuesRef = this.getUserIssuesRef(uid, clientId, monthProjectId);
    const existingSnaps = await getDocs(issuesRef);
    const existingIssues = existingSnaps.docs.map(
      (d) => d.data() as ReconciliationIssue
    );
    const statusMap = new Map(existingIssues.map((e) => [e.id, e.status]));
    for (const ni of comparisonIssues) {
      const prev = statusMap.get(ni.id);
      if (prev === "resolved" || prev === "ignored") ni.status = prev;
    }
    // Replace only KRA comparison issues; validation tiles stay untouched.
    for (const d of existingSnaps.docs) {
      const data = d.data() as ReconciliationIssue;
      if (data.taskType !== "validation") {
        await deleteDoc(d.ref).catch(() => {});
      }
    }
    for (const issue of comparisonIssues) {
      const issueDocRef = doc(issuesRef, issue.id);
      await setDoc(issueDocRef, issue).catch(() => {});
    }
    await this.saveProjectReconciliationSummary(
      clientId,
      monthProjectId,
      uid,
      summary
    );

    const validationIssues = existingIssues.filter(
      (i) => i.taskType === "validation"
    );
    return {
      issues: [...validationIssues, ...comparisonIssues],
      reconciliationSummary: summary,
    };
  }

  private async reconcileProjectInternal(
    clientId: string,
    monthProjectId: string,
    uid: string
  ): Promise<{
    issues: ReconciliationIssue[];
    reconciliationSummary: KraReconciliationSummary;
    validationSummary: ProjectValidationSummary;
  }> {
    const files = await this.getFiles(clientId, monthProjectId, undefined, uid);
    const client = await this.getClientById(clientId, uid).catch(() => null);
    const clientName = client?.name;
    const project = await this.getMonthProjectById(
      monthProjectId,
      clientId,
      uid
    ).catch(() => null);

    const excelFiles = files.filter((f) => isKraWorkbookFileName(f.name));
    const hasKraWorkbook = excelFiles.length > 0;
    const kraRecords: NormalizedVatRecord[] = hasKraWorkbook
      ? await normalizeKraExcelRecords(await this.buildKraSources(excelFiles))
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
    const docsRef = this.getUserDocumentsRef(uid, clientId, monthProjectId);
    for (const uf of engineResult.updatedFiles) {
      const refDoc = doc(docsRef, uf.id);
      await updateDoc(refDoc, {
        validationStatus: uf.validationStatus,
        validationResult: uf.validationResult,
        validatedAt: uf.validatedAt,
      }).catch(() => {});
    }

    const newIssues = engineResult.issues;

    // Preserve resolved states
    const issuesRef = this.getUserIssuesRef(uid, clientId, monthProjectId);
    const existingSnaps = await getDocs(issuesRef);
    const statusMap = new Map(
      existingSnaps.docs.map((d) => {
        const data = d.data() as ReconciliationIssue;
        return [data.id, data.status] as const;
      })
    );
    for (const ni of newIssues) {
      const prev = statusMap.get(ni.id);
      if (prev === "resolved" || prev === "ignored") ni.status = prev;
    }

    // Replace existing issues in Firestore
    for (const docSnap of existingSnaps.docs) {
      await deleteDoc(docSnap.ref);
    }

    for (const issue of newIssues) {
      const issueDocRef = doc(issuesRef, issue.id);
      await setDoc(issueDocRef, issue);
    }

    await this.saveProjectReconciliationSummary(
      clientId,
      monthProjectId,
      uid,
      engineResult.reconciliationSummary
    );

    return {
      issues: newIssues,
      reconciliationSummary: engineResult.reconciliationSummary,
      validationSummary: engineResult.validationSummary,
    };
  }

  // --- Phase 9 VAT Reconciliation Methods ---

  async getProjectIssues(
    clientId: string,
    monthProjectId: string,
    userId?: string
  ): Promise<ReconciliationIssue[]> {
    const uid = this.resolveUserId(userId);
    const issuesRef = this.getUserIssuesRef(uid, clientId, monthProjectId);
    const snapshot = await getDocs(issuesRef);
    const issues = snapshot.docs.map((d) => d.data() as ReconciliationIssue);
    return issues.sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }

  async runProjectReconciliation(
    clientId: string,
    monthProjectId: string,
    userId?: string
  ): Promise<ReconciliationIssue[]> {
    const uid = this.resolveUserId(userId);
    const { issues } = await this.reconcileProjectInternal(
      clientId,
      monthProjectId,
      uid
    );
    return issues;
  }

  async updateIssueStatus(
    clientId: string,
    monthProjectId: string,
    issueId: string,
    status: IssueStatus,
    userId?: string
  ): Promise<ReconciliationIssue> {
    const uid = this.resolveUserId(userId);
    const issueRef = doc(
      db,
      "users",
      uid,
      "clients",
      clientId,
      "projects",
      monthProjectId,
      "issues",
      issueId
    );
    const now = new Date().toISOString();
    await updateDoc(issueRef, {
      status,
      updatedAt: now,
    });

    const snap = await getDoc(issueRef);
    return snap.data() as ReconciliationIssue;
  }
}

export const firebaseAccountingService = new FirebaseAccountingService();

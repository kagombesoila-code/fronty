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
import { IAccountingService } from "./accounting-service";
import { MockAccountingService } from "./mock-accounting-service";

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
  private fallbackService = new MockAccountingService();
  private activeUserId: string | null = null;
  private cachedInMemoryFiles = new Map<string, File>();
  private activeProjectLocks = new Set<string>();

  setUserId(userId: string | null): void {
    if (this.activeUserId !== userId) {
      this.activeUserId = userId;
      this.fallbackService.setUserId(userId);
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
    try {
      const clientsRef = this.getUserClientsRef(uid);
      const snapshot = await getDocs(clientsRef);
      const clients = snapshot.docs.map((d) => d.data() as Client);
      return clients.sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
    } catch {
      return this.fallbackService.getClients(uid);
    }
  }

  async getClientById(id: string, userId?: string): Promise<Client | null> {
    const uid = this.resolveUserId(userId);
    try {
      const clientRef = doc(db, "users", uid, "clients", id);
      const snap = await getDoc(clientRef);
      if (snap.exists()) {
        return snap.data() as Client;
      }
      return null;
    } catch {
      return this.fallbackService.getClientById(id, uid);
    }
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

    try {
      const clientRef = doc(db, "users", uid, "clients", newId);
      await setDoc(clientRef, newClient);
      await this.fallbackService
        .createClient({ ...input, name: input.name } as CreateClientInput, uid)
        .catch(() => {});
      return newClient;
    } catch {
      return this.fallbackService.createClient(input, uid);
    }
  }

  async updateClient(
    id: string,
    input: UpdateClientInput,
    userId?: string
  ): Promise<Client> {
    const uid = this.resolveUserId(userId);
    const now = new Date().toISOString();
    try {
      const clientRef = doc(db, "users", uid, "clients", id);
      const snap = await getDoc(clientRef);
      if (!snap.exists()) {
        return this.fallbackService.updateClient(id, input, uid);
      }
      const existing = snap.data() as Client;
      const updated: Client = {
        ...existing,
        ...input,
        updatedAt: now,
      };
      await updateDoc(clientRef, { ...input, updatedAt: now });
      await this.fallbackService.updateClient(id, input, uid).catch(() => {});
      return updated;
    } catch {
      return this.fallbackService.updateClient(id, input, uid);
    }
  }

  async deleteClient(id: string, userId?: string): Promise<void> {
    const uid = this.resolveUserId(userId);
    try {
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
      await this.fallbackService.deleteClient(id, uid).catch(() => {});
    } catch {
      await this.fallbackService.deleteClient(id, uid);
    }
  }

  // --- Month Project Methods ---

  async getMonthProjects(
    clientId?: string,
    userId?: string
  ): Promise<MonthProject[]> {
    const uid = this.resolveUserId(userId);
    try {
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
    } catch {
      return this.fallbackService.getMonthProjects(clientId, uid);
    }
  }

  async getMonthProjectById(
    id: string,
    clientId?: string,
    userId?: string
  ): Promise<MonthProject | null> {
    const uid = this.resolveUserId(userId);
    try {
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
    } catch {
      return this.fallbackService.getMonthProjectById(id, clientId, uid);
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
      createdAt: now,
      updatedAt: now,
    };

    try {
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
      await this.fallbackService.createMonthProject(input, uid).catch(() => {});
      return newProject;
    } catch {
      return this.fallbackService.createMonthProject(input, uid);
    }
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
    try {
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
        if (snap.exists()) {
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
          await this.fallbackService
            .updateMonthProjectStatus(id, status, extra, resolvedClientId, uid)
            .catch(() => {});
          return updated;
        }
      }
      return this.fallbackService.updateMonthProjectStatus(id, status, extra, resolvedClientId, uid);
    } catch {
      return this.fallbackService.updateMonthProjectStatus(id, status, extra, clientId, uid);
    }
  }

  async deleteMonthProject(
    id: string,
    clientId?: string,
    userId?: string
  ): Promise<void> {
    const uid = this.resolveUserId(userId);
    try {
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
      await this.fallbackService.deleteMonthProject(id, resolvedClientId, uid).catch(() => {});
    } catch {
      await this.fallbackService.deleteMonthProject(id, clientId, uid);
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
    try {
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
    } catch {
      return this.fallbackService.getFiles(clientId, monthProjectId, category, uid);
    }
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

    try {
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
        // Clean up cached File instance after 10 minutes to avoid memory leaks
        setTimeout(() => {
          this.cachedInMemoryFiles.delete(docId);
        }, 10 * 60 * 1000);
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

      void this.fallbackService
        .uploadFile({ ...input, userId: uid })
        .catch(() => {});

      // Phase 11: uploading a KRA workbook to a project whose PDFs are
      // already extracted/validated auto-runs KRA reconciliation.
      if (isKraWorkbookFileName(input.name)) {
        try {
          await this.syncKraAfterValidation(input.clientId, input.monthProjectId, uid);
        } catch {
          // Non-fatal
        }
      }

      return newDoc;
    } catch (uploadError) {
      console.warn("Firebase upload error, falling back to local service:", uploadError);
      return this.fallbackService.uploadFile({ ...input, userId: uid }, onProgress);
    }
  }

  async deleteFile(
    fileId: string,
    clientId?: string,
    monthProjectId?: string,
    userId?: string
  ): Promise<void> {
    const uid = this.resolveUserId(userId);
    try {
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

      await this.fallbackService.deleteFile(fileId, resolvedClientId, resolvedProjectId, uid).catch(() => {});

      // Phase 11: removing a PDF or KRA workbook re-runs the full
      // validation + KRA pipeline so duplicate flags and summaries stay fresh.
      if (resolvedClientId && resolvedProjectId) {
        try {
          await this.runProjectReconciliation(resolvedClientId, resolvedProjectId, uid);
        } catch {
          // Non-fatal
        }
      }
    } catch {
      await this.fallbackService.deleteFile(fileId, clientId, monthProjectId, uid);
    }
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
      return this.fallbackService.extractDocument(fileId, clientId, monthProjectId, uid);
    }

    const fileData = snap.data() as FileItem;

    if (!isPdfInvoiceFile(fileData.name, fileData.mimeType)) {
      if (fileData.extractionStatus !== "skipped") {
        await updateDoc(fileRef, { extractionStatus: "skipped" }).catch(() => {});
      }
      return { ...fileData, extractionStatus: "skipped" };
    }

    // Set status to extracting
    await updateDoc(fileRef, { extractionStatus: "extracting" });

    const inMemoryFile = this.cachedInMemoryFiles.get(fileId);
    this.cachedInMemoryFiles.delete(fileId);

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
      });

      const updated: FileItem = {
        ...fileData,
        extractionStatus: "completed",
        extractionData: canonical,
        extractedAt: now,
      };
      delete updated.extractionError;

      void this.fallbackService
        .extractDocument(fileId, clientId, monthProjectId, uid)
        .catch(() => {});

      // Phase 10: Automatic post-extraction validation
      try {
        const validated = await this.validateDocument(fileId, clientId, monthProjectId, uid);
        return validated;
      } catch {
        return updated;
      }
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : "Extraction failed";
      await updateDoc(fileRef, {
        extractionStatus: "failed",
        extractionError: errMsg,
      });
      return {
        ...fileData,
        extractionStatus: "failed",
        extractionError: errMsg,
      };
    }
  }

  async processProjectDocumentExtractions(
    clientId: string,
    monthProjectId: string,
    onFileUpdated?: (file: FileItem) => void,
    userId?: string
  ): Promise<void> {
    const uid = this.resolveUserId(userId);
    const lockKey = `${uid}:${clientId}:${monthProjectId}`;

    if (this.activeProjectLocks.has(lockKey)) {
      return;
    }

    this.activeProjectLocks.add(lockKey);

    try {
      // Loop sequentially until all pending PDFs are extracted
      while (true) {
        const files = await this.getFiles(clientId, monthProjectId, undefined, uid);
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
        } catch (extractionError) {
          console.error("Sequential extraction error for document:", nextPending.id, extractionError);
        }
      }
    } finally {
      this.activeProjectLocks.delete(lockKey);
    }
  }

  // --- Phase 10 Invoice Validation Engine Methods ---

  async validateDocument(
    fileId: string,
    clientId: string,
    monthProjectId: string,
    userId?: string
  ): Promise<FileItem> {
    const uid = this.resolveUserId(userId);
    const fileRef = doc(db, "users", uid, "clients", clientId, "projects", monthProjectId, "documents", fileId);
    const snap = await getDoc(fileRef);
    if (!snap.exists()) {
      return this.fallbackService.validateDocument(fileId, clientId, monthProjectId, uid);
    }
    const fileData = snap.data() as FileItem;
    if (fileData.extractionStatus !== "completed" || !fileData.extractionData) {
      const skipped: FileItem = { ...fileData, validationStatus: fileData.validationStatus ?? "skipped" };
      await updateDoc(fileRef, { validationStatus: skipped.validationStatus }).catch(() => {});
      return skipped;
    }

    const client = await this.getClientById(clientId, uid).catch(() => null);
    const project = await this.getMonthProjectById(monthProjectId, clientId, uid).catch(() => null);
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

    // Sync validation issues for project (preserve KRA issues & resolved states)
    try {
      const allFiles = await this.getFiles(clientId, monthProjectId, undefined, uid);
      const { summary, updatedFiles } = runInvoiceValidationLoop(allFiles, {
        clientName: client?.name,
        project: project as any,
      });
      // Persist all file validations
      const docsRef = this.getUserDocumentsRef(uid, clientId, monthProjectId);
      for (const uf of updatedFiles) {
        const ref = doc(docsRef, uf.id);
        await updateDoc(ref, {
          validationStatus: uf.validationStatus,
          validationResult: uf.validationResult,
          validatedAt: uf.validatedAt,
        }).catch(() => {});
      }

      const newValidationIssues = mapFailedValidationsToIssues(summary.failedInvoices, clientId, monthProjectId, uid);
      const issuesRef = this.getUserIssuesRef(uid, clientId, monthProjectId);
      const existingSnaps = await getDocs(issuesRef);
      const existingIssues = existingSnaps.docs.map((d) => d.data() as ReconciliationIssue);
      const statusMap = new Map(existingIssues.map((e) => [e.id, e.status]));
      for (const ni of newValidationIssues) {
        const p = statusMap.get(ni.id);
        if (p === "resolved" || p === "ignored") ni.status = p;
      }
      // Delete old validation issues
      for (const d of existingSnaps.docs) {
        const data = d.data() as ReconciliationIssue;
        if (data.taskType === "validation") {
          await deleteDoc(d.ref).catch(() => {});
        }
      }
      // Add new validation issues
      for (const ni of newValidationIssues) {
        const ref = doc(issuesRef, ni.id);
        await setDoc(ref, ni).catch(() => {});
      }
      // Phase 11: automatically re-run KRA matching right after validation.
      await this.syncKraAfterValidation(clientId, monthProjectId, uid);
    } catch {
      // Non-fatal
    }

    void this.fallbackService.validateDocument(fileId, clientId, monthProjectId, uid).catch(() => {});
    return updated;
  }

  async validateProjectInvoices(
    clientId: string,
    monthProjectId: string,
    onFileUpdated?: (file: FileItem) => void,
    userId?: string
  ): Promise<import("@/types").ProjectValidationSummary> {
    const uid = this.resolveUserId(userId);
    try {
      const files = await this.getFiles(clientId, monthProjectId, undefined, uid);
      const client = await this.getClientById(clientId, uid).catch(() => null);
      const project = await this.getMonthProjectById(monthProjectId, clientId, uid).catch(() => null);

      const { summary, updatedFiles } = runInvoiceValidationLoop(files, {
        clientName: client?.name,
        project: project as any,
      });

      const docsRef = this.getUserDocumentsRef(uid, clientId, monthProjectId);
      for (const uf of updatedFiles) {
        const ref = doc(docsRef, uf.id);
        await updateDoc(ref, {
          validationStatus: uf.validationStatus,
          validationResult: uf.validationResult,
          validatedAt: uf.validatedAt,
        }).catch(() => {});
        onFileUpdated?.(uf);
      }

      const newValidationIssues = mapFailedValidationsToIssues(summary.failedInvoices, clientId, monthProjectId, uid);
      const issuesRef = this.getUserIssuesRef(uid, clientId, monthProjectId);
      const existingSnaps = await getDocs(issuesRef);
      const existingIssues = existingSnaps.docs.map((d) => d.data() as ReconciliationIssue);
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
        const ref = doc(issuesRef, ni.id);
        await setDoc(ref, ni).catch(() => {});
      }

      // Phase 11: automatically re-run KRA matching right after validation.
      try {
        await this.syncKraAfterValidation(clientId, monthProjectId, uid);
      } catch {
        // Non-fatal
      }

      void this.fallbackService.validateProjectInvoices(clientId, monthProjectId, onFileUpdated, uid).catch(() => {});
      return summary;
    } catch {
      return this.fallbackService.validateProjectInvoices(clientId, monthProjectId, onFileUpdated, uid);
    }
  }

  // --- Phase 11 KRA Reconciliation Summary ---

  async getProjectReconciliationSummary(
    clientId: string,
    monthProjectId: string,
    userId?: string
  ): Promise<KraReconciliationSummary | null> {
    const uid = this.resolveUserId(userId);
    try {
      const project = await this.getMonthProjectById(monthProjectId, clientId, uid);
      return project?.reconciliationSummary ?? null;
    } catch {
      return this.fallbackService.getProjectReconciliationSummary(
        clientId,
        monthProjectId,
        uid
      );
    }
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
        updatedAt: new Date().toISOString(),
      });
    } catch {
      // Best-effort persistence; fallback mirror keeps parity on failure.
    }
  }

  private async buildKraSources(
    excelFiles: FileItem[]
  ): Promise<Array<{ file: FileItem; buffer?: ArrayBuffer }>> {
    const sources: Array<{ file: FileItem; buffer?: ArrayBuffer }> = [];
    for (const f of excelFiles) {
      let buffer: ArrayBuffer | undefined;
      if (this.cachedInMemoryFiles.has(f.id)) {
        const cachedFile = this.cachedInMemoryFiles.get(f.id);
        buffer = await cachedFile?.arrayBuffer();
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
  ): Promise<void> {
    const files = await this.getFiles(clientId, monthProjectId, undefined, uid);
    const excelFiles = files.filter((f) => isKraWorkbookFileName(f.name));
    if (excelFiles.length === 0) return;
    const client = await this.getClientById(clientId, uid).catch(() => null);
    const kraRecords: NormalizedVatRecord[] = await normalizeKraExcelRecords(
      await this.buildKraSources(excelFiles)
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
  }

  // --- Phase 9 VAT Reconciliation Methods ---

  async getProjectIssues(
    clientId: string,
    monthProjectId: string,
    userId?: string
  ): Promise<ReconciliationIssue[]> {
    const uid = this.resolveUserId(userId);
    try {
      const issuesRef = this.getUserIssuesRef(uid, clientId, monthProjectId);
      const snapshot = await getDocs(issuesRef);
      const issues = snapshot.docs.map((d) => d.data() as ReconciliationIssue);
      return issues.sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
    } catch {
      return this.fallbackService.getProjectIssues(clientId, monthProjectId, uid);
    }
  }

  async runProjectReconciliation(
    clientId: string,
    monthProjectId: string,
    userId?: string
  ): Promise<ReconciliationIssue[]> {
    const uid = this.resolveUserId(userId);
    try {
      const files = await this.getFiles(clientId, monthProjectId, undefined, uid);
      const client = await this.getClientById(clientId, uid);
      const clientName = client?.name;
      const project = await this.getMonthProjectById(monthProjectId, clientId, uid).catch(() => null);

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
        const ref = doc(docsRef, uf.id);
        await updateDoc(ref, {
          validationStatus: uf.validationStatus,
          validationResult: uf.validationResult,
          validatedAt: uf.validatedAt,
        }).catch(() => {});
      }

      const newIssues = engineResult.issues;

      // Preserve resolved states
      const issuesRef = this.getUserIssuesRef(uid, clientId, monthProjectId);
      const existingSnaps = await getDocs(issuesRef);
      const statusMap = new Map(existingSnaps.docs.map((d) => {
        const data = d.data() as ReconciliationIssue;
        return [data.id, data.status] as const;
      }));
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

      // Sync fallback service
      void this.fallbackService
        .runProjectReconciliation(clientId, monthProjectId, uid)
        .catch(() => {});

      return newIssues;
    } catch {
      return this.fallbackService.runProjectReconciliation(clientId, monthProjectId, uid);
    }
  }

  async updateIssueStatus(
    clientId: string,
    monthProjectId: string,
    issueId: string,
    status: IssueStatus,
    userId?: string
  ): Promise<ReconciliationIssue> {
    const uid = this.resolveUserId(userId);
    try {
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
      const updated = snap.data() as ReconciliationIssue;

      void this.fallbackService
        .updateIssueStatus(clientId, monthProjectId, issueId, status, uid)
        .catch(() => {});

      return updated;
    } catch {
      return this.fallbackService.updateIssueStatus(
        clientId,
        monthProjectId,
        issueId,
        status,
        uid
      );
    }
  }

  async resetToSeed(userId?: string): Promise<void> {
    const uid = this.resolveUserId(userId);
    await this.fallbackService.resetToSeed(uid);
  }
}

export const firebaseAccountingService = new FirebaseAccountingService();
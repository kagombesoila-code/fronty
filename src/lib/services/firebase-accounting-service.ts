import {
  collection,
  doc,
  getDocs,
  getDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  writeBatch,
  increment,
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
} from "@/types";
import { IAccountingService } from "./accounting-service";
import {
  INITIAL_CLIENTS,
  INITIAL_MONTH_PROJECTS,
  INITIAL_FILES,
} from "./seed-data";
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
  private hasCheckedSeed = false;
  private isFirebaseAvailable: boolean | null = null;
  private seedingPromise: Promise<void> | null = null;
  private activeUserId: string | null = null;

  setUserId(userId: string | null): void {
    if (this.activeUserId !== userId) {
      this.activeUserId = userId;
      this.hasCheckedSeed = false;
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

  private async ensureSeeded(userId: string): Promise<void> {
    if (this.hasCheckedSeed) return;
    if (this.seedingPromise) {
      return this.seedingPromise;
    }

    this.seedingPromise = (async () => {
      try {
        const clientsRef = this.getUserClientsRef(userId);
        const snapshot = await Promise.race([
          getDocs(clientsRef),
          new Promise<never>((_, reject) =>
            setTimeout(
              () => reject(new Error("Firestore connection timeout")),
              3000
            )
          ),
        ]);
        if (snapshot.empty && INITIAL_CLIENTS.length > 0) {
          await this.seedInitialData(userId);
        }
        this.isFirebaseAvailable = true;
      } catch (err) {
        console.warn(
          "Firestore unreachable or permissions restricted, using local store:",
          err
        );
        this.isFirebaseAvailable = false;
      } finally {
        this.hasCheckedSeed = true;
        this.seedingPromise = null;
      }
    })();

    return this.seedingPromise;
  }

  private async seedInitialData(userId: string): Promise<void> {
    if (INITIAL_CLIENTS.length === 0) return;
    const batch = writeBatch(db);

    for (const client of INITIAL_CLIENTS) {
      const clientRef = doc(db, "users", userId, "clients", client.id);
      batch.set(clientRef, client);
    }

    for (const project of INITIAL_MONTH_PROJECTS) {
      const projectRef = doc(
        db,
        "users",
        userId,
        "clients",
        project.clientId,
        "projects",
        project.id
      );
      batch.set(projectRef, project);
    }

    for (const file of INITIAL_FILES) {
      const sanitized = sanitizeFileName(file.name);
      const storagePath = getDocumentStoragePath(
        userId,
        file.monthProjectId,
        file.id,
        sanitized
      );
      const fileRef = doc(
        db,
        "users",
        userId,
        "clients",
        file.clientId,
        "projects",
        file.monthProjectId,
        "documents",
        file.id
      );
      const docData: FileItem = {
        ...file,
        userId,
        url: file.downloadUrl,
        downloadUrl: file.downloadUrl,
        storagePath,
      };
      batch.set(fileRef, docData);
    }

    await batch.commit();
  }

  // --- Client Methods ---

  async getClients(userId?: string): Promise<Client[]> {
    const uid = this.resolveUserId(userId);
    await this.ensureSeeded(uid);
    try {
      const clientsRef = this.getUserClientsRef(uid);
      const snapshot = await getDocs(clientsRef);
      if (!snapshot.empty) {
        const clients = snapshot.docs.map((d) => d.data() as Client);
        return clients.sort(
          (a, b) =>
            new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        );
      }
      return this.fallbackService.getClients();
    } catch {
      return this.fallbackService.getClients();
    }
  }

  async getClientById(id: string, userId?: string): Promise<Client | null> {
    const uid = this.resolveUserId(userId);
    await this.ensureSeeded(uid);
    try {
      const clientRef = doc(db, "users", uid, "clients", id);
      const snap = await getDoc(clientRef);
      if (snap.exists()) {
        return snap.data() as Client;
      }
      return this.fallbackService.getClientById(id);
    } catch {
      return this.fallbackService.getClientById(id);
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
        .createClient({ ...input, name: input.name } as CreateClientInput)
        .catch(() => {});
      return newClient;
    } catch {
      return this.fallbackService.createClient(input);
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
        return this.fallbackService.updateClient(id, input);
      }
      const existing = snap.data() as Client;
      const updated: Client = {
        ...existing,
        ...input,
        updatedAt: now,
      };
      await updateDoc(clientRef, { ...input, updatedAt: now });
      await this.fallbackService.updateClient(id, input).catch(() => {});
      return updated;
    } catch {
      return this.fallbackService.updateClient(id, input);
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
        await deleteDoc(pDoc.ref);
      }

      // Delete the client doc
      await deleteDoc(doc(db, "users", uid, "clients", id));
      await this.fallbackService.deleteClient(id).catch(() => {});
    } catch {
      await this.fallbackService.deleteClient(id);
    }
  }

  // --- Month Project Methods ---

  async getMonthProjects(
    clientId?: string,
    userId?: string
  ): Promise<MonthProject[]> {
    const uid = this.resolveUserId(userId);
    await this.ensureSeeded(uid);
    try {
      if (clientId) {
        const projectsRef = this.getUserProjectsRef(uid, clientId);
        const snap = await getDocs(projectsRef);
        if (!snap.empty) {
          return snap.docs
            .map((d) => d.data() as MonthProject)
            .sort(
              (a, b) =>
                b.year - a.year ||
                b.month - a.month ||
                new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
            );
        }
      } else {
        // Retrieve projects across all clients for this user
        const clientsRef = this.getUserClientsRef(uid);
        const clientsSnap = await getDocs(clientsRef);
        const allProjects: MonthProject[] = [];

        await Promise.all(
          clientsSnap.docs.map(async (cDoc) => {
            const projectsRef = this.getUserProjectsRef(uid, cDoc.id);
            const pSnap = await getDocs(projectsRef);
            pSnap.docs.forEach((pDoc) => {
              allProjects.push(pDoc.data() as MonthProject);
            });
          })
        );

        if (allProjects.length > 0) {
          return allProjects.sort(
            (a, b) =>
              b.year - a.year ||
              b.month - a.month ||
              new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
          );
        }
      }
      return this.fallbackService.getMonthProjects(clientId);
    } catch {
      return this.fallbackService.getMonthProjects(clientId);
    }
  }

  async getMonthProjectById(
    id: string,
    clientId?: string,
    userId?: string
  ): Promise<MonthProject | null> {
    const uid = this.resolveUserId(userId);
    await this.ensureSeeded(uid);
    try {
      if (clientId) {
        const projectRef = doc(db, "users", uid, "clients", clientId, "projects", id);
        const snap = await getDoc(projectRef);
        if (snap.exists()) {
          return snap.data() as MonthProject;
        }
      } else {
        const clients = await this.getClients(uid);
        for (const client of clients) {
          const projectRef = doc(db, "users", uid, "clients", client.id, "projects", id);
          const snap = await getDoc(projectRef);
          if (snap.exists()) {
            return snap.data() as MonthProject;
          }
        }
      }
      return this.fallbackService.getMonthProjectById(id);
    } catch {
      return this.fallbackService.getMonthProjectById(id);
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
      notes: input.notes,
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
      await this.fallbackService.createMonthProject(input).catch(() => {});
      return newProject;
    } catch {
      return this.fallbackService.createMonthProject(input);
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
            .updateMonthProjectStatus(id, status, extra)
            .catch(() => {});
          return updated;
        }
      }
      return this.fallbackService.updateMonthProjectStatus(id, status, extra);
    } catch {
      return this.fallbackService.updateMonthProjectStatus(id, status, extra);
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
      await this.fallbackService.deleteMonthProject(id).catch(() => {});
    } catch {
      await this.fallbackService.deleteMonthProject(id);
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
    await this.ensureSeeded(uid);
    try {
      const docsRef = this.getUserDocumentsRef(uid, clientId, monthProjectId);
      const snap = await getDocs(docsRef);
      if (!snap.empty) {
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
      return this.fallbackService.getFiles(clientId, monthProjectId, category);
    } catch {
      return this.fallbackService.getFiles(clientId, monthProjectId, category);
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

      // Stamp the document with the moment the transfer actually finished,
      // not the moment the upload was queued.
      const now = new Date().toISOString();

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
        notes: input.notes,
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

      // Both writes are independent; run them concurrently to save a round trip.
      await Promise.all([
        setDoc(docRef, newDoc),
        updateDoc(projectRef, {
          [`fileCounts.${input.category || "general"}`]: increment(1),
          "fileCounts.total": increment(1),
          updatedAt: now,
        }).catch(() => {}),
      ]);

      // Keep the local fallback in sync without making the user wait on it.
      void this.fallbackService
        .uploadFile({ ...input, userId: uid })
        .catch(() => {});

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

      await this.fallbackService.deleteFile(fileId).catch(() => {});
    } catch {
      await this.fallbackService.deleteFile(fileId);
    }
  }

  async resetToSeed(userId?: string): Promise<void> {
    const uid = this.resolveUserId(userId);
    this.hasCheckedSeed = false;
    await this.fallbackService.resetToSeed();
    if (INITIAL_CLIENTS.length > 0) {
      try {
        await this.seedInitialData(uid);
      } catch {
        // Ignore if offline
      }
    }
  }
}

export const firebaseAccountingService = new FirebaseAccountingService();

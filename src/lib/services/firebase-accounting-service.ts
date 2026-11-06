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
  collectionGroup,
} from "firebase/firestore";
import {
  ref,
  uploadBytesResumable,
  getDownloadURL,
  deleteObject,
} from "firebase/storage";
import { db, storage } from "@/lib/firebase";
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

export class FirebaseAccountingService implements IAccountingService {
  private fallbackService = new MockAccountingService();
  private hasCheckedSeed = false;

  private async ensureSeeded(): Promise<void> {
    if (this.hasCheckedSeed) return;
    try {
      const clientsRef = collection(db, "clients");
      const snapshot = await getDocs(clientsRef);
      if (snapshot.empty) {
        await this.seedInitialData();
      }
      this.hasCheckedSeed = true;
    } catch (err) {
      console.warn("Firestore unreachable or permissions restricted, using local store:", err);
      this.hasCheckedSeed = true;
    }
  }

  private async seedInitialData(): Promise<void> {
    const batch = writeBatch(db);

    for (const client of INITIAL_CLIENTS) {
      const clientRef = doc(db, "clients", client.id);
      batch.set(clientRef, client);
    }

    for (const project of INITIAL_MONTH_PROJECTS) {
      const projectRef = doc(
        db,
        "clients",
        project.clientId,
        "monthProjects",
        project.id
      );
      batch.set(projectRef, project);
    }

    for (const file of INITIAL_FILES) {
      const fileRef = doc(
        db,
        "clients",
        file.clientId,
        "monthProjects",
        file.monthProjectId,
        "files",
        file.id
      );
      batch.set(fileRef, file);
    }

    await batch.commit();
  }

  // --- Client Methods ---

  async getClients(): Promise<Client[]> {
    await this.ensureSeeded();
    try {
      const clientsRef = collection(db, "clients");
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

  async getClientById(id: string): Promise<Client | null> {
    await this.ensureSeeded();
    try {
      const clientRef = doc(db, "clients", id);
      const snap = await getDoc(clientRef);
      if (snap.exists()) {
        return snap.data() as Client;
      }
      return this.fallbackService.getClientById(id);
    } catch {
      return this.fallbackService.getClientById(id);
    }
  }

  async createClient(input: CreateClientInput): Promise<Client> {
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
      const clientRef = doc(db, "clients", newId);
      await setDoc(clientRef, newClient);
      // keep fallback service in sync
      await this.fallbackService.createClient({ ...input, name: input.name } as CreateClientInput);
      return newClient;
    } catch {
      return this.fallbackService.createClient(input);
    }
  }

  async updateClient(id: string, input: UpdateClientInput): Promise<Client> {
    const now = new Date().toISOString();
    try {
      const clientRef = doc(db, "clients", id);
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

  async deleteClient(id: string): Promise<void> {
    try {
      // 1. Delete all monthProjects and files under this client
      const projectsRef = collection(db, "clients", id, "monthProjects");
      const projectSnaps = await getDocs(projectsRef);

      for (const pDoc of projectSnaps.docs) {
        const filesRef = collection(
          db,
          "clients",
          id,
          "monthProjects",
          pDoc.id,
          "files"
        );
        const fileSnaps = await getDocs(filesRef);
        for (const fDoc of fileSnaps.docs) {
          const fileData = fDoc.data() as FileItem;
          if (fileData.storagePath) {
            deleteObject(ref(storage, fileData.storagePath)).catch(() => {});
          }
          await deleteDoc(fDoc.ref);
        }
        await deleteDoc(pDoc.ref);
      }

      await deleteDoc(doc(db, "clients", id));
      await this.fallbackService.deleteClient(id).catch(() => {});
    } catch {
      await this.fallbackService.deleteClient(id);
    }
  }

  // --- Month Project Methods ---

  async getMonthProjects(clientId?: string): Promise<MonthProject[]> {
    await this.ensureSeeded();
    try {
      if (clientId) {
        const projectsRef = collection(db, "clients", clientId, "monthProjects");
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
        const groupRef = collectionGroup(db, "monthProjects");
        const snap = await getDocs(groupRef);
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
      }
      return this.fallbackService.getMonthProjects(clientId);
    } catch {
      return this.fallbackService.getMonthProjects(clientId);
    }
  }

  async getMonthProjectById(id: string): Promise<MonthProject | null> {
    await this.ensureSeeded();
    try {
      const groupRef = collectionGroup(db, "monthProjects");
      const snap = await getDocs(groupRef);
      for (const d of snap.docs) {
        if (d.id === id || (d.data() as MonthProject).periodKey === id) {
          return d.data() as MonthProject;
        }
      }
      return this.fallbackService.getMonthProjectById(id);
    } catch {
      return this.fallbackService.getMonthProjectById(id);
    }
  }

  async createMonthProject(
    input: CreateMonthProjectInput
  ): Promise<MonthProject> {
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
        "clients",
        input.clientId,
        "monthProjects",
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
    extra?: Partial<UpdateMonthProjectInput>
  ): Promise<MonthProject> {
    const now = new Date().toISOString();
    try {
      const groupRef = collectionGroup(db, "monthProjects");
      const snap = await getDocs(groupRef);
      const targetDoc = snap.docs.find(
        (d) => d.id === id || (d.data() as MonthProject).periodKey === id
      );

      if (targetDoc) {
        const existing = targetDoc.data() as MonthProject;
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
        await updateDoc(targetDoc.ref, {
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
      return this.fallbackService.updateMonthProjectStatus(id, status, extra);
    } catch {
      return this.fallbackService.updateMonthProjectStatus(id, status, extra);
    }
  }

  async deleteMonthProject(id: string): Promise<void> {
    try {
      const groupRef = collectionGroup(db, "monthProjects");
      const snap = await getDocs(groupRef);
      const targetDoc = snap.docs.find((d) => d.id === id);

      if (targetDoc) {
        const p = targetDoc.data() as MonthProject;
        const filesRef = collection(
          db,
          "clients",
          p.clientId,
          "monthProjects",
          p.id,
          "files"
        );
        const fileSnaps = await getDocs(filesRef);
        for (const fDoc of fileSnaps.docs) {
          const fileData = fDoc.data() as FileItem;
          if (fileData.storagePath) {
            deleteObject(ref(storage, fileData.storagePath)).catch(() => {});
          }
          await deleteDoc(fDoc.ref);
        }
        await deleteDoc(targetDoc.ref);
      }
      await this.fallbackService.deleteMonthProject(id).catch(() => {});
    } catch {
      await this.fallbackService.deleteMonthProject(id);
    }
  }

  // --- File Methods ---

  async getFiles(
    clientId: string,
    monthProjectId: string,
    category?: FileCategory
  ): Promise<FileItem[]> {
    await this.ensureSeeded();
    try {
      const filesRef = collection(
        db,
        "clients",
        clientId,
        "monthProjects",
        monthProjectId,
        "files"
      );
      const snap = await getDocs(filesRef);
      if (!snap.empty) {
        const files = snap.docs.map((d) => d.data() as FileItem);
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
    const fileId = `file-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    const now = new Date().toISOString();
    const sanitizedName = input.name.replace(/[^a-zA-Z0-9._-]/g, "_");
    const storagePath =
      input.storagePath ||
      `clients/${input.clientId}/${input.monthProjectId}/${input.category}/${fileId}_${sanitizedName}`;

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

      const newFile: FileItem = {
        id: fileId,
        clientId: input.clientId,
        monthProjectId: input.monthProjectId,
        name: input.name,
        category: input.category || "general",
        sizeBytes: input.sizeBytes,
        mimeType: input.mimeType,
        storagePath,
        downloadUrl,
        uploadedBy: input.uploadedBy || "Lead CPA",
        uploadedAt: now,
        notes: input.notes,
      };

      // Write metadata to Firestore
      const fileRef = doc(
        db,
        "clients",
        input.clientId,
        "monthProjects",
        input.monthProjectId,
        "files",
        fileId
      );
      await setDoc(fileRef, newFile);

      // Increment file count on parent monthProject
      const projectRef = doc(
        db,
        "clients",
        input.clientId,
        "monthProjects",
        input.monthProjectId
      );
      await updateDoc(projectRef, {
        [`fileCounts.${input.category}`]: increment(1),
        "fileCounts.total": increment(1),
        updatedAt: now,
      }).catch(() => {});

      // Keep fallback in sync
      await this.fallbackService.uploadFile(input).catch(() => {});

      return newFile;
    } catch (uploadError) {
      console.warn("Firebase upload error, falling back to local service:", uploadError);
      return this.fallbackService.uploadFile(input, onProgress);
    }
  }

  async deleteFile(
    fileId: string,
    clientId?: string,
    monthProjectId?: string
  ): Promise<void> {
    try {
      let targetFile: FileItem | null = null;
      let targetDocRef = null;

      if (clientId && monthProjectId) {
        const fileRef = doc(
          db,
          "clients",
          clientId,
          "monthProjects",
          monthProjectId,
          "files",
          fileId
        );
        const snap = await getDoc(fileRef);
        if (snap.exists()) {
          targetFile = snap.data() as FileItem;
          targetDocRef = fileRef;
        }
      }

      if (!targetFile) {
        const groupRef = collectionGroup(db, "files");
        const snap = await getDocs(groupRef);
        const match = snap.docs.find((d) => d.id === fileId);
        if (match) {
          targetFile = match.data() as FileItem;
          targetDocRef = match.ref;
        }
      }

      if (targetFile && targetDocRef) {
        if (targetFile.storagePath) {
          deleteObject(ref(storage, targetFile.storagePath)).catch(() => {});
        }
        await deleteDoc(targetDocRef);

        const projectRef = doc(
          db,
          "clients",
          targetFile.clientId,
          "monthProjects",
          targetFile.monthProjectId
        );
        await updateDoc(projectRef, {
          [`fileCounts.${targetFile.category}`]: increment(-1),
          "fileCounts.total": increment(-1),
          updatedAt: new Date().toISOString(),
        }).catch(() => {});
      }

      await this.fallbackService.deleteFile(fileId).catch(() => {});
    } catch {
      await this.fallbackService.deleteFile(fileId);
    }
  }

  async resetToSeed(): Promise<void> {
    this.hasCheckedSeed = false;
    await this.fallbackService.resetToSeed();
    try {
      await this.seedInitialData();
    } catch {
      // Ignore if offline
    }
  }
}

export const firebaseAccountingService = new FirebaseAccountingService();

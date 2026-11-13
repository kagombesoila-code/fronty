"use client";

import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
  useMemo,
} from "react";
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signInAnonymously,
  signOut as firebaseSignOut,
  User,
} from "firebase/auth";
import { auth } from "@/lib/firebase";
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
import { IAccountingService } from "@/lib/services/accounting-service";
import { firebaseAccountingService } from "@/lib/services/firebase-accounting-service";
import { AuthScreen } from "@/components/auth/auth-screen";

interface AccountingContextValue {
  service: IAccountingService;
  currentUser: User | null;
  isAuthLoading: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string) => Promise<void>;
  signInDemo: () => Promise<void>;
  signOut: () => Promise<void>;
  clients: Client[];
  monthProjects: MonthProject[];
  activeClientId: string | null;
  activeClient: Client | null;
  activeMonthProjectId: string | null;
  activeMonthProject: MonthProject | null;
  isLoading: boolean;
  setActiveClientId: (id: string | null) => void;
  setActiveMonthProjectId: (id: string | null) => void;
  refreshData: () => Promise<void>;
  createClient: (input: CreateClientInput) => Promise<Client>;
  updateClient: (id: string, input: UpdateClientInput) => Promise<Client>;
  deleteClient: (id: string) => Promise<void>;
  createMonthProject: (input: CreateMonthProjectInput) => Promise<MonthProject>;
  updateMonthProjectStatus: (
    id: string,
    status: MonthProjectStatus,
    extra?: Partial<UpdateMonthProjectInput>
  ) => Promise<MonthProject>;
  deleteMonthProject: (id: string) => Promise<void>;
  getFiles: (
    clientId: string,
    monthProjectId: string,
    category?: FileCategory
  ) => Promise<FileItem[]>;
  uploadFile: (
    input: UploadFileInput,
    onProgress?: (percentage: number) => void
  ) => Promise<FileItem>;
  deleteFile: (
    fileId: string,
    clientId?: string,
    monthProjectId?: string
  ) => Promise<void>;
  extractDocument: (
    fileId: string,
    clientId: string,
    monthProjectId: string
  ) => Promise<FileItem>;
  processProjectDocumentExtractions: (
    clientId: string,
    monthProjectId: string,
    onFileUpdated?: (file: FileItem) => void
  ) => Promise<void>;
  subscribeProjectPipeline: (
    clientId: string,
    monthProjectId: string,
    listener: ProjectPipelineListener
  ) => () => void;
  getProjectPipelineState: (
    clientId: string,
    monthProjectId: string
  ) => ProjectPipelineState;
  getProjectIssues: (
    clientId: string,
    monthProjectId: string
  ) => Promise<ReconciliationIssue[]>;
  getProjectReconciliationSummary: (
    clientId: string,
    monthProjectId: string
  ) => Promise<import("@/types").KraReconciliationSummary | null>;
  runProjectReconciliation: (
    clientId: string,
    monthProjectId: string
  ) => Promise<ReconciliationIssue[]>;
  updateIssueStatus: (
    clientId: string,
    monthProjectId: string,
    issueId: string,
    status: IssueStatus
  ) => Promise<ReconciliationIssue>;
  validateDocument: (
    fileId: string,
    clientId: string,
    monthProjectId: string
  ) => Promise<FileItem>;
  validateProjectInvoices: (
    clientId: string,
    monthProjectId: string,
    onFileUpdated?: (file: FileItem) => void
  ) => Promise<import("@/types").ProjectValidationSummary>;
}

const AccountingContext = createContext<AccountingContextValue | null>(null);

export function AccountingProvider({
  children,
  service = firebaseAccountingService,
}: {
  children: React.ReactNode;
  service?: IAccountingService;
}) {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [isAuthLoading, setIsAuthLoading] = useState<boolean>(true);
  const [clients, setClients] = useState<Client[]>([]);
  const [monthProjects, setMonthProjects] = useState<MonthProject[]>([]);
  const [activeClientId, setActiveClientId] = useState<string | null>(null);
  const [activeMonthProjectId, setActiveMonthProjectId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const refreshData = useCallback(async () => {
    try {
      const [allClients, allProjects] = await Promise.all([
        service.getClients(),
        service.getMonthProjects(),
      ]);
      setClients(allClients);
      setMonthProjects(allProjects);
    } finally {
      setIsLoading(false);
    }
  }, [service]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setCurrentUser(user);
      setIsAuthLoading(false);
      if (user) {
        service.setUserId?.(user.uid);
        refreshData();
      } else {
        service.setUserId?.(null);
        setClients([]);
        setMonthProjects([]);
        setIsLoading(false);
      }
    });

    return () => unsubscribe();
  }, [service, refreshData]);

  const signIn = useCallback(async (email: string, password: string) => {
    await signInWithEmailAndPassword(auth, email, password);
  }, []);

  const signUp = useCallback(async (email: string, password: string) => {
    await createUserWithEmailAndPassword(auth, email, password);
  }, []);

  const signInDemo = useCallback(async () => {
    try {
      await signInAnonymously(auth);
    } catch {
      const guestEmail = `guest-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}@ledgerflow.com`;
      try {
        await createUserWithEmailAndPassword(auth, guestEmail, "GuestPassword123!");
      } catch {
        await signInWithEmailAndPassword(auth, "demo@ledgerflow.com", "DemoPassword123!");
      }
    }
  }, []);

  const signOut = useCallback(async () => {
    await firebaseSignOut(auth);
    setActiveClientId(null);
    setActiveMonthProjectId(null);
    setClients([]);
    setMonthProjects([]);
  }, []);

  // Derive active entities
  const activeClient = useMemo(() => {
    if (!activeClientId) return null;
    return clients.find((c) => c.id === activeClientId) || null;
  }, [clients, activeClientId]);

  const activeMonthProject = useMemo(() => {
    if (!activeMonthProjectId) return null;
    return monthProjects.find((p) => p.id === activeMonthProjectId) || null;
  }, [monthProjects, activeMonthProjectId]);

  const createClient = useCallback(
    async (input: CreateClientInput) => {
      const created = await service.createClient(input);
      setClients((prev) => [created, ...prev.filter((c) => c.id !== created.id)]);
      await refreshData();
      return created;
    },
    [service, refreshData]
  );

  const updateClient = useCallback(
    async (id: string, input: UpdateClientInput) => {
      const updated = await service.updateClient(id, input);
      setClients((prev) => prev.map((c) => (c.id === id ? updated : c)));
      await refreshData();
      return updated;
    },
    [service, refreshData]
  );

  const deleteClient = useCallback(
    async (id: string) => {
      await service.deleteClient(id);
      setClients((prev) => prev.filter((c) => c.id !== id));
      setMonthProjects((prev) => prev.filter((p) => p.clientId !== id));
      if (activeClientId === id) {
        setActiveClientId(null);
        setActiveMonthProjectId(null);
      }
      await refreshData();
    },
    [service, refreshData, activeClientId]
  );

  const createMonthProject = useCallback(
    async (input: CreateMonthProjectInput) => {
      const created = await service.createMonthProject(input);
      setMonthProjects((prev) => [created, ...prev.filter((p) => p.id !== created.id)]);
      await refreshData();
      return created;
    },
    [service, refreshData]
  );

  const updateMonthProjectStatus = useCallback(
    async (
      id: string,
      status: MonthProjectStatus,
      extra?: Partial<UpdateMonthProjectInput>
    ) => {
      const updated = await service.updateMonthProjectStatus(id, status, extra);
      setMonthProjects((prev) => prev.map((p) => (p.id === id ? updated : p)));
      await refreshData();
      return updated;
    },
    [service, refreshData]
  );

  const deleteMonthProject = useCallback(
    async (id: string) => {
      await service.deleteMonthProject(id);
      setMonthProjects((prev) => prev.filter((p) => p.id !== id));
      if (activeMonthProjectId === id) {
        setActiveMonthProjectId(null);
      }
      await refreshData();
    },
    [service, refreshData, activeMonthProjectId]
  );

  const getFiles = useCallback(
    async (
      clientId: string,
      monthProjectId: string,
      category?: FileCategory
    ) => {
      return service.getFiles(clientId, monthProjectId, category);
    },
    [service]
  );

  const uploadFile = useCallback(
    async (
      input: UploadFileInput,
      onProgress?: (percentage: number) => void
    ) => {
      return service.uploadFile(input, onProgress);
    },
    [service]
  );

  const deleteFile = useCallback(
    async (fileId: string, clientId?: string, monthProjectId?: string) => {
      await service.deleteFile(fileId, clientId, monthProjectId);
      await refreshData();
    },
    [service, refreshData]
  );

  const extractDocument = useCallback(
    async (fileId: string, clientId: string, monthProjectId: string) => {
      return service.extractDocument(fileId, clientId, monthProjectId);
    },
    [service]
  );

  const processProjectDocumentExtractions = useCallback(
    async (
      clientId: string,
      monthProjectId: string,
      onFileUpdated?: (file: FileItem) => void
    ) => {
      const uid = currentUser?.uid || service.getUserId?.() || undefined;
      return service.processProjectDocumentExtractions(
        clientId,
        monthProjectId,
        onFileUpdated,
        uid
      );
    },
    [currentUser?.uid, service]
  );

  const subscribeProjectPipeline = useCallback(
    (
      clientId: string,
      monthProjectId: string,
      listener: ProjectPipelineListener
    ) => {
      const uid = currentUser?.uid || service.getUserId?.() || undefined;
      if (!service.subscribeProjectPipeline) {
        return () => {};
      }
      return service.subscribeProjectPipeline(
        clientId,
        monthProjectId,
        (event) => {
          // Keep monthProjects reconciliationSummary synced in global context
          if (event.reconciliationSummary) {
            setMonthProjects((prev) =>
              prev.map((p) =>
                p.id === monthProjectId
                  ? {
                      ...p,
                      reconciliationSummary: event.reconciliationSummary ?? undefined,
                      pipelineStatus: event.state.stage,
                    }
                  : p
              )
            );
          }
          listener(event);
        },
        uid
      );
    },
    [currentUser?.uid, service]
  );

  const getProjectPipelineState = useCallback(
    (clientId: string, monthProjectId: string): ProjectPipelineState => {
      const uid = currentUser?.uid || service.getUserId?.() || undefined;
      if (service.getProjectPipelineState) {
        return service.getProjectPipelineState(clientId, monthProjectId, uid);
      }
      return {
        clientId,
        monthProjectId,
        stage: "idle",
        isRunning: false,
        completedExtractions: 0,
        totalExtractions: 0,
        completedValidations: 0,
        totalValidations: 0,
        updatedAt: new Date().toISOString(),
      };
    },
    [currentUser?.uid, service]
  );

  const getProjectIssues = useCallback(
    async (clientId: string, monthProjectId: string): Promise<ReconciliationIssue[]> => {
      const uid = currentUser?.uid || service.getUserId?.() || undefined;
      return service.getProjectIssues(clientId, monthProjectId, uid);
    },
    [currentUser?.uid, service]
  );

  const getProjectReconciliationSummary = useCallback(
    async (clientId: string, monthProjectId: string) => {
      const uid = currentUser?.uid || service.getUserId?.() || undefined;
      return service.getProjectReconciliationSummary(clientId, monthProjectId, uid);
    },
    [currentUser?.uid, service]
  );

  const runProjectReconciliation = useCallback(
    async (clientId: string, monthProjectId: string): Promise<ReconciliationIssue[]> => {
      const uid = currentUser?.uid || service.getUserId?.() || undefined;
      return service.runProjectReconciliation(clientId, monthProjectId, uid);
    },
    [currentUser?.uid, service]
  );

  const updateIssueStatus = useCallback(
    async (
      clientId: string,
      monthProjectId: string,
      issueId: string,
      status: IssueStatus
    ): Promise<ReconciliationIssue> => {
      const uid = currentUser?.uid || service.getUserId?.() || undefined;
      return service.updateIssueStatus(clientId, monthProjectId, issueId, status, uid);
    },
    [currentUser?.uid, service]
  );

  const validateDocument = useCallback(
    async (fileId: string, clientId: string, monthProjectId: string): Promise<FileItem> => {
      const uid = currentUser?.uid || service.getUserId?.() || undefined;
      return service.validateDocument(fileId, clientId, monthProjectId, uid);
    },
    [currentUser?.uid, service]
  );

  const validateProjectInvoices = useCallback(
    async (clientId: string, monthProjectId: string, onFileUpdated?: (file: FileItem) => void) => {
      const uid = currentUser?.uid || service.getUserId?.() || undefined;
      return service.validateProjectInvoices(clientId, monthProjectId, onFileUpdated, uid);
    },
    [currentUser?.uid, service]
  );

  const value = useMemo<AccountingContextValue>(
    () => ({
      service,
      currentUser,
      isAuthLoading,
      signIn,
      signUp,
      signInDemo,
      signOut,
      clients,
      monthProjects,
      activeClientId,
      activeClient,
      activeMonthProjectId,
      activeMonthProject,
      isLoading,
      setActiveClientId,
      setActiveMonthProjectId,
      refreshData,
      createClient,
      updateClient,
      deleteClient,
      createMonthProject,
      updateMonthProjectStatus,
      deleteMonthProject,
      getFiles,
      uploadFile,
      deleteFile,
      extractDocument,
      processProjectDocumentExtractions,
      subscribeProjectPipeline,
      getProjectPipelineState,
      getProjectIssues,
      getProjectReconciliationSummary,
      runProjectReconciliation,
      updateIssueStatus,
      validateDocument,
      validateProjectInvoices,
    }),
    [
      service,
      currentUser,
      isAuthLoading,
      signIn,
      signUp,
      signInDemo,
      signOut,
      clients,
      monthProjects,
      activeClientId,
      activeClient,
      activeMonthProjectId,
      activeMonthProject,
      isLoading,
      refreshData,
      createClient,
      updateClient,
      deleteClient,
      createMonthProject,
      updateMonthProjectStatus,
      deleteMonthProject,
      getFiles,
      uploadFile,
      deleteFile,
      extractDocument,
      processProjectDocumentExtractions,
      subscribeProjectPipeline,
      getProjectPipelineState,
      getProjectIssues,
      getProjectReconciliationSummary,
      runProjectReconciliation,
      updateIssueStatus,
      validateDocument,
      validateProjectInvoices,
    ]
  );

  return (
    <AccountingContext.Provider value={value}>
      {!isAuthLoading && !currentUser ? (
        <AuthScreen />
      ) : (
        children
      )}
    </AccountingContext.Provider>
  );
}

export function useAccounting(): AccountingContextValue {
  const ctx = useContext(AccountingContext);
  if (!ctx) {
    throw new Error("useAccounting must be used within an AccountingProvider");
  }
  return ctx;
}

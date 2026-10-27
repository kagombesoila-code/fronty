# Technical Stack & System Architecture

## 1. Overview
This repository hosts the **frontend web application** for the accounting firm platform. It is engineered with **Next.js 16 (App Router)**, **React 19**, **TypeScript**, and **Tailwind CSS v4**.

> **Architecture & Scope Notice**:
> * **Backend Decoupled**: The backend (Cloud Firestore collections, Firebase Storage buckets, authentication, and security rules) is implemented in a separate project and will be brought in for integration upon completion.
> * **AI Excluded for Now**: AI collaboration components and endpoints are deferred and not included in this phase.
> * **Service Layer Abstraction**: The frontend communicates through a strongly typed service abstraction layer (`src/lib/services/`). During standalone development, this layer is backed by a reactive mock store that mirrors the exact target Firestore schema. Switching to the live backend later will only require swapping the service adapter without changing any UI components.

```
┌────────────────────────────────────────────────────────┐
│                   Next.js 16 (App Router)             │
│        React 19 • Tailwind CSS v4 • Lucide Icons       │
└───────────────────────────┬────────────────────────────┘
                            │
                            ▼
 ┌───────────────────────────────────────────────────────┐
 │               Service Abstraction Layer               │
 │           (`src/lib/services/accounting-service.ts`)  │
 └─────────────┬───────────────────────────┬─────────────┘
               │ (Current Standalone)      │ (Future Integration)
               ▼                           ▼
 ┌───────────────────────────┐   ┌───────────────────────────┐
 │    Local Reactive Store   │   │  External Firebase Backend│
 │  - In-memory / Mock State │   │  - Cloud Firestore        │
 │  - Simulated Latency      │   │  - Firebase Cloud Storage │
 │  - Mirrors Firestore Schem│   │  - Auth & Admin SDK       │
 └───────────────────────────┘   └───────────────────────────┘
```

---

## 2. Frontend Layer

* **Framework**: Next.js 16.4+ (React 19, App Router)
* **Language**: TypeScript 5+ (Strict mode enabled)
* **Styling**: Tailwind CSS v4 (`@tailwindcss/turbopack`)
* **Component Primitives & UI**:
  * Headless, accessible UI components
  * **Icons**: `lucide-react` for folders, documents, status badges, and actions
  * **Notifications**: `sonner` for toast notifications (e.g., "Client created", "File uploaded")
  * **Dialogs & Modals**: Focus-trapped, accessible modals for adding/editing clients and month projects
* **State Management**:
  * React Server Components for initial page shells
  * Client Components with React 19 hooks (`useTransition`, `useOptimistic`, `useState`)
  * Local state / React Context for active client and navigation state

---

## 3. Data Schema Contract (Firestore Collection Format)

The service layer contracts mirror the exact Firestore collection hierarchy designed for the backend:

```
clients (collection)
  └── {clientId} (document)
        └── monthProjects (subcollection)
              └── {monthProjectId} (document)
                    └── files (subcollection)
                          └── {fileId} (document)
```

### TypeScript Data Models

#### 1. Client (`src/types/client.ts`)
```typescript
export interface Client {
  id: string;                      // Unique ID
  name: string;                    // Business or Client display name (e.g., "Acme Logistics LLC")
  contactPerson?: string;          // Main contact full name (e.g., "Jane Smith")
  email: string;                   // Contact email address
  phone?: string;                  // Contact phone number
  taxId?: string;                  // EIN / Tax ID / Social Security (e.g., "XX-XXXXXXX")
  fiscalYearEnd?: string;          // E.g., "12-31" (MM-DD)
  status: "active" | "archived";   // Operational status
  notes?: string;                  // Accountant internal notes
  createdAt: string;               // ISO 8601 string / Timestamp
  updatedAt: string;
}

export type CreateClientInput = Omit<Client, "id" | "createdAt" | "updatedAt">;
export type UpdateClientInput = Partial<CreateClientInput>;
```

#### 2. Month Project (`src/types/month-project.ts`)
```typescript
export type MonthProjectStatus = "open" | "in_review" | "reconciled" | "closed";

export interface MonthProject {
  id: string;                      // E.g., "2026-10" or unique ID
  clientId: string;                // Parent client ID reference
  year: number;                    // E.g., 2026
  month: number;                   // 1 - 12 (10 for October)
  label: string;                   // "October 2026"
  status: MonthProjectStatus;
  targetCloseDate?: string;
  fileCounts: {
    total: number;
    bankStatements: number;
    invoices: number;
    receipts: number;
    payroll: number;
    tax: number;
    general: number;
  };
  createdAt: string;
  updatedAt: string;
}

export interface CreateMonthProjectInput {
  clientId: string;
  year: number;
  month: number;
  status?: MonthProjectStatus;
  targetCloseDate?: string;
}
```

#### 3. File & Categories (`src/types/file-item.ts`)
```typescript
export type FileCategory = 
  | "bank_statements"
  | "invoices"
  | "receipts"
  | "payroll"
  | "tax"
  | "general";

export interface CategoryMeta {
  key: FileCategory;
  label: string;
  description: string;
  iconName: string;
}

export interface FileItem {
  id: string;                      // Unique file ID
  clientId: string;                // Parent client ID
  monthProjectId: string;          // Parent month project ID
  name: string;                    // Sanitized display name (e.g., "Chase_Operating_Oct2026.pdf")
  originalName: string;            // Original filename from user system
  storagePath: string;             // Storage path convention
  downloadURL: string;             // Access / preview URL
  category: FileCategory;          // Assigned financial category
  size: number;                    // File size in bytes
  mimeType: string;                // E.g., "application/pdf"
  uploadedBy: string;              // User / Accountant name or email
  createdAt: string;
  updatedAt: string;
}

export interface UploadFileInput {
  clientId: string;
  monthProjectId: string;
  category: FileCategory;
  file: File;
}
```

---

## 4. Storage Path Convention (Firebase Storage Target)

When integrated with the backend, file assets conform to this path structure:
```
clients/{clientId}/{monthProjectId}/{category}/{fileId}_{originalFileName}
```
* Example: `clients/client_abc123/2026-10/bank_statements/f91a8c_Chase_Checking_Oct2026.pdf`

---

## 5. Service Abstraction Contract (`src/lib/services/accounting-service.ts`)

The frontend application code will only interact with this abstract interface:
```typescript
export interface IAccountingService {
  // Clients
  getClients(): Promise<Client[]>;
  getClientById(id: string): Promise<Client | null>;
  createClient(input: CreateClientInput): Promise<Client>;
  updateClient(id: string, input: UpdateClientInput): Promise<Client>;
  deleteClient(id: string): Promise<boolean>;

  // Month Projects
  getMonthProjects(clientId: string): Promise<MonthProject[]>;
  getMonthProjectById(clientId: string, monthProjectId: string): Promise<MonthProject | null>;
  createMonthProject(input: CreateMonthProjectInput): Promise<MonthProject>;
  updateMonthProjectStatus(clientId: string, monthProjectId: string, status: MonthProjectStatus): Promise<MonthProject>;
  deleteMonthProject(clientId: string, monthProjectId: string): Promise<boolean>;

  // Files
  getFiles(clientId: string, monthProjectId: string, category?: FileCategory): Promise<FileItem[]>;
  uploadFile(input: UploadFileInput, onProgress?: (percentage: number) => void): Promise<FileItem>;
  deleteFile(clientId: string, monthProjectId: string, fileId: string): Promise<boolean>;
}
```
During this phase, an in-memory/mock implementation `MockAccountingService` satisfies this contract, allowing end-to-end user testing of all flows. When the backend is ready, a `FirebaseAccountingService` will be dropped in seamlessly.

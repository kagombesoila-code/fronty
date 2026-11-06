# Technical Stack & System Architecture

## 1. Overview
This repository hosts the **frontend web application** for the accounting workspace. It is built with **Next.js 16 (App Router)**, **React 19**, **TypeScript**, and **Tailwind CSS v4**, using a clean service abstraction layer (`src/lib/services/`) backed by both a local reactive mock store (`MockAccountingService`) and a Firebase Cloud Firestore / Storage adapter (`FirebaseAccountingService`).

```text
┌────────────────────────────────────────────────────────┐
│                   Next.js 16 (App Router)              │
│        React 19 • Tailwind CSS v4 • Lucide Icons       │
│        Two-Tab Workspace: [ Projects ]  [ Clients ]    │
└───────────────────────────┬────────────────────────────┘
                            │
                            ▼
 ┌───────────────────────────────────────────────────────┐
 │               Service Abstraction Layer               │
 │           (`src/lib/services/accounting-service.ts`)  │
 └─────────────┬───────────────────────────┬─────────────┘
               │ (Mock Mode)               │ (Firebase Mode)
               ▼                           ▼
 ┌───────────────────────────┐   ┌───────────────────────────┐
 │    Local Reactive Store   │   │  Firebase Backend         │
 │  - In-memory / LocalStore │   │  - Cloud Firestore        │
 │  - Instant Seeding        │   │  - Firebase Cloud Storage │
 └───────────────────────────┘   └───────────────────────────┘
```

---

## 2. Frontend Layer (Existing Stack Preserved)

* **Framework**: Next.js 16 (React 19, App Router)
* **Language**: TypeScript 5+ (Strict mode enabled)
* **Styling**: Tailwind CSS v4 (`@tailwindcss/postcss`), governed by the High-Fidelity & Anti-Slop Design Constitution (`specs/constitution.md`)
* **UI & Primitives**:
  * **Navigation**: Clean top-level tab switcher between **Projects** and **Clients**, plus minimal back-link breadcrumbs when drilling into a Client or Project.
  * **One Main CTA Per Page**:
    * **Projects Page (`/`)**: `+ New Project`
    * **Clients Page (`/clients`)**: `+ New Client`
    * **Client Detail Page (`/clients/[clientId]`)**: `+ New Project`
    * **Nested Project Page (`/clients/[clientId]/months/[monthId]`)**: `+ New Documents`
  * **Lists & Deletion**: Uniform, single-column list rows for Clients, Projects, and Documents, each with a quiet, accessible **Delete** option (with confirmation) to delete any Client, Project, or Document.
  * **Icons**: `lucide-react` for file-type indicators (Images, PDFs, Macro Excel, Docs) and row delete/preview actions.
  * **Notifications**: `sonner` for concise toast feedback ("Client created", "Project created", "Documents added", "Item deleted").
  * **Modals & Previews**: Accessible modal dialogs for `New Client`, `New Project`, `New Documents`, Delete Confirmation, and File Preview.
* **State Management**:
  * `AccountingProvider` React Context (`src/lib/context/accounting-context.tsx`) wrapping `IAccountingService`.

---

## 3. Data Schema, Firestore Hierarchy & Domain Models

Data is persisted using Cloud Firestore's alternating **Collection → Document** model for metadata and **Firebase Cloud Storage** for the underlying document binaries.

### Firestore Collection & Document Hierarchy
```text
users (Collection)
 └── {userId} (Document)
      └── clients (Subcollection)
           └── {clientId} (Document)
                └── projects (Subcollection)
                     └── {projectId} (Document)
                          └── documents (Subcollection)
                               └── {docId} (Document: { name, url, storagePath, ... })
```
*(Also supports direct client-level document lookup via `users/{userId}/clients/{clientId}/documents/{docId}` or collection group queries across `documents`.)*

### 1. Client (`src/types/client.ts`)
Simplified to prioritize the client name and essential list rendering without requiring lengthy descriptions or aggregate metrics:
```typescript
export type ClientStatus = "active" | "archived";

export interface Client {
  id: string;                      // Unique ID
  name: string;                    // Client display name (e.g., "Acme Logistics LLC")
  contactPerson?: string;          // Optional contact name
  email?: string;                  // Optional contact email
  phone?: string;                  // Optional phone
  status?: ClientStatus;           // Defaults to "active"
  createdAt: string;
  updatedAt: string;
}

export interface CreateClientInput {
  name: string;
  contactPerson?: string;
  email?: string;
  phone?: string;
}
```

### 2. Project (`src/types/month-project.ts`)
Each project captures **Project Time**, **Project Type**, and **Client Name** (alongside backward-compatible period fields for the existing service adapters):
```typescript
export type ProjectType =
  | "Bookkeeping"
  | "Tax Filing"
  | "Payroll"
  | "Audit"
  | "Advisory"
  | string;

export interface MonthProject {
  id: string;                      // Unique project ID
  clientId: string;                // Parent client ID reference
  clientName: string;              // Display name of the client (e.g., "Acme Logistics LLC")
  projectTime: string;             // Project time / period (e.g., "October 2026" or "2026-10")
  projectType: ProjectType;        // Project type (e.g., "Tax Filing", "Monthly Bookkeeping")
  year?: number;                   // Retained for backward-compatible storage
  month?: number;                  // Retained for backward-compatible storage
  periodLabel: string;             // Mirrors projectTime for display compatibility
  createdAt: string;
  updatedAt: string;
}

export interface CreateMonthProjectInput {
  clientId: string;
  clientName?: string;
  projectTime: string;             // e.g., "October 2026"
  projectType: ProjectType;        // e.g., "Tax Filing"
  year?: number;
  month?: number;
}
```

### 3. File Item & Supported File Formats (`src/types/file-item.ts`)
Files belong directly to a project and support **Images**, **PDFs**, **Excel & Macro-Enabled Excel**, and **Word Documents**:

```typescript
export type SupportedFileKind =
  | "image"        // .png, .jpg, .jpeg, .webp, .gif
  | "pdf"          // .pdf
  | "excel_macro"  // .xlsm, .xlsb
  | "excel"        // .xlsx, .xls, .csv
  | "doc";         // .docx, .doc

export const ALLOWED_FILE_EXTENSIONS = [
  // Images
  ".png",
  ".jpg",
  ".jpeg",
  ".webp",
  ".gif",
  // PDFs
  ".pdf",
  // Excel & Macro-Enabled Excel
  ".xlsx",
  ".xlsm",
  ".xls",
  ".xlsb",
  ".csv",
  // Word Documents
  ".docx",
  ".doc",
] as const;

export interface FileItem {
  id: string;                      // Unique document ID ({docId})
  userId?: string;                 // Owner user ID ({userId})
  clientId: string;                // Parent client ID ({clientId})
  monthProjectId: string;          // Parent project ID ({projectId})
  name: string;                    // Primary field: Display file name (e.g., "Q3_Tax_Model.xlsm")
  url?: string;                    // Primary field: Firebase Storage URL used to display/preview the file
  downloadUrl: string;             // Alias/fallback for url used by preview & download components
  storagePath: string;             // Firebase Storage path (users/{userId}/projects/{projectId}/docs/{docId}_{fileName})
  sizeBytes: number;               // File size in bytes
  mimeType: string;                // MIME type
  uploadedBy: string;              // Uploader identifier
  uploadedAt: string;              // ISO timestamp
}

export interface UploadFileInput {
  file?: File;
  userId?: string;
  clientId: string;
  monthProjectId: string;
  name: string;
  sizeBytes: number;
  mimeType: string;
}
```

---

## 4. Firebase Storage Path Convention

Actual document binaries are stored in **Firebase Cloud Storage** using a user- and project-scoped folder structure, while their `name` and display `url` are stored in the corresponding Firestore document:

```text
users/{userId}/projects/{projectId}/docs/{docId}_{sanitizedFileName}
```

### Upload & Display Lifecycle
1. **Upload Binary to Firebase Storage**: Upload the `File` to `users/{userId}/projects/{projectId}/docs/{docId}_{sanitizedFileName}`.
2. **Resolve Display URL**: Retrieve the public/signed display URL via `getDownloadURL(storageRef)`.
3. **Save Firestore Document**: Write `{ id, name, url, downloadUrl, storagePath, ... }` to Firestore under `users/{userId}/clients/{clientId}/projects/{projectId}/documents/{docId}`.
4. **Display & Delete**: Render the file preview directly from `url` (`downloadUrl`), and use `storagePath` to delete the binary from Firebase Storage when the Firestore document is deleted.

---

## 5. Service Abstraction Contract (`src/lib/services/accounting-service.ts`)

The existing `IAccountingService` contract continues to power both `MockAccountingService` and `FirebaseAccountingService`:
* **Clients**: `getClients()`, `getClientById(id)`, `createClient(input)`, `deleteClient(id)`
* **Projects**: `getMonthProjects(clientId?)` (returns all projects for the **Projects** tab when `clientId` is omitted, or a single client's projects when `clientId` is passed), `getMonthProjectById(id)`, `createMonthProject(input)`, `deleteMonthProject(id)`
* **Files**: `getFiles(clientId, projectId)` (returns the flat list of files in the project), `uploadFile(input, onProgress?)`, `deleteFile(fileId, clientId?, projectId?)`

# Implementation Plan: User-Scoped Firestore Collections & Firebase Storage Architecture (Phase 7)

This plan outlines the numbered task groups to transition the accounting workspace to user-scoped Firestore subcollections and Firebase Cloud Storage, fulfilling the requirements defined in `requirements.md` and guided by `specs/roadmap.md`, `specs/mission.md`, and `specs/tech-stack.md`.

---

## Task Group 1: Authentication State & User Identity Management
- [x] **1.1 Firebase Auth Context & Current User Resolution**
  - Verify Firebase Authentication initialization in `src/lib/firebase/firebase.ts`.
  - Ensure `auth.currentUser` is observed via `onAuthStateChanged` within the application layout or auth provider.
  - Implement a clean Auth gate/state when running in Firebase mode: if `auth.currentUser` is null, present an unobtrusive sign-in screen or notification prompting authentication.
- [x] **1.2 Update Service Interface for User Scoping**
  - Verify `IAccountingService` contracts and adapters (`FirebaseAccountingService` and `MockAccountingService`) accept or resolve the active `userId`.
  - Pass the authenticated `userId` dynamically to all Firestore queries, document references, and storage path resolvers.

---

## Task Group 2: User-Scoped Firestore Subcollections (`users/{userId}/...`)
- [x] **2.1 Implement Subcollection Helper References**
  - Define type-safe Firestore reference helpers in `src/lib/services/firebase-accounting-service.ts`:
    - `getUserClientsRef(userId: string)` -> `collection(db, "users", userId, "clients")`
    - `getUserProjectsRef(userId: string, clientId: string)` -> `collection(db, "users", userId, "clients", clientId, "projects")`
    - `getUserDocumentsRef(userId: string, clientId: string, projectId: string)` -> `collection(db, "users", userId, "clients", clientId, "projects", projectId, "documents")`
- [x] **2.2 Refactor Client CRUD Operations**
  - Update `getClients()`, `getClientById(id)`, `createClient(input)`, and `deleteClient(id)` in `FirebaseAccountingService` to operate under `users/{userId}/clients`.
  - Ensure client creation writes document metadata to `users/{userId}/clients/{clientId}`.
- [x] **2.3 Refactor Project CRUD Operations**
  - Update `getMonthProjects(clientId?)`, `getMonthProjectById(id)`, `createMonthProject(input)`, and `deleteMonthProject(id)` to operate under `users/{userId}/clients/{clientId}/projects`.
  - Support cross-client project retrieval for the top-level **Projects** tab via user-scoped collection group query (`collectionGroup(db, "projects")` scoped to user or querying all client project subcollections).
- [x] **2.4 Refactor Document CRUD Operations**
  - Update `getFiles(clientId, projectId)` to read from `users/{userId}/clients/{clientId}/projects/{projectId}/documents`.
  - Update document creation in `uploadFile` to save `{ id, userId, clientId, monthProjectId, name, url, downloadUrl, storagePath, sizeBytes, mimeType, uploadedAt, uploadedBy }` under the subcollection.
- [x] **2.5 User-Scoped Initial Seeding**
  - Update `seedInitialData(userId: string)` to seed initial sample clients, projects, and documents directly into the active user's subcollections if their `clients` subcollection is empty.

---

## Task Group 3: Firebase Cloud Storage Path Structure & Upload Pipeline
- [x] **3.1 Storage Reference Resolver (`users/{userId}/projects/{projectId}/docs/{docId}_{fileName}`)**
  - Standardize the storage path convention:
    `users/${userId}/projects/${projectId}/docs/${docId}_${sanitizedFileName}`
  - Implement a sanitized filename utility to strip unsafe characters, spaces, or directory traversal tokens while preserving valid extensions (`.xlsm`, `.xlsx`, `.pdf`, `.docx`, etc.).
- [x] **3.2 Upload Pipeline with Resumable Upload & Display URL**
  - Implement `uploadFile` in `FirebaseAccountingService`:
    1. Create a unique `docId`.
    2. Upload the file binary via `uploadBytesResumable(storageRef, file)`.
    3. Retrieve the public display/download URL via `getDownloadURL(uploadTask.snapshot.ref)`.
    4. Set `url` and `downloadUrl` to the resolved download URL.
    5. Save the document metadata in Firestore at `users/{userId}/clients/{clientId}/projects/{projectId}/documents/{docId}`.
- [x] **3.3 Mock Service ObjectURL Parity**
  - Ensure `MockAccountingService` continues generating temporary ObjectURLs (`URL.createObjectURL(file)`) during uploads so file preview works seamlessly in local/offline mock mode.

---

## Task Group 4: Cascading Synchronized Deletions
- [x] **4.1 Document Deletion (Firestore + Storage)**
  - Implement `deleteFile(fileId, clientId, projectId)` in `FirebaseAccountingService`:
    1. Look up the document in Firestore to obtain its `storagePath`.
    2. Delete the binary object from Firebase Storage using `deleteObject(ref(storage, storagePath))`.
    3. Delete the Firestore document from `users/{userId}/clients/{clientId}/projects/{projectId}/documents/{fileId}`.
- [x] **4.2 Project Deletion (Cascade Documents + Storage Binaries)**
  - In `deleteMonthProject(id, clientId)`:
    1. Query all documents under `users/{userId}/clients/{clientId}/projects/{projectId}/documents`.
    2. Delete each file binary from Firebase Storage via `storagePath`.
    3. Batch delete all document records in Firestore.
    4. Delete the project document itself.
- [x] **4.3 Client Deletion (Cascade Projects + Documents + Storage Binaries)**
  - In `deleteClient(clientId)`:
    1. Query all projects under `users/{userId}/clients/{clientId}/projects`.
    2. For each project, delete all document binaries from Firebase Storage and document records in Firestore.
    3. Delete all project documents.
    4. Delete the client document.

---

## Task Group 5: Firestore & Storage Security Rules
- [x] **5.1 Author Declarative Firestore Rules**
  - Author `firestore.rules` enforcing strict user isolation:
    ```cel
    rules_version = '2';
    service cloud.firestore {
      match /databases/{database}/documents {
        match /users/{userId}/{document=**} {
          allow read, write: if request.auth != null && request.auth.uid == userId;
        }
      }
    }
    ```
- [x] **5.2 Author Declarative Cloud Storage Rules**
  - Author `storage.rules` enforcing user-scoped isolation for all binary objects:
    ```cel
    rules_version = '2';
    service firebase.storage {
      match /b/{bucket}/o {
        match /users/{userId}/{allPaths=**} {
          allow read, write: if request.auth != null && request.auth.uid == userId;
        }
      }
    }
    ```

---

## Task Group 6: Verification & Quality Gates
- [x] **6.1 Static Type, Lint & Build Verification**
  - Run `npx tsc --noEmit` to confirm zero TypeScript errors.
  - Run `npm run lint` to verify zero ESLint errors.
  - Run `npm run build` to verify clean Next.js 16 production compilation.
- [x] **6.2 Dual-Mode Verification**
  - Verify local development in Mock mode (instant seeding, file upload with preview, cascade deletion).
  - Verify Firebase integration (user-scoped subcollections, Cloud Storage path convention, display `url` resolution, and security rules enforcement).
- [x] **6.3 Roadmap & Documentation Sign-off**
  - Check off all Phase 7 items in `specs/roadmap.md`.

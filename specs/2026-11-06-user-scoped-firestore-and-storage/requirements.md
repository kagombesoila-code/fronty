# Requirements: User-Scoped Firestore Collections & Firebase Storage Architecture (Phase 7)

## 1. Context & Background

This specification defines **Phase 7: User-Scoped Firestore Collections & Firebase Storage Architecture** on `specs/roadmap.md`, guided by `specs/mission.md`, `specs/tech-stack.md`, and `specs/constitution.md`.

In Phases 1–6, the accounting workspace established a minimalist two-tab navigation shell (**Projects** and **Clients**), direct drill-down flows (`Client → Projects List → Documents List → File Preview`), single primary CTAs per screen, and first-class support for Images, PDFs, Macro-Enabled Excel (`.xlsm`/`.xlsx`), and Word Docs (`.docx`/`.doc`).

However, the persistence layer previously relied on root-level collections (`clients/{clientId}/...`) without strict per-user data isolation or unified storage path conventions. Phase 7 transitions the entire data model and storage pipeline to:
1. **User-Scoped Hierarchy**: Strict nesting under `users/{userId}/clients/{clientId}/projects/{projectId}/documents/{docId}`.
2. **Cloud Storage Structure**: Predictable binary storage at `users/{userId}/projects/{projectId}/docs/{docId}_{sanitizedFileName}`.
3. **Document-First Fields**: Every document record in Firestore prioritizes `name` (display title) and `url` / `downloadUrl` (Firebase Storage download URL used directly by preview components) alongside `storagePath` for deletion and metadata.
4. **Strict Authentication**: Operations require an authenticated user session (`auth.currentUser.uid`), cleanly isolating firm/user accounts and guarding all reads and writes.

---

## 2. Key Architectural Decisions (From User Consultation)

### Decision 1: Strict Auth Required
- **Decision**: All Firestore queries, writes, and Firebase Cloud Storage uploads require an active authenticated Firebase user (`auth.currentUser?.uid`). If unauthenticated, the application displays an authentication prompt / login state rather than defaulting to an unauthenticated fallback.
- **Rationale**: User selected *"Strict Auth Required"*. Ensures full enterprise data isolation, security rule compliance, and authentic multi-user segregation.

### Decision 2: Clean Cut to Nested Subcollections
- **Decision**: The service layer cuts cleanly to the nested subcollection hierarchy:
  `users/{userId}/clients/{clientId}/projects/{projectId}/documents/{docId}`.
  Seed data will be written directly into the user-scoped subcollections for the active user upon initial account setup. Legacy root collections (`/clients/...`) are completely deprecated without complex dual-read fallbacks.
- **Rationale**: User selected *"Clean Cut to Nested Subcollections"*. Prevents architectural debt and ensures uniform query patterns and clean security rules.

### Decision 3: Dual-Mode End-to-End Evals
- **Decision**: Provide comprehensive end-to-end evaluation for both Mock mode (`MockAccountingService` with local ObjectURL generation for instant previews) and Firebase mode (`FirebaseAccountingService` with live `uploadBytesResumable`, `getDownloadURL`, subcollection document creation, and synchronized file deletion).
- **Rationale**: User selected *"Dual-Mode End-to-End Evals (Recommended)"*. Ensures seamless local testing and airtight Firebase production readiness.

---

## 3. Scope & Objectives

### In-Scope
1. **User Scoping & Authentication Integration**:
   - Resolve active user via Firebase Auth (`auth.currentUser.uid`).
   - Integrate authentication state awareness in `AccountingProvider` / `useAccounting`.
   - Provide an unobtrusive auth check / sign-in screen or banner when unauthenticated in Firebase mode.
2. **User-Scoped Firestore Subcollection Hierarchy**:
   - **Clients**: `users/{userId}/clients/{clientId}`
   - **Projects**: `users/{userId}/clients/{clientId}/projects/{projectId}`
   - **Documents**: `users/{userId}/clients/{clientId}/projects/{projectId}/documents/{docId}`
   - Retain optional support for client-level documents (`users/{userId}/clients/{clientId}/documents/{docId}`).
   - Update `FirebaseAccountingService` to scope all CRUD methods under `users/{userId}`.
3. **Document Metadata & Schema Alignment**:
   - Standardize `FileItem` across all layers:
     - `name`: Display filename (e.g., `Q3_Tax_Model.xlsm`).
     - `url`: Primary Firebase Storage URL used to render/preview the document.
     - `downloadUrl`: Mirror/fallback of `url` for direct download buttons.
     - `storagePath`: Exact storage reference (`users/{userId}/projects/{projectId}/docs/{docId}_{fileName}`).
     - Metadata: `id`, `userId`, `clientId`, `monthProjectId`, `mimeType`, `sizeBytes`, `uploadedAt`, `uploadedBy`.
4. **Firebase Cloud Storage Path Structure & Upload Pipeline**:
   - Upload binary objects to `users/{userId}/projects/{projectId}/docs/{docId}_{sanitizedFileName}` using `uploadBytesResumable`.
   - Resolve display download URL via `getDownloadURL(storageRef)`.
   - Persist document record into Firestore subcollection with the resolved `url` and `storagePath`.
5. **Synchronized Cascade Deletions**:
   - Deleting a document removes both the Firestore record and the binary in Firebase Storage.
   - Deleting a project deletes its documents in Firestore and all associated files in Firebase Storage.
   - Deleting a client deletes all nested projects, documents, and Storage binaries for that client.
6. **Firestore & Cloud Storage Security Rules**:
   - Firestore rules: Match `/users/{userId}/**` allowing read/write only if `request.auth != null && request.auth.uid == userId`.
   - Storage rules: Match `/users/{userId}/**` allowing read/write only if `request.auth != null && request.auth.uid == userId`.

### Out-of-Scope
- Complex enterprise organization hierarchies (multi-firm cross-tenant sharing).
- AI automatic OCR categorization (preserving manual/flat document listing).
- Third-party cloud storage connectors (S3, Dropbox, Google Drive).

---

## 4. Domain & Data Architecture

### Firestore Path Schema
```text
users (Collection)
 └── {userId} (Document)
      └── clients (Subcollection)
           └── {clientId} (Document: { name, contactPerson, email, phone, ... })
                └── projects (Subcollection)
                     └── {projectId} (Document: { clientName, projectTime, projectType, ... })
                          └── documents (Subcollection)
                               └── {docId} (Document: { name, url, downloadUrl, storagePath, ... })
```

### Storage Path Schema
```text
users/{userId}/projects/{projectId}/docs/{docId}_{sanitizedFileName}
```

### Document Model (`FileItem`)
```typescript
export interface FileItem {
  id: string;                      // Unique document ID ({docId})
  userId?: string;                 // Owner user ID ({userId})
  clientId: string;                // Parent client ID ({clientId})
  monthProjectId: string;          // Parent project ID ({projectId})
  name: string;                    // Primary field: Display filename (e.g. "Q3_Tax_Model.xlsm")
  url?: string;                    // Primary field: Firebase Storage URL for display/preview
  downloadUrl: string;             // Mirror/fallback for direct download
  storagePath: string;             // Firebase Storage path
  sizeBytes: number;               // File size in bytes
  mimeType: string;                // File MIME type
  uploadedBy: string;              // CPA / user identifier
  uploadedAt: string;              // ISO timestamp
}
```

---

## 5. Security Rules Specification

### Firestore Rules (`firestore.rules`)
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

### Storage Rules (`storage.rules`)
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

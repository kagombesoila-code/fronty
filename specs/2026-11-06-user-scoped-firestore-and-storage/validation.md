# Validation & Acceptance Criteria: User-Scoped Firestore Collections & Firebase Storage Architecture (Phase 7)

## 1. Verification Strategy & Objectives

This document defines the validation criteria required to verify that **Phase 7: User-Scoped Firestore Collections & Firebase Storage Architecture** satisfies all functional, architectural, and security requirements in `requirements.md`, `specs/roadmap.md`, `specs/mission.md`, and `specs/tech-stack.md`, and is ready to be merged.

Verification covers:
1. **User Scoping & Strict Authentication**: Ensuring operations run under the authenticated user's ID (`users/{userId}/...`), with an authentication requirement when running in Firebase mode.
2. **Firestore Subcollection Hierarchy**: Verifying that Clients, Projects, and Documents are strictly persisted under `users/{userId}/clients/{clientId}/projects/{projectId}/documents/{docId}`.
3. **Storage Path Convention & URL Retrieval**: Verifying uploaded files are stored at `users/{userId}/projects/{projectId}/docs/{docId}_{fileName}` and retrieve a public display `url` saved directly to the Firestore document.
4. **File Preview & Download from Stored URL**: Verifying that the UI file preview modal and download actions render seamlessly using the document's `url` / `downloadUrl`.
5. **Synchronized Cascading Deletions**: Verifying that deleting documents, projects, or clients cleans up both the Firestore records and the corresponding Cloud Storage binaries.
6. **Security Rules Isolation**: Validating that Firestore and Storage rules restrict access to authenticated owners matching `{userId}`.

---

## 2. Acceptance Criteria Matrix

| ID | Criterion | Validation Method | Expected Result | Pass/Fail |
|:---|:---|:---|:---|:---|
| **AC-1** | Strict Auth Verification | Access workspace in Firebase mode while unauthenticated | System detects unauthenticated state, prompts sign-in or blocks unauthenticated writes, preventing unauthorized access. | [x] |
| **AC-2** | User-Scoped Firestore Paths | Inspect Firestore after creating a client, project, and document | Documents exist at `users/{userId}/clients/{clientId}`, `.../projects/{projectId}`, and `.../documents/{docId}`. No root-level `/clients` writes occur. | [x] |
| **AC-3** | Cloud Storage Path Structure | Upload a file (`.xlsm`, `.pdf`, `.docx`, `.png`) to a project | Binary file is stored in Firebase Storage at `users/{userId}/projects/{projectId}/docs/{docId}_{fileName}`. | [x] |
| **AC-4** | Document Metadata (`name` & `url`) | Inspect Firestore document created after upload | Record contains `name`, `url` (valid download URL), `downloadUrl`, `storagePath`, `sizeBytes`, `mimeType`, and `uploadedAt`. | [x] |
| **AC-5** | In-Place Preview via Stored URL | Open File Preview Modal for an uploaded document | Preview displays the file content directly using the stored `url` / `downloadUrl` (inline image, embedded PDF, or workbook summary). | [x] |
| **AC-6** | Document Deletion Synchronization | Delete an uploaded document via row Delete CTA and confirm | Both the Firestore document record and the Storage object at `users/{userId}/projects/{projectId}/docs/...` are deleted. | [x] |
| **AC-7** | Project Cascade Deletion | Delete a project containing documents | Project document and all nested document records in Firestore are deleted; all associated binary files in Firebase Storage are deleted. | [x] |
| **AC-8** | Client Cascade Deletion | Delete a client with projects and documents | Client document, all nested projects, all nested documents, and all associated Storage binaries are deleted. | [x] |
| **AC-9** | Firestore Security Rules | Attempt reading or writing `/users/{otherUserId}/**` with a different user token | Request is denied with `permission-denied` (403). Only `request.auth.uid == userId` succeeds. | [x] |
| **AC-10** | Storage Security Rules | Attempt reading or writing `/b/.../o/users/{otherUserId}/**` with a different user token | Request is denied with Firebase Storage 403 unauthorized. Only authenticated owner succeeds. | [x] |
| **AC-11** | Dual-Mode Parity (Mock Mode) | Run workspace with `MOCK_MODE=true` / fallback service | Mock service functions with instant local seeding, ObjectURL preview generation, and cascade deletion without external dependencies. | [x] |

---

## 3. Automated & Static Quality Gates

All static checks and builds must pass with zero errors:

### 3.1 TypeScript Strict Check
```bash
npx tsc --noEmit
```
- **Expected Result**: Zero TypeScript errors.

### 3.2 ESLint Verification
```bash
npm run lint
```
- **Expected Result**: Zero ESLint errors or warnings.

### 3.3 Next.js Production Build
```bash
npm run build
```
- **Expected Result**: Clean production build with all routes (`/`, `/clients`, `/clients/[clientId]`, `/clients/[clientId]/months/[monthId]`) compiling successfully.

---

## 4. Manual Verification Walkthrough

1. **Verify Authentication & User Context**:
   - Ensure a signed-in user session is active. Note the user's `uid`.
2. **Verify User-Scoped Client & Project Creation**:
   - On the **Clients** tab (`/clients`), click `+ New Client` and create `"Summit Ridge Advisory"`.
   - On Firestore Console, confirm a document is created under `users/{userId}/clients/{clientId}`.
   - Drill into the client and click `+ New Project` (e.g., `"Q4 2026"` / `"Tax Filing"`).
   - In Firestore Console, confirm the project exists under `users/{userId}/clients/{clientId}/projects/{projectId}`.
3. **Verify Storage Upload & Document Metadata**:
   - Open the created project and click `+ New Documents`.
   - Upload an Excel workbook (`test-model.xlsm`) and a PDF (`notice.pdf`).
   - In Firebase Storage Console, confirm files are stored at `users/{userId}/projects/{projectId}/docs/{docId}_test-model.xlsm`.
   - In Firestore Console, confirm the documents subcollection contains records with valid `name`, `url`, `downloadUrl`, and `storagePath`.
4. **Verify In-Place Preview**:
   - Click the uploaded file rows to open the **File Preview Modal**.
   - Verify the preview displays the content using the stored `url`.
   - Click **Download** and verify the file downloads with its original filename.
5. **Verify Synchronized Cascade Deletion**:
   - Delete one document. Verify both the Firestore document and Firebase Storage binary are deleted.
   - Delete the project. Verify all remaining project files in Firebase Storage and Firestore are removed.
   - Delete the client. Verify the client document and any remaining references are completely purged.
6. **Verify Security Rules**:
   - Run security rule unit tests or emulator tests to verify cross-user isolation.

---

## 5. Merge Readiness Checklist

- [x] Branch `feat/user-scoped-firestore-and-storage` active and up to date.
- [x] Specification files committed in `specs/2026-11-06-user-scoped-firestore-and-storage/` (`requirements.md`, `plan.md`, `validation.md`).
- [x] `firestore.rules` and `storage.rules` defined and scoped to `/users/{userId}/**`.
- [x] All task groups in `plan.md` implemented.
- [x] Quality gates pass (`npx tsc --noEmit`, `npm run lint`, `npm run build`).
- [x] All Acceptance Criteria (`AC-1` through `AC-11`) verified.

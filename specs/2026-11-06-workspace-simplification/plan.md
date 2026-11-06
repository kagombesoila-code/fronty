# Implementation Plan: Workspace Simplification & High-Fidelity Redesign (Phase 6)

This plan breaks **Phase 6: Workspace Simplification & High-Fidelity Redesign** into numbered task groups aligned with `specs/roadmap.md`, `specs/mission.md`, `specs/tech-stack.md`, and `specs/constitution.md`.

---

## Task Group 1: Domain Types, File Format Support & Service Adapter Updates
- [x] **1.1 Simplify `Client` & `MonthProject` Domain Models**
  - Update `src/types/client.ts` so `CreateClientInput` requires only `name: string` while making `contactPerson`, `email`, `phone`, `taxId`, `fiscalYearEnd`, `status`, and `notes` optional.
  - Update `src/types/month-project.ts` to add `ProjectType`, `clientName: string`, `projectTime: string`, and `projectType: ProjectType` to `MonthProject` and `CreateMonthProjectInput`, while preserving optional backward-compatible fields (`year`, `month`, `periodLabel`, `periodKey`, `status`, `fileCounts`).
- [x] **1.2 Expand Supported File Types (`.xlsm`, `.xlsb`, `.docx`, `.doc`, `.webp`, `.gif`)**
  - Update `src/types/file-item.ts` to define `SupportedFileKind` (`"image" | "pdf" | "excel_macro" | "excel" | "doc"`) and `ALLOWED_FILE_EXTENSIONS` (`.png`, `.jpg`, `.jpeg`, `.webp`, `.gif`, `.pdf`, `.xlsx`, `.xlsm`, `.xls`, `.xlsb`, `.csv`, `.docx`, `.doc`), making `category` optional on `UploadFileInput` (defaulting to `"general"` internally for storage compatibility).
  - Update `src/lib/file-utils.ts` to validate all new extensions, infer MIME types for Macro-Enabled Excel (`.xlsm`, `.xlsb`) and Word Documents (`.doc`, `.docx`), and return clean file kind metadata (`badge`, `label`, `kind`).
- [x] **1.3 Update Seed Data, Mock Service & Firebase Service**
  - Update `src/lib/services/seed-data.ts` so initial projects include explicit `clientName`, `projectTime` (e.g., `"October 2026"`, `"Q3 2026"`, `"September 2026"`), and `projectType` (`"Tax Filing"`, `"Monthly Bookkeeping"`, `"Payroll"`, `"Audit"`), and seed files include `.xlsm` (Macro Excel), `.pdf`, `.docx` (Word Document), `.png` (Image), and `.xlsx` (Excel).
  - Update `src/lib/services/mock-accounting-service.ts` and `src/lib/services/firebase-accounting-service.ts` so:
    - `createClient` populates sensible defaults for optional fields.
    - `createMonthProject` persists `clientName`, `projectTime`, and `projectType` (and derives fallback `year`/`month`/`periodLabel`).
    - `getMonthProjects(clientId?)` returns all projects sorted newest-first when `clientId` is omitted (hydrating `clientName` from the client map if needed), or filters by `clientId` when provided.
    - `getFiles(clientId, monthProjectId)` returns the flat list of all files in the project when `category` is omitted.

---

## Task Group 2: Two-Tab Navigation Shell & High-Fidelity Layout Foundation
- [x] **2.1 Two-Tab Top Header (`Projects` | `Clients`) & App Shell**
  - Refactor `src/components/layout/header.tsx` and `src/components/layout/app-shell.tsx` to remove the multi-section sidebar and secondary utility clutter.
  - Implement a crisp top navigation bar on `#FFFFFF` with a `1px` `#E4E4E7` bottom border, the `LedgerFlow` brand link on the left, and two top-level tabs: **Projects** (`/`) and **Clients** (`/clients`).
  - Enforce the constitution's container layout: `#FAFAFA` page background, single balanced container (`max-w-4xl mx-auto px-6 py-10`), equal outer margins, and zero gradients or drop shadows.

---

## Task Group 3: Projects Tab (`/`) & "+ New Project" Modal
- [x] **3.1 Create New Project Modal (`Client Name`, `Project Time`, `Project Type`)**
  - Update/create `src/components/months/add-month-project-modal.tsx`:
    - **Client Name**: Select dropdown of existing clients (pre-selected and locked when opened from a specific client's page; selectable when opened from the top-level Projects tab).
    - **Project Type**: Guided preset pills/options (`"Tax Filing"`, `"Monthly Bookkeeping"`, `"Payroll"`, `"Audit"`, `"Advisory"`) plus custom project type input.
    - **Project Time**: Flexible text input (e.g., `"October 2026"`, `"Q4 2026"`, `"2026-10"`) with quick period suggestions.
- [x] **3.2 Delete Project Confirmation Modal**
  - Create a clean confirmation modal (`src/components/months/delete-project-modal.tsx`) warning that deleting the project removes it and its associated documents, calling `deleteMonthProject(project.id)` on confirmation.
- [x] **3.3 All Projects List View (`src/app/page.tsx`)**
  - Replace the old redirect/dashboard on `src/app/page.tsx` with the **Projects Tab** view:
    - Page header with `h1` `"Projects"` and single primary CTA **`+ New Project`**.
    - Uniform single-column list (`bg-white border border-zinc-200 divide-y divide-zinc-200`) where each row displays `Client Name · Project Type`, right-aligned `Project Time` (`tabular-nums`), a quiet `Delete` button, and a row chevron `->`.
    - Clicking a project row navigates to `/clients/[clientId]/months/[monthId]`.

---

## Task Group 4: Clients Tab (`/clients`) & Client Detail Drill-Down (`/clients/[clientId]`)
- [x] **4.1 Simplified Clients List (`src/app/clients/page.tsx`) & Name-First "+ New Client" Modal**
  - Create `/clients` route (`src/app/clients/page.tsx`) rendering the simplified Clients view:
    - Page header with `h1` `"Clients"` and single primary CTA **`+ New Client`**.
    - Uniform single-column list of clients showing `Client Name`, right-aligned project count (`"X projects"`), a quiet `Delete` button (opening `DeleteClientModal`), and a chevron `->`.
    - Remove all KPI metric bars, status filter tabs, grid/table toggles, and tax ID clutter.
  - Simplify `src/components/clients/add-client-modal.tsx` and `client-form.tsx` to a clean Name-First modal (`Client Name` required; optional `Contact Person`, `Email`, `Phone`).
- [x] **4.2 Simplified Client Detail View (`src/app/clients/[clientId]/page.tsx`)**
  - Refactor `src/components/clients/client-detail-dashboard.tsx` (and `src/app/clients/[clientId]/page.tsx`):
    - Remove `ClientProfileHeader` and `ClientMetricsBar`.
    - Render a quiet `<- Clients` back link, `h1` with the Client's Name, and the single primary CTA **`+ New Project`** (scoped to this client).
    - Render the uniform list of projects belonging to this client (`Project Type` on the left, `Project Time` and `Delete` action on the right).
    - Clicking any project row navigates to `/clients/[clientId]/months/[monthId]`.

---

## Task Group 5: Nested Project View (`/clients/[clientId]/months/[monthId]`), "+ New Documents" & File Preview
- [x] **5.1 Flat Project Documents List (`src/components/months/month-workspace.tsx`)**
  - Refactor `MonthWorkspace` to remove the 6-category folder accordion (`CategoryFolderExplorer`), category filter pills, and period status lock dropdowns.
  - Render a quiet back link (`<- [Client Name]`), `h1` `[Project Type] · [Project Time]`, and the single primary CTA **`+ New Documents`**.
  - Display all documents in the project as a uniform flat list (`bg-white border border-zinc-200 divide-y divide-zinc-200`):
    - Each row displays a crisp file format badge (`XLSM`, `XLSX`, `PDF`, `DOCX`, `IMG`, `CSV`), the document filename, secondary kind label (`Macro Excel`, `Spreadsheet`, `PDF Document`, `Word Document`, `Image`), formatted file size (`tabular-nums`), and a quiet **Delete** button (opening `DeleteFileModal`).
    - Clicking a document row opens `FilePreviewModal`.
- [x] **5.2 "+ New Documents" Upload Modal (`src/components/files/upload-files-modal.tsx`)**
  - Streamline `UploadFilesModal` and `FileDropzone` to remove the mandatory category selector dropdown and notes clutter.
  - Accept and validate Images (`.png`, `.jpg`, `.jpeg`, `.webp`, `.gif`), PDFs (`.pdf`), Excel & Macro-Enabled Excel (`.xlsx`, `.xlsm`, `.xls`, `.xlsb`, `.csv`), and Word Docs (`.docx`, `.doc`), showing real-time upload progress and immediately adding uploaded files to the project's flat document list.
- [x] **5.3 Multi-Format File Preview Modal (`src/components/files/file-preview-modal.tsx`)**
  - Enhance `FilePreviewModal` to provide clean, high-fidelity previews for all supported formats:
    - **Images (`.png`, `.jpg`, `.jpeg`, `.webp`, `.gif`)**: Inline `<img>` preview (with crisp document scan preview fallback for seeded items).
    - **PDFs (`.pdf`)**: Embedded PDF viewer (`<iframe>`) or structured tax/accounting form preview for seeded items.
    - **Excel & Macro-Enabled Excel (`.xlsm`, `.xlsb`, `.xlsx`, `.xls`, `.csv`)**: Structured spreadsheet & VBA macro module summary preview table + direct **Download** action.
    - **Word Documents (`.docx`, `.doc`)**: Clean formatted document page preview + direct **Download** action.

---

## Task Group 6: Quality Gates & Verification
- [x] **6.1 Static Type, Lint & Build Verification**
  - Run `npx tsc --noEmit` to verify zero TypeScript errors.
  - Run `npm run lint` to verify zero ESLint errors.
  - Run `npm run build` to verify clean Next.js 16 production compilation across `/`, `/clients`, `/clients/[clientId]`, and `/clients/[clientId]/months/[monthId]`.
- [x] **6.2 Interactive Browser & Visual Verification**
  - Verify all acceptance criteria in `specs/2026-11-06-workspace-simplification/validation.md` and update checkboxes in `specs/roadmap.md`.

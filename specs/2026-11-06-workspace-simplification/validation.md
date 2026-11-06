# Validation & Acceptance Criteria: Workspace Simplification & High-Fidelity Redesign (Phase 6)

## 1. Verification Strategy & Objectives

This document defines the validation criteria required to verify that **Phase 6: Workspace Simplification & High-Fidelity Redesign** satisfies all functional, architectural, and visual requirements in `requirements.md`, `specs/mission.md`, `specs/tech-stack.md`, and `specs/constitution.md`, and is ready to be merged.

Verification covers:
1. **Two-Tab Top-Level Navigation**: Effortless switching between **Projects** (`/`) and **Clients** (`/clients`) with zero sidebar/KPI clutter.
2. **Single Primary CTA Rule**: Strictly one primary CTA per screen (`+ New Project` on `/`, `+ New Client` on `/clients`, `+ New Project` on `/clients/[clientId]`, and `+ New Documents` on `/clients/[clientId]/months/[monthId]`).
3. **Project Creation & Deletion**: Creating a project with **Client Name**, **Project Time**, and **Project Type**, and deleting any project with confirmation.
4. **Client Creation, Drill-Down & Deletion**: Creating a client via the minimal Name-First modal, drilling into a client to see only its projects, and deleting any client with confirmation.
5. **Direct Project Documents, Multi-Format Upload & In-Place Preview**: Viewing a flat list of files inside a project, uploading Images, PDFs, Macro-Enabled Excel (`.xlsm`/`.xlsx`), and Word Docs (`.docx`/`.doc`) via `+ New Documents`, deleting any document, and clicking any file row to open its in-place preview.

---

## 2. Acceptance Criteria Matrix

| ID | Criterion | Validation Method | Expected Result | Pass/Fail |
|:---|:---|:---|:---|:---|
| **AC-1** | Two-Tab Top Header (`Projects` \| `Clients`) & De-bloated Chrome | Open `/` and `/clients` | Top bar displays `LedgerFlow` and two tabs (`Projects`, `Clients`). No sidebar, no aggregate file count banners, no aggregate tax widgets, no KPI bars, and no lengthy client descriptions exist on any screen. | [x] |
| **AC-2** | Projects Tab (`/`) & Single Primary CTA | Inspect `/` | Displays `h1` `"Projects"`, single primary CTA **`+ New Project`**, and a uniform list of all projects showing Client Name, Project Type, Project Time, and a Delete action per row. | [x] |
| **AC-3** | Create New Project (`Client Name`, `Project Time`, `Project Type`) | Click `+ New Project` on `/` or `/clients/[clientId]`, select/confirm Client Name, choose Project Type (e.g. `"Tax Filing"`), enter Project Time (e.g. `"November 2026"`), and submit | Project is created via `IAccountingService`, appears immediately in the projects list with its Client Name, Project Type, and Project Time, and shows a confirmation toast. | [x] |
| **AC-4** | Delete Project with Confirmation | Click the Delete button on any project row and confirm in the modal | Project and its associated files are deleted from the store/service, the row disappears immediately, and a toast confirms deletion. | [x] |
| **AC-5** | Clients Tab (`/clients`), `+ New Client`, & Delete Client | Open `/clients`, click `+ New Client` to add a client by name, and test deleting a client | `/clients` shows a clean list of client names with project counts, single primary CTA **`+ New Client`**, and per-row Delete action with cascading cleanup confirmation. | [x] |
| **AC-6** | Client Detail View (`/clients/[clientId]`) | Click any client row on `/clients` | Displays `<- Clients` back link, the client's name, single primary CTA **`+ New Project`** (pre-bound to that client), and the uniform list of projects belonging to that client. | [x] |
| **AC-7** | Nested Project View (`/clients/[clientId]/months/[monthId]`) Flat File List | Click any project from `/` or `/clients/[clientId]` | Opens the project's flat document list (no 6-category accordion maze) with `h1` `[Project Type] · [Project Time]`, single primary CTA **`+ New Documents`**, and per-row Delete action. | [x] |
| **AC-8** | `+ New Documents` Multi-Format Upload | Click `+ New Documents` and upload `.png`/`.jpg`, `.pdf`, `.xlsm`/`.xlsx`, and `.docx` files | Modal validates and uploads all supported formats (Images, PDFs, Macro-Enabled Excel, Word Docs) and adds them directly to the project's document list. | [x] |
| **AC-9** | In-Place File Preview Modal | Click on an Image, PDF, Macro Excel (`.xlsm`), or Word Document (`.docx`) row in the project file list | Opens the File Preview Modal displaying an inline image preview, embedded PDF preview, structured Macro Excel workbook preview, or Word document preview, along with a working Download button. | [x] |

---

## 3. Automated & Static Quality Gates

All static checks and production builds must pass with zero errors before merging:

### 3.1 TypeScript Strict Check
```bash
npx tsc --noEmit
```
- **Expected**: Zero TypeScript errors.

### 3.2 ESLint Check
```bash
npm run lint
```
- **Expected**: Zero ESLint errors or warnings.

### 3.3 Production Build Check
```bash
npm run build
```
- **Expected**: Clean Next.js 16 production compilation across `/`, `/clients`, `/clients/[clientId]`, and `/clients/[clientId]/months/[monthId]`.

---

## 4. Manual Verification Walkthrough

1. **Verify Two-Tab Navigation & Projects View (`/`)**:
   - Start the dev server (`npm run dev`) and open `http://localhost:3000/`.
   - Confirm the top header shows only `LedgerFlow` and the **Projects** | **Clients** tabs.
   - Confirm `/` displays the uniform list of projects with **Client Name**, **Project Type**, and **Project Time**, and the single **`+ New Project`** CTA.
2. **Verify Creating a Project**:
   - Click **`+ New Project`**, select a client, select `"Tax Filing"`, enter `"November 2026"`, and submit.
   - Confirm the new project appears at the top of the list.
3. **Verify Clients Tab (`/clients`) & Drill-Down (`/clients/[clientId]`)**:
   - Click the **Clients** tab in the header.
   - Confirm `/clients` lists client names cleanly with **`+ New Client`** as the single CTA.
   - Click **`+ New Client`**, enter `"Horizon Partners LLP"`, and confirm creation.
   - Click `"Acme Logistics LLC"` to open `/clients/client-acme`. Confirm only the client name, **`+ New Project`**, and Acme's projects list are displayed.
4. **Verify Project Documents List, `+ New Documents` & File Previews**:
   - Click on Acme's `"Tax Filing · October 2026"` project.
   - Confirm a flat list of documents is displayed with `.xlsm`, `.pdf`, `.docx`, and `.png` items and **`+ New Documents`** as the single primary CTA.
   - Click each file row to verify the **File Preview Modal** renders previews for Macro Excel (`.xlsm`), PDF (`.pdf`), Word Docs (`.docx`), and Images (`.png`).
   - Click **`+ New Documents`** and upload a file to confirm it appears immediately in the flat list.
   - Test deleting a document, project, and test client via their row Delete buttons and confirmation modals.

---

## 5. Merge Readiness Checklist
- [x] Branch `feat/workspace-simplification` created and active.
- [x] Specification files created in `specs/2026-11-06-workspace-simplification/` (`requirements.md`, `plan.md`, `validation.md`).
- [x] All task groups in `plan.md` implemented and checked off.
- [x] `npx tsc --noEmit`, `npm run lint`, and `npm run build` pass with zero errors.
- [x] All Acceptance Criteria (`AC-1` through `AC-9`) verified.

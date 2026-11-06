# Requirements: Workspace Simplification & High-Fidelity Redesign (Phase 6)

## 1. Context & Background

This feature represents **Phase 6: Workspace Simplification & High-Fidelity Redesign** on `specs/roadmap.md`, governed by `specs/mission.md`, `specs/tech-stack.md`, and `specs/constitution.md`.

Phases 1–5 established the Next.js 16 (App Router), React 19, Tailwind CSS v4, and dual-mode service layer (`IAccountingService` backed by `MockAccountingService` and `FirebaseAccountingService`). However, earlier iterations accumulated dashboard bloat: multi-card KPI bars (`client-metrics-bar`), lengthy client profile headers (`client-profile-header`), synthetic tax/status badges, multi-section sidebars, and a mandatory 6-category accordion maze before reaching a project's files.

Phase 6 strips away this visual and structural clutter and replaces it with a **Quiet Editorial Utility** aesthetic (`#FAFAFA` canvas, `#FFFFFF` surfaces, `1px` `#E4E4E7` hairline dividers, `#18181B` ink typography, zero gradients/shadows) built around:
1. **Two Top-Level Tabs**: **Projects** (`/`) and **Clients** (`/clients`).
2. **Strictly One Primary Call-To-Action (CTA) Per Screen**:
   - **Projects Tab (`/`)**: `+ New Project`
   - **Clients Tab (`/clients`)**: `+ New Client`
   - **Client Detail View (`/clients/[clientId]`)**: `+ New Project`
   - **Nested Project View (`/clients/[clientId]/months/[monthId]`)**: `+ New Documents`
3. **Predictable Drill-Down Hierarchy**:
   - `Clients Tab` → `Client Detail (Projects List)` → `Project Detail (Documents List)` → `File Preview Modal`
   - Or directly from `Projects Tab` → `Project Detail (Documents List)` → `File Preview Modal`
4. **Universal Delete Actions with Confirmation**:
   - Every Client row, Project row, and Document row includes an accessible delete action with confirmation.
5. **First-Class Support & Previews for Accounting File Formats**:
   - **Images**: `.png`, `.jpg`, `.jpeg`, `.webp`, `.gif`
   - **PDFs**: `.pdf`
   - **Excel & Macro-Enabled Excel**: `.xlsx`, `.xlsm`, `.xls`, `.xlsb`, `.csv`
   - **Word Documents (Docs)**: `.docx`, `.doc`

---

## 2. Scope & Objectives

### In-Scope
1. **Two-Tab Top Navigation Shell (`Projects` | `Clients`)**:
   - Replace the multi-section sidebar and cluttered top bar with a clean, balanced top header bar containing the workspace brand (`LedgerFlow`) and the two primary tabs: **Projects** (`/`) and **Clients** (`/clients`).
   - Apply equal outer horizontal margins, a unified max-width container, generous whitespace multiples (`16px`, `24px`, `32px`, `48px`), and `1px` hairline structural borders (`#E4E4E7`).
   - Remove aggregate file counters, aggregate tax widgets, multi-card KPI bars, and lengthy client profile banners across all views.
2. **Domain & Service Contract Updates (`Client`, `MonthProject`, `FileItem`)**:
   - Extend `MonthProject` and `CreateMonthProjectInput` in `src/types/month-project.ts` to support `clientName`, `projectTime` (e.g., `"October 2026"`, `"Q4 2026"`, `"2026-10"`), and `projectType` (e.g., `"Tax Filing"`, `"Monthly Bookkeeping"`, `"Payroll"`, `"Audit"`, `"Advisory"`) while maintaining backward compatibility with existing `year`, `month`, and `periodLabel` fields in `MockAccountingService` and `FirebaseAccountingService`.
   - Simplify `Client` and `CreateClientInput` in `src/types/client.ts` so `name` is the primary required field and contact fields (`contactPerson`, `email`, `phone`) are optional and unobtrusive.
   - Update `src/types/file-item.ts` and `src/lib/file-utils.ts` to support `.xlsm`, `.xlsb`, `.xlsx`, `.xls`, `.csv`, `.pdf`, `.docx`, `.doc`, `.png`, `.jpg`, `.jpeg`, `.webp`, and `.gif`, and allow files to be uploaded and listed directly inside a project without requiring a mandatory 6-category folder selection.
3. **Projects Tab (`/`) & "+ New Project" Flow**:
   - Render all projects across clients in a uniform single-column list displaying **Client Name**, **Project Type**, **Project Time**, and a quiet **Delete** button (with confirmation modal).
   - Clicking any project row navigates directly to `/clients/[clientId]/months/[monthId]`.
   - Clicking **`+ New Project`** opens the Create New Project modal capturing:
     1. **Client Name** (dropdown of existing clients)
     2. **Project Type** (guided presets: `"Tax Filing"`, `"Monthly Bookkeeping"`, `"Payroll"`, `"Audit"`, `"Advisory"`, plus custom type input)
     3. **Project Time** (flexible time input with quick period suggestions, e.g., `"October 2026"`, `"Q4 2026"`, `"FY 2026"`)
4. **Clients Tab (`/clients`) & Client Drill-Down (`/clients/[clientId]`)**:
   - **Clients List (`/clients`)**: Uniform list of clients showing Client Name, project count metadata, and a **Delete** action (with confirmation modal warning about cascading project/file cleanup).
   - **Single Main CTA on `/clients`**: **`+ New Client`** opening a minimal Name-First modal (`Client Name` required, optional contact person/email/phone).
   - **Client Detail View (`/clients/[clientId]`)**: Minimal `<- Clients` back link, the Client Name (`h1`), the single primary CTA **`+ New Project`** (pre-bound to this client), and the uniform list of projects belonging to this client (each with a **Delete** action and click-through to the project's documents).
5. **Nested Project View (`/clients/[clientId]/months/[monthId]`): Flat Documents List, "+ New Documents" CTA & File Preview**:
   - Minimal back link (`<- [Client Name]`), project header (`[Project Type] · [Project Time]`), and the single primary CTA **`+ New Documents`**.
   - Flat, scannable list of all files in the project (no 6-category accordion maze or status lock blockers). Each file row shows a clean file-format badge/icon (`IMG`, `PDF`, `XLSM`, `XLSX`, `DOCX`), filename, file type label, formatted byte size (`tabular-nums`), and a **Delete** button (with confirmation modal).
   - **`+ New Documents` Modal**: Clean drag-and-drop and click-to-browse uploader accepting Images (`.png`, `.jpg`, `.jpeg`, `.webp`, `.gif`), PDFs (`.pdf`), Excel & Macro-Enabled Excel (`.xlsx`, `.xlsm`, `.xls`, `.xlsb`, `.csv`), and Word Docs (`.docx`, `.doc`), with real-time upload progress and validation.
   - **File Preview Modal**: Clicking any file row opens an in-place Preview Modal:
     - **Images**: Live inline `<img>` preview (or rich visual preview for seeded records).
     - **PDFs**: Embedded PDF viewer (`<iframe>` / `<object>`) with fallback document preview.
     - **Excel & Macro-Enabled Excel (`.xlsm`, `.xlsb`, `.xlsx`, `.xls`, `.csv`)**: Structured workbook / macro-sheet preview summary table + direct **Download** action.
     - **Word Documents (`.docx`, `.doc`)**: Structured document summary preview + direct **Download** action.

### Out-of-Scope
- Aggregate firm-wide KPI counters, tax payable estimators, or multi-axis analytics charts.
- Mandatory 6-folder category trees or period close guard workflows in the UI.
- AI OCR document parsing.

---

## 3. Key Architectural & UX Decisions

### Decision 1: Minimal Two-Tab Shell & Name-First Client Modal
- **Decision**: Use a top header bar with **Projects** (`/`) and **Clients** (`/clients`) tabs, strictly one primary CTA per screen, and a minimal `+ New Client` modal where **Client Name** is required and basic contact details (`contactPerson`, `email`, `phone`) are optional—removing all KPI bars, status filter toolbars, and profile banners.
- **Rationale**: User selected *"Minimal Two-Tab & Name-First Client (Recommended)"*. This eliminates dashboard noise and honors the constitution's Radical Simplicity and Quiet Editorial Utility rules.

### Decision 2: Guided Presets + Flexible Time in "+ New Project" Modal
- **Decision**: The `+ New Project` modal provides a **Client Name** selector (automatically pre-selected/locked when opened from `/clients/[clientId]`), guided **Project Type** presets (`"Tax Filing"`, `"Monthly Bookkeeping"`, `"Payroll"`, `"Audit"`, `"Advisory"`, plus custom entry), and a flexible **Project Time** input (e.g., `"October 2026"`, `"Q4 2026"`, `"2026-10"`).
- **Rationale**: User selected *"Guided Presets + Flexible Time (Recommended)"*. Accountants can create standard engagements in seconds while retaining flexibility for quarterly, annual, or ad-hoc periods.

### Decision 3: Flat Project File List + Rich Preview Modal
- **Decision**: Inside `/clients/[clientId]/months/[monthId]`, render a flat, uniform list of project documents with a single **`+ New Documents`** CTA modal supporting Images, PDFs, Excel/Macro-Enabled Excel (`.xlsx`, `.xlsm`, `.xls`, `.xlsb`, `.csv`), and Word Docs (`.docx`, `.doc`). Clicking any file row opens an in-place **File Preview Modal** with live Image/PDF rendering, structured workbook/document previews for `.xlsm`/`.xlsx`/`.docx`, and a direct download button.
- **Rationale**: User selected *"Flat List + Rich Preview Modal (Recommended)"*. Removes the multi-folder category maze so files are immediately visible and previewable in one click.

---

## 4. Detailed Functional Specifications

### 4.1 Visual & Structural Standards (`specs/constitution.md`)
- **Color Palette**:
  - Canvas background: `#FAFAFA` (`bg-[#FAFAFA]`)
  - Surface (lists, modals): `#FFFFFF` (`bg-white`)
  - Row hover / subtle fill: `#F4F4F5` (`hover:bg-zinc-100/80` / `bg-zinc-100`)
  - Primary ink text: `#18181B` (`text-zinc-900`)
  - Secondary metadata text: `#71717A` (`text-zinc-500`)
  - Hairline dividers: `1px solid #E4E4E7` (`border-zinc-200`)
  - Primary CTA button: Solid dark ink `#18181B` (`bg-zinc-900 text-white hover:bg-zinc-800`)
- **Anti-Slop Enforcement**:
  - Zero gradients, zero resting drop shadows on list containers, zero glassmorphism, zero uppercase tracked-out eyebrow labels above headings, and uniform row heights (`py-4 px-5`) across all lists.

### 4.2 Route & Screen Specifications
1. **Top Navigation Header (`src/components/layout/header.tsx` & `app-shell.tsx`)**:
   - Left: Brand wordmark (`LedgerFlow`) linking to `/`.
   - Right/Center: Two navigation tabs—`Projects` (active on `/` and when viewing a project from `/`) and `Clients` (active on `/clients` and `/clients/[clientId]`).
   - Balanced max-width container (`max-w-4xl mx-auto px-6 py-10`).
2. **Projects Tab (`src/app/page.tsx`)**:
   - Header: `h1` `"Projects"` on the left, **`+ New Project`** button on the right.
   - List: Uniform rows for every project across all clients.
     - Left: `Client Name · Project Type` (or `Project Type` primary with `Client Name` clearly paired).
     - Right: `Project Time` (`tabular-nums`), a quiet `Delete` icon/button (stops propagation and opens Delete Project confirmation), and a subtle chevron `->`.
   - Empty State: Clean bordered surface with a prompt to create the first project.
3. **Clients Tab (`src/app/clients/page.tsx`)**:
   - Header: `h1` `"Clients"` on the left, **`+ New Client`** button on the right.
   - List: Uniform rows for every client.
     - Left: `Client Name` (`font-medium text-zinc-900`).
     - Right: Project count (`"2 projects"`, `tabular-nums`), `Delete` button (opens Delete Client confirmation), and chevron `->`.
4. **Client Detail View (`src/app/clients/[clientId]/page.tsx`)**:
   - Back link: `<- Clients` linking to `/clients`.
   - Header: `h1` `[Client Name]` on the left, **`+ New Project`** button on the right.
   - List: Uniform rows for that client's projects showing `Project Type` on the left, `Project Time` and `Delete` action on the right.
   - Clicking a project row navigates to `/clients/[clientId]/months/[monthId]`.
5. **Nested Project View (`src/app/clients/[clientId]/months/[monthId]/page.tsx`)**:
   - Back link: `<- [Client Name]` linking to `/clients/[clientId]` (or `<- Projects` if navigated from `/`).
   - Header: `h1` `[Project Type] · [Project Time]` on the left, **`+ New Documents`** button on the right.
   - List: Uniform rows for all files in the project.
     - Left: Crisp file-kind badge (`IMG`, `PDF`, `XLSM`, `XLSX`, `CSV`, `DOCX`, `DOC`) + `file.name`.
     - Right: Kind label (`Macro Excel`, `Spreadsheet`, `PDF Document`, `Word Document`, `Image`), formatted size (`1.4 MB`), and `Delete` button (opens Delete Document confirmation).
   - Clicking anywhere on a file row (outside the Delete button) opens the **File Preview Modal**.

---

## 5. Non-Functional Requirements
- **Dual-Adapter Compatibility**: Both `MockAccountingService` and `FirebaseAccountingService` must seamlessly support `getMonthProjects()` (with or without `clientId`), `projectTime`, `projectType`, `clientName`, and flat project file queries/uploads/deletions.
- **Seed Data Realism**: Seed data in `src/lib/services/seed-data.ts` must include realistic `projectTime`, `projectType`, `clientName`, and sample files across all required formats (`.xlsm`, `.pdf`, `.docx`, `.png`, `.xlsx`) so the File Preview Modal can be verified immediately out of the box.
- **Strict TypeScript & Build Cleanliness**: Zero errors under `npx tsc --noEmit`, `npm run lint`, and `npm run build`.

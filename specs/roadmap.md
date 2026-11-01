# Implementation Roadmap (Frontend)

This roadmap details the development of the **frontend workspace** for accounting firms, organized into **5 micro-phases** of work. 

> **Scope Note**: 
> * Backend (Firebase Firestore / Storage) is developed in a separate project and will be integrated into this repository when ready.
> * AI features are deferred and excluded from this roadmap.
> * The frontend utilizes a typed service abstraction layer (`IAccountingService`) with a reactive mock store to allow complete, functional UI development and testing.

---

## Phase 1: Frontend Foundation, Design System & Service Contracts

**Goal**: Establish UI primitives, layout shell, TypeScript domain types, and the mock service abstraction matching the target Firestore schema.

### Micro-Steps
* [x] **1.1 UI Dependencies & Utilities**
  * Install `lucide-react`, `clsx`, `tailwind-merge`, and `sonner`.
  * Configure helper utilities (`cn` class combiner).
* [x] **1.2 TypeScript Domain Models & Contracts**
  * Create `src/types/client.ts` (`Client`, `CreateClientInput`, `UpdateClientInput`).
  * Create `src/types/month-project.ts` (`MonthProject`, `CreateMonthProjectInput`, `MonthProjectStatus`).
  * Create `src/types/file-item.ts` (`FileItem`, `FileCategory`, `CategoryMeta`, `UploadFileInput`).
* [x] **1.3 Accounting Service Abstraction & Mock Store**
  * Define `IAccountingService` in `src/lib/services/accounting-service.ts`.
  * Implement `MockAccountingService` initialized with realistic accounting seed data (sample clients, sample monthly projects, sample categorized files).
  * Expose an active service instance or React context provider.
* [x] **1.4 Application Shell & Navigation Layout**
  * Build persistent accounting firm sidebar (Client directory, active client indicator, firm branding).
  * Build top navigation bar with dynamic breadcrumbs (`Clients > Acme Corp > October 2026`).
  * Mount Sonner toast notifications provider in `app/layout.tsx`.

### Deliverables & Acceptance Criteria
* App compiles cleanly with zero TypeScript errors.
* Persistent layout renders with sidebar and responsive top bar.
* Mock service provides instant data retrieval for initial development.

---

## Phase 2: Client (User) Management UI & CRUD

**Goal**: Build complete client management workflows allowing accountants to list, search, view, create, edit, and delete client profiles.

### Micro-Steps
* [x] **2.1 Client Directory Page (`/` or `/clients`)**
  * Client list rendered in both table and card views.
  * Search bar to instantly filter clients by name, contact person, or tax ID.
  * Filter pills for status (`All`, `Active`, `Archived`).
  * Quick summary stats (total clients, active clients).
* [x] **2.2 "Add Client" Modal & Form**
  * Accessible modal dialog.
  * Inputs: Business Name, Contact Person, Email, Phone, Tax ID (EIN), Fiscal Year End, Notes.
  * Validation with immediate field feedback.
  * Success toast notification upon client creation.
* [x] **2.3 "Edit Client" Modal**
  * Pre-populated form to update client details.
  * Ability to switch status between `Active` and `Archived`.
* [x] **2.4 Delete Client Confirmation Dialog**
  * Destructive action confirmation dialog with explicit warning about cascading removal of month projects and files.
  * Remove client from service store and show success toast.

### Deliverables & Acceptance Criteria
* Accountant can view all clients and filter them dynamically.
* Creating a client adds it to the list immediately with feedback.
* Editing updates the client's information reactively.
* Deleting a client removes it from view with a confirmation prompt.

---

## Phase 3: Month Projects & Hierarchical Folder System UI

**Goal**: Allow accountants to open a client, browse chronological monthly accounting cycles, create new month projects, and enter category folders.

### Micro-Steps
* [x] **3.1 Client Detail Dashboard (`/clients/[clientId]`)**
  * Client profile banner with key info (Tax ID, contact email, fiscal year end, notes).
  * Header actions: Edit Client, Add Month Project.
  * Chronological grid/list of month projects sorted descending (newest month first).
  * Project card badges: Status (`Open`, `In Review`, `Reconciled`, `Closed`), file counts, and target close dates.
* [x] **3.2 "Add Month Project" Modal**
  * Year and Month picker (defaults to current or upcoming month).
  * Initial status selector (`Open`, `In Review`).
  * Target reconciliation date picker.
  * Duplicate period prevention (prevents adding two "October 2026" projects for the same client).
* [x] **3.3 Month Project Workspace (`/clients/[clientId]/months/[monthId]`)**
  * Header displaying Client Name, Month Label (e.g., "October 2026"), and status badge.
  * Status switcher dropdown (e.g., move from `Open` to `Reconciled`).
  * Breadcrumb navigation enabling 1-click jump back to client or clients directory.
* [x] **3.4 Categorized Folder Navigation**
  * Visual folder cards/tabs for standard accounting categories:
    * 🏦 **Bank Statements**
    * 🧾 **Invoices**
    * 💳 **Receipts & Expenses**
    * 👥 **Payroll Records**
    * 📑 **Tax & Compliance**
    * 📁 **General / Working Papers**
  * Live file counters on each folder card.

### Deliverables & Acceptance Criteria
* Clicking any client navigates to their dedicated monthly dashboard.
* Creating a new month project immediately generates the period container.
* Entering a month project displays the 6 standardized category folders with file counts.

---

## Phase 4: File Management & Upload Interface

**Goal**: Deliver an intuitive file management interface with drag-and-drop uploads, simulated upload progress, file listing, and preview/deletion actions.

### Micro-Steps
* [ ] **4.1 Drag-and-Drop File Uploader Component**
  * Dropzone area within each category folder view or accessible via an "Upload Files" action.
  * Multi-file selection with validation (allowed extensions: PDF, XLSX, CSV, PNG, JPG).
  * Visual upload progress bars simulating real-time file transfer.
* [ ] **4.2 Categorized File Explorer Table**
  * Document list displaying:
    * File Name & icon based on file type (PDF, Spreadsheet, Image).
    * Category badge.
    * File size (formatted KB/MB).
    * Upload date and uploader name.
  * Empty states with actionable upload prompt when a category has no documents yet.
* [ ] **4.3 File Actions (Preview, Download, Delete)**
  * Document preview modal (supporting mock preview of text/images/PDF placeholders).
  * Download action triggering browser file download.
  * File delete button with confirmation dialog, automatically updating the category file counter.
* [ ] **4.4 Cross-Category Filter & Search**
  * Category quick-filters ("All Categories", "Bank Statements", "Invoices", etc.).
  * Instant search bar to filter files by filename.

### Deliverables & Acceptance Criteria
* User can drag and drop files into any category.
* Upload progress indicator renders smoothly and completes into the file list.
* Files can be searched, filtered by category, previewed, and deleted.
* All folder counters update accurately.

---

## Phase 5: Backend Integration Readiness & Plug-and-Play Preparation

**Goal**: Ensure clean decoupling so the external backend project (Firestore + Firebase Storage) can be plugged in effortlessly.

### Micro-Steps
* [ ] **5.1 Environment Configuration Template**
  * Provide comprehensive `.env.example` defining all Firebase Client and Server configuration keys.
* [ ] **5.2 Firebase Service Adapter Placeholder**
  * Implement `src/lib/services/firebase-accounting-service.ts` implementing `IAccountingService`.
  * Add configuration flag (`NEXT_PUBLIC_DATA_SOURCE=mock|firebase`) to switch data sources cleanly.
* [ ] **5.3 Integration Documentation**
  * Create `specs/integration-guide.md` specifying:
    * Step-by-step instructions for bringing in Firebase credentials.
    * Firestore collection & subcollection setup verification.
    * Firebase Storage rules and bucket path matching.

### Deliverables & Acceptance Criteria
* The entire frontend functions end-to-end with zero errors.
* Switching to the live backend only requires setting environment variables and plugging in the Firebase service implementation.

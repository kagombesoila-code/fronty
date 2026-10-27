# Product Mission & Vision

## 1. Executive Summary
This project is the **frontend workspace** for an accounting firm document management platform. It organizes client financial records into an intuitive, chronological, and categorical hierarchy—enabling accounting professionals to manage clients, track monthly accounting cycles, and navigate financial documents with zero friction.

> **Scope Note**: 
> * **Backend Decoupling**: Backend services (Cloud Firestore, Firebase Storage, and server logic) are being developed in a separate project and will be integrated into this frontend repository once complete.
> * **AI Deferred**: AI collaboration and document intelligence features are deferred for a future milestone and are excluded from the current scope.

---

## 2. Target Audience & Core Problem

### Primary Audience
* **Accounting Firms & CPAs**: Certified Public Accountants managing multiple corporate and individual accounts.
* **Bookkeepers & Financial Controllers**: Professionals responsible for month-end close, reconciliation, tax prep, and financial statement assembly.
* **Audit & Advisory Teams**: Staff requiring rapid retrieval and verification of source financial documentation.

### The Problem
* **Disorganized Document Sprawl**: Client files arrive scattered across emails, chat apps, and disconnected cloud drives without consistent folder hierarchies.
* **Repetitive Monthly Cycle Chaos**: Accounting work is inherently calendar-driven (monthly reconciliations, quarterly filings, annual closes). Standard cloud drives do not map natively to recurring month projects.
* **Complex Multi-Client Navigation**: Accountants waste significant time jumping between fragmented folders rather than having a unified dashboard organized by client and month.

---

## 3. Product Vision & Value Proposition

### Structured Period-Based Hierarchy
Replace ad-hoc folders with an opinionated, accountant-first data structure:
```
Client (User)
  └── Month Project (e.g., 2026-10 / October 2026)
        └── Category / File Type (Bank Statements, Invoices, Receipts, Payroll, Tax Forms)
              └── Files (PDFs, Spreadsheets, Scans, Images)
```

### Core Frontend Workflows
* **Client Management**: Create, view, search, edit, and delete clients (users) with full contact details and fiscal metadata.
* **Month Project Cycles**: Create and track monthly accounting projects for each client (e.g., "October 2026"), complete with status indicators (`Open`, `In Review`, `Reconciled`, `Closed`).
* **Categorized Folder System**: Instant compartmentalization into financial categories (Bank Statements, Invoices, Receipts, Payroll, Tax, General).
* **File Management & Uploads**: Intuitive drag-and-drop file upload interfaces, file lists, and preview components ready for backend connection.

---

## 4. Key Domain Entities

1. **Client (User)**:
   * Represents an entity or individual for whom the accounting firm provides services.
   * Attributes: Business name, contact person, email, phone, tax ID, fiscal year end, status (`active` / `archived`), internal notes.
   * Capabilities: Full CRUD (Create, Read, Update, Delete).

2. **Month Project**:
   * Represents a fiscal period or monthly accounting cycle for a specific client (e.g., "October 2026").
   * Attributes: Period identifier (`YYYY-MM`), human-readable label, status (`open`, `in_review`, `reconciled`, `closed`), target close date.
   * Container for all monthly financial activities and categorized folders.

3. **File Category (File Type)**:
   * Standardized accounting classifications within a month project:
     * **Bank Statements** (checking, savings, credit cards)
     * **Invoices** (accounts payable, accounts receivable)
     * **Receipts & Expenses** (operational expenses, petty cash)
     * **Payroll Records** (pay stubs, tax withholdings, summary reports)
     * **Tax & Compliance Documents** (filings, notices, W-9/W-2/1099)
     * **General / Working Papers** (spreadsheets, trial balances, accountant notes)

4. **File**:
   * Financial document artifact with metadata: file name, original name, category, file size, MIME type, upload timestamp, and status.

---

## 5. Success Criteria & Guiding Principles

* **Speed & Usability**: A clean, distraction-free interface where an accountant can jump to any client's monthly folder within two clicks.
* **Backend Integration Readiness**: Clean abstraction layer (typed service contracts) so that swapping the local mock data layer with the external backend takes minimal effort.
* **Deterministic Organization**: File categorization is enforced at upload time, preventing unorganized "junk drawer" uploads.
* **Resilient State Management**: Responsive feedback, optimistic updates, and clean loading/empty states across all screens.

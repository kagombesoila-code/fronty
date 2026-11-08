# Product Mission & Vision

## 1. Executive Summary
This project is a **clean, straightforward frontend workspace** for managing accounting clients, their projects, and project files. Rather than overwhelming users with complex dashboards, lengthy client profiles, or synthetic aggregate tax/file metrics, the application focuses on rapid, zero-friction navigation across two core views—**Projects** and **Clients**—with direct file management and instant document previews.

> **Scope Note**:
> * **Existing Tech & Backend Architecture Preserved**: The Next.js 16 (App Router), React 19, Tailwind CSS v4, and typed service abstraction (`IAccountingService` with Mock & Firebase adapters) remain intact.
> * **Radical Frontend Simplification**: Complex per-page chrome, lengthy client descriptions, category subfolder mazes, aggregate file counters, and aggregate tax payable widgets are explicitly removed.

---

## 2. Target Audience & Core Problem

### Primary Audience
* **Accountants, CPAs & Bookkeepers**: Professionals who need a fast, uncluttered workspace to organize work by client and project and inspect client files immediately.

### The Problem
* **Over-Engineered Interfaces**: Heavy dashboards with aggregate KPI cards, multi-field client banners, and deep nested folder trees slow down daily work.
* **Scattered Project Files**: Accountants simply need to create a project (defined by its **time**, **type**, and **client**), drop files into it, and preview those files in place.

---

## 3. Product Vision & Navigation Model

### Two-Tab Top-Level Architecture & Single Main CTA Per Page
Each screen features **strictly one primary Call-To-Action (CTA)** and provides the ability to **delete any item** (client, project, or document):
1. **Projects Tab (`/`)**:
   * Displays all projects across clients in a clean, uniform list, with an option to delete any project.
   * **Single Main CTA**: **`+ New Project`** — opens a modal where the user specifies:
     * **Client Name**
     * **Project Time** (e.g., `"October 2026"`, `"2026-10"`, or `"Q4 2026"`)
     * **Project Type** (e.g., `"Tax Filing"`, `"Monthly Bookkeeping"`, `"Payroll"`, `"Audit"`, `"Advisory"`)
2. **Clients Tab (`/clients`)**:
   * Displays all clients as a clean, simple list without lengthy descriptions or bloated metadata cards, with an option to delete any client.
   * **Single Main CTA**: **`+ New Client`**.

### Straightforward Drill-Down Flow
```text
Clients Tab (List of Clients | Main CTA: "+ New Client" | Delete any client)
  └── Open a Client → List of Projects for that Client (Main CTA: "+ New Project" | Delete any project)
        └── Open a Project → List of Documents/Files (Main CTA: "+ New Documents" | Delete any document)
              └── Open a File → Direct Preview of the File
```
*(Opening a project directly from the **Projects Tab** navigates to the exact same Nested Project view with the **`+ New Documents`** main CTA.)*

---

## 4. Key Domain Entities

1. **Client**:
   * Lightweight representation of a client entity.
   * Focuses on the **Client Name** (with minimal optional contact info). No lengthy client descriptions or aggregate metric banners on client pages.

2. **Project**:
   * Represents a concrete unit of work for a client.
   * Core fields:
     * **Client Name** (`clientId` & `clientName`)
     * **Project Time** (`projectTime` — e.g., `"October 2026"` / `"2026-10"`)
     * **Project Type** (`projectType` — e.g., `"Tax Filing"`, `"Bookkeeping"`, `"Payroll"`, `"Audit"`)
   * Acts as a direct container for files.

3. **Document (`FileItem`)**:
   * Stored as a Firestore document inside the user's client/project hierarchy (`users/{userId}/clients/{clientId}/projects/{projectId}/documents/{docId}` or `users/{userId}/clients/{clientId}/documents/{docId}`) and shown in a flat, scannable list.
   * **Format-Driven Roles (Zero Classification Overhead)**:
     * **PDF Invoices (`.pdf`)**: All `.pdf` documents represent invoices (purchase and sales invoices) and automatically undergo data extraction.
     * **Prefilled Excel Files (`.xlsx`, `.xlsm`, `.xls`, `.csv`)**: Represent prefilled working workbooks and schedule templates; skipped by the extraction loop.
     * **No Manual Categorization**: Users simply drop files into the project without having to categorize or classify them manually.
   * **Core Document Fields**:
     * **File Name** (`name`): The display name of the uploaded document.
     * **Display URL** (`url` / `downloadUrl`): The Firebase Storage download URL used directly to display/preview the document in the UI.
     * **Storage Path** (`storagePath`): Reference to the binary object in Firebase Storage (`users/{userId}/projects/{projectId}/docs/{docId}_{fileName}`) for clean lifecycle management and deletion.
     * **Extraction State & Data**: Extracted payload stored in the exact same Firestore document alongside extraction status (`extractionStatus`: `pending` | `extracting` | `completed` | `failed` | `skipped`).
   * **Document Extraction Pipeline**:
     * Once documents land into a project, a sequential background loop invokes the extraction API (`https://kaunty-api-72527471091.us-central1.run.app`) one document at a time for all `.pdf` invoices. Non-PDF files (e.g. prefilled Excel files) are skipped.
     * The structured extraction result is written directly back to the same Firestore document.
     * **Radical Display Discipline**: Extracted field data is **not** rendered as sprawling tables or noisy preview forms; instead, a minimal project-level indicator (e.g., `1/10 extracted`) confirms processing progress cleanly.
   * **Expected & Supported File Types**:
     * **Images**: `.png`, `.jpg`, `.jpeg`, `.webp`, `.gif`
     * **PDFs**: `.pdf`
     * **Excel & Macro-Enabled Excel**: `.xlsx`, `.xlsm`, `.xls`, `.csv`
     * **Word Documents (Docs)**: `.docx`, `.doc`
   * Clicking any document opens a dedicated **File Preview** right in the workspace using its stored Firebase Storage `url`.

---

## 5. Success Criteria & Guiding Principles

* **Simplicity First**: Every screen has one clear purpose—a list of clients, a list of projects, a list of files, or a file preview.
* **No Aggregate Bloat**: No aggregate file breakdowns, no aggregate tax payable widgets, and no lengthy client profile headers.
* **Fast Project & File Creation**: Creating a project takes seconds (Client Name + Project Time + Project Type), and adding files to a project is always one click or drag-and-drop away without manual file tagging.
* **Calm Document Extraction**: Automatic extraction kicks off when PDF invoices land in a project, saves payloads into Firestore without UI clutter, and communicates status through a quiet counter (e.g., `1/10 extracted`).
* **High-Fidelity Visual Restraint**: Generous whitespace, strong typographic hierarchy, uniform list rows, and zero AI-template visual clutter.

# Backend Integration & Deployment Guide (Cloud Firestore & Firebase Cloud Storage)

This document provides step-by-step instructions for operating and deploying the **LedgerFlow CPA Document Management Platform** with **Google Cloud Firestore** and **Firebase Cloud Storage**.

---

## 1. Firebase Credentials & Architecture

The application communicates directly with Firebase through the client SDK initialized in `src/lib/firebase.ts`.

### Environment Variables
Copy `.env.example` to `.env.local` to customize keys:
```bash
cp .env.example .env.local
```

| Key | Description | Example / Default |
|:---|:---|:---|
| `NEXT_PUBLIC_DATA_SOURCE` | Toggle between live Firebase backend and offline mock store | `firebase` or `mock` |
| `NEXT_PUBLIC_FIREBASE_PROJECT_ID` | Google Cloud / Firebase project ID | `bonga-fad5d` |
| `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET` | Firebase Cloud Storage default bucket | `bonga-fad5d.firebasestorage.app` |

---

## 2. Cloud Firestore Schema Hierarchy

Data is structured in a 3-tier subcollection hierarchy designed for accounting firm multi-tenancy:

```
clients/{clientId}
  ├── [fields]: id, name, contactPerson, email, phone, taxId, fiscalYearEnd, status, notes, createdAt, updatedAt
  └── monthProjects/{monthProjectId}
        ├── [fields]: id, clientId, year, month, periodLabel, periodKey, status, targetCloseDate, reconciledAt, fileCounts, notes, createdAt, updatedAt
        └── files/{fileId}
              └── [fields]: id, clientId, monthProjectId, name, category, sizeBytes, mimeType, storagePath, downloadUrl, uploadedBy, uploadedAt, notes
```

### Automatic Seeding
When `NEXT_PUBLIC_DATA_SOURCE=firebase` runs on an empty Firestore database, `FirebaseAccountingService` automatically seeds sample clients (`Acme Logistics LLC`, `BrightWave Technologies Inc.`, `Summit Peak Advisory`), their monthly close cycles, and categorized workpapers.

---

## 3. Firebase Cloud Storage Bucket Conventions

Uploaded binary files are stored according to the following deterministic directory path:

```
clients/{clientId}/{monthProjectId}/{category}/{fileId}_{sanitizedFileName}
```

### Storage Security Rules Recommendation
```javascript
rules_version = '2';
service firebase.storage {
  match /b/{bucket}/o {
    match /clients/{clientId}/{monthProjectId}/{category}/{file} {
      allow read: if true; // Or authenticate for firm CPAs
      allow write: if request.resource.size < 25 * 1024 * 1024 // 25 MB max limit
                   && request.resource.contentType.matches('.*');
    }
  }
}
```

---

## 4. Switching Backends & Testing

- To run against live Firebase Storage & Firestore:
  ```bash
  NEXT_PUBLIC_DATA_SOURCE=firebase npm run dev
  ```
- To run with zero external network dependencies (in-memory & local storage mock store):
  ```bash
  NEXT_PUBLIC_DATA_SOURCE=mock npm run dev
  ```

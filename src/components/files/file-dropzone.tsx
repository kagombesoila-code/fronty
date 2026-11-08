"use client";

import React, { useRef, useState } from "react";
import { UploadCloud, Loader2, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";
import { FileItem, FileCategory } from "@/types";
import { useAccounting } from "@/lib/context/accounting-context";
import { validateFileForUpload, inferMimeType } from "@/lib/file-utils";
import { formatFileSize } from "@/lib/format";

interface FileDropzoneProps {
  category?: FileCategory;
  clientId: string;
  monthProjectId: string;
  disabled?: boolean;
  notes?: string;
  onUploadComplete?: (uploaded: FileItem[]) => void;
  compact?: boolean;
}

interface UploadQueueItem {
  id: string;
  file: File;
  progress: number;
  status: "uploading" | "complete" | "error";
  error?: string;
}

export function FileDropzone({
  clientId,
  monthProjectId,
  onUploadComplete,
}: FileDropzoneProps) {
  const { uploadFile, refreshData, processProjectDocumentExtractions } = useAccounting();
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const [queue, setQueue] = useState<UploadQueueItem[]>([]);

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      processSelectedFiles(Array.from(e.dataTransfer.files));
    }
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      processSelectedFiles(Array.from(e.target.files));
    }
    if (inputRef.current) {
      inputRef.current.value = "";
    }
  };

  const processSelectedFiles = async (files: File[]) => {
    if (files.length === 0) return;

    const newQueueItems: UploadQueueItem[] = [];
    const validFiles: File[] = [];
    const queueIdByFile = new Map<File, string>();

    for (const file of files) {
      const validation = validateFileForUpload(file);
      const queueId = `q-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

      if (!validation.valid) {
        toast.error(`"${file.name}" rejected`, {
          description: validation.error,
        });
        newQueueItems.push({
          id: queueId,
          file,
          progress: 0,
          status: "error",
          error: validation.error,
        });
      } else {
        validFiles.push(file);
        queueIdByFile.set(file, queueId);
        newQueueItems.push({
          id: queueId,
          file,
          progress: 0,
          status: "uploading",
        });
      }
    }

    setQueue((prev) => [...prev, ...newQueueItems]);

    if (validFiles.length === 0) return;

    // Upload several files at once instead of awaiting each one serially.
    // Keeps within browser/network limits while cutting total batch time.
    const MAX_CONCURRENT_UPLOADS = 3;
    const uploadedByIndex: Array<FileItem | undefined> = new Array(
      validFiles.length
    );

    let nextIndex = 0;

    const uploadNext = async (): Promise<void> => {
      while (nextIndex < validFiles.length) {
        const index = nextIndex++;
        const file = validFiles[index];
        const queueId = queueIdByFile.get(file);

        try {
          const uploadedItem = await uploadFile(
            {
              file,
              clientId,
              monthProjectId,
              name: file.name,
              category: "general",
              sizeBytes: file.size,
              mimeType: inferMimeType(file.name, file.type),
              uploadedBy: "Lead CPA",
            },
            (progress) => {
              if (queueId) {
                setQueue((prev) =>
                  prev.map((q) => (q.id === queueId ? { ...q, progress } : q))
                );
              }
            }
          );

          uploadedByIndex[index] = uploadedItem;

          if (queueId) {
            setQueue((prev) =>
              prev.map((q) =>
                q.id === queueId
                  ? { ...q, progress: 100, status: "complete" }
                  : q
              )
            );
          }
        } catch (uploadError) {
          const errorMsg =
            uploadError instanceof Error
              ? uploadError.message
              : "Upload failed.";
          if (queueId) {
            setQueue((prev) =>
              prev.map((q) =>
                q.id === queueId
                  ? { ...q, status: "error", error: errorMsg }
                  : q
              )
            );
          }
          toast.error(`Failed to upload ${file.name}`);
        }
      }
    };

    const workers = Array.from(
      { length: Math.min(MAX_CONCURRENT_UPLOADS, validFiles.length) },
      () => uploadNext()
    );
    await Promise.all(workers);

    const successfullyUploaded = uploadedByIndex.filter(
      (file): file is FileItem => Boolean(file)
    );

    if (successfullyUploaded.length > 0) {
      toast.success(
        `${successfullyUploaded.length} ${
          successfullyUploaded.length === 1 ? "document" : "documents"
        } added`
      );
      onUploadComplete?.(successfullyUploaded);

      // Trigger background extractions for any pending PDF invoices in the project
      void processProjectDocumentExtractions(clientId, monthProjectId);

      // One single app-wide refresh for the whole batch (counters, etc.)
      // instead of blocking every individual file on a full reload.
      void refreshData().catch(() => {});
    }
  };

  return (
    <div className="space-y-4">
      {/* Drop Target */}
      <div
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        onClick={() => inputRef.current?.click()}
        className={`flex cursor-pointer flex-col items-center justify-center rounded border border-dashed p-8 text-center transition-colors ${
          isDragOver
            ? "border-zinc-900 bg-zinc-50"
            : "border-zinc-300 bg-white hover:border-zinc-400"
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          multiple
          accept=".pdf,.xlsx,.xlsm,.xls,.xlsb,.csv,.docx,.doc,.png,.jpg,.jpeg,.webp,.gif"
          onChange={handleFileInputChange}
          className="hidden"
        />

        <UploadCloud className="h-8 w-8 text-zinc-400" />
        <p className="mt-3 text-sm font-medium text-zinc-900">
          Click to upload or drag and drop
        </p>
        <p className="mt-1 text-xs text-zinc-500">
          Images (PNG, JPG), PDFs, Macro Excel (XLSM, XLSX), and Word Docs (DOCX) up to 25 MB
        </p>
      </div>

      {/* Progress Queue */}
      {queue.length > 0 && (
        <div className="space-y-2 pt-2">
          {queue.map((item) => (
            <div
              key={item.id}
              className="flex items-center justify-between rounded border border-zinc-200 bg-white px-3 py-2 text-xs"
            >
              <div className="min-w-0 flex-1 pr-3">
                <p className="truncate font-medium text-zinc-900">{item.file.name}</p>
                <p className="text-zinc-500">{formatFileSize(item.file.size)}</p>
              </div>

              <div>
                {item.status === "uploading" && (
                  <div className="flex items-center gap-1.5 text-zinc-600">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    <span>{item.progress}%</span>
                  </div>
                )}
                {item.status === "complete" && (
                  <div className="flex items-center gap-1 text-emerald-600">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>Uploaded</span>
                  </div>
                )}
                {item.status === "error" && (
                  <span className="text-rose-600">{item.error || "Failed"}</span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

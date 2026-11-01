"use client";

import React, { useRef, useState } from "react";
import {
  UploadCloud,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Lock,
} from "lucide-react";
import { toast } from "sonner";
import { FileCategory, FileItem } from "@/types";
import { useAccounting } from "@/lib/context/accounting-context";
import { validateFileForUpload, inferMimeType } from "@/lib/file-utils";
import { formatFileSize } from "@/lib/format";
import { getCategoryUiConfig } from "@/lib/constants/categories";

interface FileDropzoneProps {
  category: FileCategory;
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
  category,
  clientId,
  monthProjectId,
  disabled = false,
  notes,
  onUploadComplete,
  compact = false,
}: FileDropzoneProps) {
  const { uploadFile } = useAccounting();
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const [queue, setQueue] = useState<UploadQueueItem[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);

  const categoryConfig = getCategoryUiConfig(category);

  const handleDragEnter = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (disabled) return;
    setIsDragOver(true);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (disabled) return;
    setIsDragOver(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(false);
    if (disabled) return;

    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      processSelectedFiles(Array.from(e.dataTransfer.files));
    }
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      processSelectedFiles(Array.from(e.target.files));
    }
    // reset input value so re-selecting the same file works
    if (inputRef.current) {
      inputRef.current.value = "";
    }
  };

  const processSelectedFiles = async (files: File[]) => {
    if (files.length === 0 || disabled) return;

    const newQueueItems: UploadQueueItem[] = [];
    const validFiles: File[] = [];

    for (const file of files) {
      const validation = validateFileForUpload(file, category);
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
        newQueueItems.push({
          id: queueId,
          file,
          progress: 0,
          status: "uploading",
        });
      }
    }

    if (newQueueItems.length > 0) {
      setQueue((prev) => [...prev, ...newQueueItems]);
    }

    if (validFiles.length === 0) return;

    setIsProcessing(true);
    const uploadedItems: FileItem[] = [];

    for (const file of validFiles) {
      const matchItem = newQueueItems.find((q) => q.file === file);
      const queueId = matchItem?.id || "";

      try {
        const uploaded = await uploadFile(
          {
            file,
            clientId,
            monthProjectId,
            name: file.name,
            category,
            sizeBytes: file.size,
            mimeType: inferMimeType(file.name, file.type),
            notes,
          },
          (percentage) => {
            setQueue((curr) =>
              curr.map((item) =>
                item.id === queueId ? { ...item, progress: percentage } : item
              )
            );
          }
        );

        setQueue((curr) =>
          curr.map((item) =>
            item.id === queueId
              ? { ...item, progress: 100, status: "complete" }
              : item
          )
        );

        uploadedItems.push(uploaded);
      } catch (err) {
        const errorMsg =
          err instanceof Error ? err.message : "Failed to upload file.";
        setQueue((curr) =>
          curr.map((item) =>
            item.id === queueId
              ? { ...item, status: "error", error: errorMsg }
              : item
          )
        );
        toast.error(`Failed to upload ${file.name}`, { description: errorMsg });
      }
    }

    setIsProcessing(false);

    if (uploadedItems.length > 0) {
      toast.success(
        `Uploaded ${uploadedItems.length} ${
          uploadedItems.length === 1 ? "file" : "files"
        } to ${categoryConfig.label}`,
        {
          description: `Saved to cloud storage & verified in ${categoryConfig.label}.`,
        }
      );
      onUploadComplete?.(uploadedItems);

      // Auto-clear completed items after 1.5s
      setTimeout(() => {
        setQueue((curr) => curr.filter((item) => item.status !== "complete"));
      }, 1500);
    }
  };

  if (disabled) {
    return (
      <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-border bg-slate-100/70 p-6 text-center text-xs text-muted">
        <div className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-200 text-slate-500">
          <Lock aria-hidden="true" className="h-4 w-4" />
        </div>
        <p className="mt-2 font-medium text-slate-700">
          This accounting period is closed.
        </p>
        <p className="mt-0.5 text-[11px] text-muted">
          Reopen the period from the workspace status dropdown to upload or delete working papers.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {/* Hidden Native File Input */}
      <input
        ref={inputRef}
        type="file"
        multiple
        className="hidden"
        onChange={handleFileInputChange}
      />

      {/* Dropzone Container */}
      <div
        role="button"
        tabIndex={0}
        aria-label={`Upload files to ${categoryConfig.label}`}
        onClick={() => inputRef.current?.click()}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        onDragEnter={handleDragEnter}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={`group relative flex flex-col items-center justify-center cursor-pointer rounded-lg border border-dashed transition-all focus:outline-none focus:ring-2 focus:ring-accent ${
          isDragOver
            ? "border-accent bg-accent-soft/40 ring-2 ring-accent/30"
            : "border-border-strong bg-surface hover:border-accent hover:bg-surface-subtle/70"
        } ${compact ? "p-4" : "p-6 sm:p-8"}`}
      >
        <div
          className={`flex items-center justify-center rounded-full transition-transform group-hover:scale-105 ${
            compact ? "h-8 w-8 bg-accent-soft text-accent" : "h-11 w-11 bg-accent-soft text-accent"
          }`}
        >
          <UploadCloud aria-hidden="true" className={compact ? "h-4 w-4" : "h-5 w-5"} />
        </div>

        <div className="mt-2.5 text-center">
          <p className="text-xs font-semibold text-foreground">
            <span className="text-accent underline-offset-2 group-hover:underline">
              Click to browse
            </span>{" "}
            or drag and drop working papers
          </p>
          <p className="mt-1 text-[11px] text-muted">
            Targeting:{" "}
            <span className="font-semibold text-slate-700">
              {categoryConfig.label}
            </span>{" "}
            &bull; PDF, Excel, CSV, Word, PNG, JPG (up to 25 MB)
          </p>
        </div>
      </div>

      {/* Active Upload Queue Progress Cards */}
      {queue.length > 0 ? (
        <div className="space-y-2 pt-1">
          {queue.map((item) => (
            <div
              key={item.id}
              className="flex flex-col gap-1.5 rounded-md border border-border bg-surface px-3.5 py-2.5 text-xs shadow-2xs"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  {item.status === "uploading" ? (
                    <Loader2 aria-hidden="true" className="h-3.5 w-3.5 animate-spin text-accent shrink-0" />
                  ) : item.status === "complete" ? (
                    <CheckCircle2 aria-hidden="true" className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                  ) : (
                    <AlertCircle aria-hidden="true" className="h-3.5 w-3.5 text-danger shrink-0" />
                  )}
                  <span className="font-medium text-foreground truncate max-w-[240px] sm:max-w-xs">
                    {item.file.name}
                  </span>
                  <span className="text-[11px] text-muted tabular-nums shrink-0">
                    ({formatFileSize(item.file.size)})
                  </span>
                </div>

                <div className="text-[11px] font-medium tabular-nums shrink-0">
                  {item.status === "uploading" ? (
                    <span className="text-accent font-semibold">{item.progress}%</span>
                  ) : item.status === "complete" ? (
                    <span className="text-emerald-600">Complete</span>
                  ) : (
                    <span className="text-danger">Failed</span>
                  )}
                </div>
              </div>

              {/* Progress Bar */}
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className={`h-full transition-all duration-200 ${
                    item.status === "error"
                      ? "bg-danger"
                      : item.status === "complete"
                      ? "bg-emerald-600"
                      : "bg-accent"
                  }`}
                  style={{ width: `${Math.max(item.progress, 5)}%` }}
                />
              </div>

              {item.error ? (
                <p className="text-[11px] text-danger">{item.error}</p>
              ) : null}
            </div>
          ))}
        </div>
      ) : null}

      {isProcessing ? (
        <p className="text-center text-[11px] text-muted animate-pulse">
          Uploading and generating cloud storage references...
        </p>
      ) : null}
    </div>
  );
}

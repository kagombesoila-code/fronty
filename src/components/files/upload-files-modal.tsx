"use client";

import { useState } from "react";
import { Modal } from "@/components/ui/modal";
import { FileCategory, FileItem } from "@/types";
import {
  CATEGORY_ORDER,
  getCategoryUiConfig,
} from "@/lib/constants/categories";
import { FileDropzone } from "./file-dropzone";

interface UploadFilesModalProps {
  open: boolean;
  onClose: () => void;
  clientId: string;
  monthProjectId: string;
  defaultCategory?: FileCategory;
  periodLabel: string;
  clientName: string;
  onSuccess?: (uploaded: FileItem[]) => void;
}

export function UploadFilesModal({
  open,
  onClose,
  clientId,
  monthProjectId,
  defaultCategory = "bank_statements",
  periodLabel,
  clientName,
  onSuccess,
}: UploadFilesModalProps) {
  const [selectedCategory, setSelectedCategory] =
    useState<FileCategory>(defaultCategory);
  const [notes, setNotes] = useState("");
  const [uploadedFiles, setUploadedFiles] = useState<FileItem[]>([]);

  const handleUploadDone = (items: FileItem[]) => {
    setUploadedFiles((prev) => [...prev, ...items]);
    onSuccess?.(items);
  };

  const handleClose = () => {
    setNotes("");
    setUploadedFiles([]);
    onClose();
  };

  const activeConfig = getCategoryUiConfig(selectedCategory);
  const CategoryIcon = activeConfig.icon;

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title="Upload Financial Documents"
      description={`Add working papers to ${clientName} for ${periodLabel}.`}
      size="md"
      footer={
        <div className="flex items-center justify-between">
          <span className="text-xs text-muted">
            {uploadedFiles.length > 0
              ? `${uploadedFiles.length} file(s) uploaded successfully`
              : "Files are stored in Cloud Storage & indexed in Firestore"}
          </span>
          <button
            type="button"
            onClick={handleClose}
            className="inline-flex h-9 items-center justify-center rounded-md border border-border-strong bg-surface px-4 text-xs font-semibold text-foreground transition-colors hover:bg-surface-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            {uploadedFiles.length > 0 ? "Done" : "Cancel"}
          </button>
        </div>
      }
    >
      <div className="space-y-4">
        {/* Category Picker */}
        <div>
          <label
            htmlFor="upload-category-select"
            className="block text-xs font-semibold text-slate-700"
          >
            Destination Folder Category
          </label>
          <div className="mt-1.5 grid grid-cols-2 gap-2 sm:grid-cols-3">
            {CATEGORY_ORDER.map((cat) => {
              const cfg = getCategoryUiConfig(cat);
              const Icon = cfg.icon;
              const isSelected = selectedCategory === cat;

              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`flex items-center gap-2 rounded-lg border p-2.5 text-left text-xs transition-all ${
                    isSelected
                      ? "border-accent bg-accent-soft/60 font-semibold text-accent shadow-xs"
                      : "border-border bg-surface text-slate-700 hover:border-slate-300 hover:bg-surface-subtle"
                  }`}
                >
                  <Icon
                    aria-hidden="true"
                    className={`h-4 w-4 shrink-0 ${
                      isSelected ? "text-accent" : "text-slate-400"
                    }`}
                  />
                  <span className="truncate">{cfg.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Selected Category Helper */}
        <div className="flex items-center gap-2 rounded-md bg-surface-subtle px-3 py-2 text-xs text-muted">
          <CategoryIcon aria-hidden="true" className="h-4 w-4 text-accent shrink-0" />
          <span className="truncate">
            Targeting:{" "}
            <strong className="text-foreground">{activeConfig.label}</strong> &bull;{" "}
            {activeConfig.description}
          </span>
        </div>

        {/* Optional Notes Input */}
        <div>
          <label
            htmlFor="upload-notes"
            className="block text-xs font-semibold text-slate-700"
          >
            Accountant Notes (Optional)
          </label>
          <input
            id="upload-notes"
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="e.g., Q4 merchant terminal batch, freight carrier settlement"
            className="mt-1.5 h-9 w-full rounded-md border border-border-strong bg-surface px-3 text-xs text-foreground placeholder:text-slate-400 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
          />
        </div>

        {/* Embedded Dropzone Component */}
        <div className="pt-1">
          <FileDropzone
            category={selectedCategory}
            clientId={clientId}
            monthProjectId={monthProjectId}
            notes={notes.trim() || undefined}
            onUploadComplete={handleUploadDone}
          />
        </div>
      </div>
    </Modal>
  );
}

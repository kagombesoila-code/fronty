"use client";

import { Modal } from "@/components/ui/modal";
import { FileItem, FileCategory } from "@/types";
import { FileDropzone } from "./file-dropzone";

interface UploadFilesModalProps {
  open: boolean;
  onClose: () => void;
  clientId: string;
  monthProjectId: string;
  defaultCategory?: FileCategory;
  periodLabel?: string;
  clientName?: string;
  onSuccess?: (uploaded: FileItem[]) => void;
}

export function UploadFilesModal({
  open,
  onClose,
  clientId,
  monthProjectId,
  onSuccess,
}: UploadFilesModalProps) {
  const handleUploadDone = (items: FileItem[]) => {
    onSuccess?.(items);
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Add Documents"
      description="Upload files to this project's flat document folder."
      size="md"
    >
      <div className="space-y-4">
        <FileDropzone
          clientId={clientId}
          monthProjectId={monthProjectId}
          onUploadComplete={handleUploadDone}
        />

        <div className="flex justify-end pt-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded px-4 py-2 text-sm font-medium text-zinc-600 hover:bg-zinc-100"
          >
            Done
          </button>
        </div>
      </div>
    </Modal>
  );
}

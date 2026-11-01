import { FileCategory, CATEGORY_DEFINITIONS } from "@/types";

export const MAX_FILE_SIZE_BYTES = 25 * 1024 * 1024; // 25 MB

export const GLOBAL_ALLOWED_EXTENSIONS = [
  ".pdf",
  ".xlsx",
  ".xls",
  ".csv",
  ".png",
  ".jpg",
  ".jpeg",
  ".docx",
] as const;

export interface FileValidationResult {
  valid: boolean;
  error?: string;
}

/**
 * Infer MIME type from filename extension if browser does not provide one.
 */
export function inferMimeType(fileName: string, rawMime?: string): string {
  if (rawMime && rawMime.trim() !== "") {
    return rawMime;
  }
  const ext = fileName.split(".").pop()?.toLowerCase();
  switch (ext) {
    case "pdf":
      return "application/pdf";
    case "xlsx":
      return "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
    case "xls":
      return "application/vnd.ms-excel";
    case "csv":
      return "text/csv";
    case "png":
      return "image/png";
    case "jpg":
    case "jpeg":
      return "image/jpeg";
    case "docx":
      return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
    default:
      return "application/octet-stream";
  }
}

/**
 * Validates a file for upload against size limits and allowed extensions.
 * If category is provided, checks against that category's allowed extensions;
 * otherwise checks against the global list of accepted accounting extensions.
 */
export function validateFileForUpload(
  file: File,
  category?: FileCategory
): FileValidationResult {
  if (!file) {
    return { valid: false, error: "No file selected." };
  }

  // File size validation (25MB limit)
  if (file.size > MAX_FILE_SIZE_BYTES) {
    return {
      valid: false,
      error: `File size exceeds 25 MB limit (${(file.size / (1024 * 1024)).toFixed(1)} MB).`,
    };
  }

  if (file.size === 0) {
    return { valid: false, error: "Empty file cannot be uploaded." };
  }

  const fileName = file.name.toLowerCase();
  const allowed = category
    ? CATEGORY_DEFINITIONS[category]?.allowedExtensions || GLOBAL_ALLOWED_EXTENSIONS
    : GLOBAL_ALLOWED_EXTENSIONS;

  const matchesExtension = allowed.some((ext) => fileName.endsWith(ext.toLowerCase()));

  if (!matchesExtension) {
    const allowedFormatted = allowed.join(", ");
    return {
      valid: false,
      error: `Unsupported format. Allowed for this folder: ${allowedFormatted}`,
    };
  }

  return { valid: true };
}

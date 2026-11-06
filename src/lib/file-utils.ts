import { FileCategory, CATEGORY_DEFINITIONS, ALLOWED_FILE_EXTENSIONS, SupportedFileKind } from "@/types";

export const MAX_FILE_SIZE_BYTES = 25 * 1024 * 1024; // 25 MB

export const GLOBAL_ALLOWED_EXTENSIONS = ALLOWED_FILE_EXTENSIONS;

export interface FileValidationResult {
  valid: boolean;
  error?: string;
}

export interface FileKindMetadata {
  kind: SupportedFileKind;
  badge: string;
  label: string;
}

/**
 * Returns clean file kind metadata (kind, badge, label) based on filename or mimeType.
 */
export function getFileKindMetadata(fileName: string, mimeType?: string): FileKindMetadata {
  const ext = fileName.split(".").pop()?.toLowerCase() || "";
  
  if (["png", "jpg", "jpeg", "webp", "gif"].includes(ext) || mimeType?.startsWith("image/")) {
    return { kind: "image", badge: "IMG", label: "Image" };
  }
  if (ext === "pdf" || mimeType === "application/pdf") {
    return { kind: "pdf", badge: "PDF", label: "PDF Document" };
  }
  if (["xlsm", "xlsb"].includes(ext) || mimeType?.includes("macroEnabled")) {
    return { kind: "excel_macro", badge: "XLSM", label: "Macro Excel" };
  }
  if (["xlsx", "xls", "csv"].includes(ext) || mimeType?.includes("spreadsheet") || mimeType === "text/csv") {
    return { kind: "excel", badge: "XLSX", label: "Spreadsheet" };
  }
  if (["docx", "doc"].includes(ext) || mimeType?.includes("wordprocessingml") || mimeType?.includes("msword")) {
    return { kind: "doc", badge: "DOCX", label: "Word Document" };
  }

  return { kind: "doc", badge: ext.toUpperCase() || "DOC", label: "Document" };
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
    case "xlsm":
      return "application/vnd.ms-excel.sheet.macroEnabled.12";
    case "xlsb":
      return "application/vnd.ms-excel.sheet.binary.macroEnabled.12";
    case "xls":
      return "application/vnd.ms-excel";
    case "csv":
      return "text/csv";
    case "png":
      return "image/png";
    case "jpg":
    case "jpeg":
      return "image/jpeg";
    case "webp":
      return "image/webp";
    case "gif":
      return "image/gif";
    case "docx":
      return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
    case "doc":
      return "application/msword";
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
      error: `Unsupported format. Allowed formats: ${allowedFormatted}`,
    };
  }

  return { valid: true };
}

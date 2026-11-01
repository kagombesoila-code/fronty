import {
  FileCategory,
  CategoryMeta,
  CATEGORY_DEFINITIONS,
} from "@/types";
import {
  Landmark,
  ReceiptText,
  Receipt,
  Users,
  FileSpreadsheet,
  FolderArchive,
  type LucideIcon,
} from "lucide-react";

export interface CategoryUiConfig extends CategoryMeta {
  icon: LucideIcon;
  badgeColor: string;
}

export const CATEGORY_ORDER: FileCategory[] = [
  "bank_statements",
  "invoices",
  "receipts",
  "payroll",
  "tax",
  "general",
];

export const CATEGORY_UI_CONFIG: Record<FileCategory, CategoryUiConfig> = {
  bank_statements: {
    ...CATEGORY_DEFINITIONS.bank_statements,
    icon: Landmark,
    badgeColor: "text-emerald-700 bg-emerald-50 border-emerald-200/60",
  },
  invoices: {
    ...CATEGORY_DEFINITIONS.invoices,
    icon: ReceiptText,
    badgeColor: "text-blue-700 bg-blue-50 border-blue-200/60",
  },
  receipts: {
    ...CATEGORY_DEFINITIONS.receipts,
    icon: Receipt,
    badgeColor: "text-amber-700 bg-amber-50 border-amber-200/60",
  },
  payroll: {
    ...CATEGORY_DEFINITIONS.payroll,
    icon: Users,
    badgeColor: "text-violet-700 bg-violet-50 border-violet-200/60",
  },
  tax: {
    ...CATEGORY_DEFINITIONS.tax,
    icon: FileSpreadsheet,
    badgeColor: "text-rose-700 bg-rose-50 border-rose-200/60",
  },
  general: {
    ...CATEGORY_DEFINITIONS.general,
    icon: FolderArchive,
    badgeColor: "text-slate-700 bg-slate-50 border-slate-200/60",
  },
};

export function getCategoryUiConfig(category: FileCategory): CategoryUiConfig {
  return (
    CATEGORY_UI_CONFIG[category] ?? {
      id: category,
      label: category,
      description: "Accounting files and working documents",
      iconName: "FolderArchive",
      allowedExtensions: [],
      icon: FolderArchive,
      badgeColor: "text-slate-700 bg-slate-50 border-slate-200/60",
    }
  );
}

const MONTH_NAMES: Record<string, string> = {
  january: "01",
  february: "02",
  march: "03",
  april: "04",
  may: "05",
  june: "06",
  july: "07",
  august: "08",
  september: "09",
  october: "10",
  november: "11",
  december: "12",
};

const MONTH_NUMBERS: Record<string, string> = {
  "01": "January",
  "02": "February",
  "03": "March",
  "04": "April",
  "05": "May",
  "06": "June",
  "07": "July",
  "08": "August",
  "09": "September",
  "10": "October",
  "11": "November",
  "12": "December",
};

/**
 * Accepts the canonical MM-DD form and the month-name form used by early
 * seed records, returning MM-DD whenever the value can be understood.
 */
export function normalizeFiscalYearEnd(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return "";

  const numeric = trimmed.match(/^(\d{1,2})[/-](\d{1,2})$/);
  if (numeric) {
    const month = numeric[1].padStart(2, "0");
    const day = numeric[2].padStart(2, "0");
    const monthNumber = Number(month);
    const dayNumber = Number(day);
    if (monthNumber >= 1 && monthNumber <= 12 && dayNumber >= 1 && dayNumber <= 31) {
      return `${month}-${day}`;
    }
    return trimmed;
  }

  const named = trimmed.match(/^([A-Za-z]+)\s+(\d{1,2})$/);
  if (named) {
    const month = MONTH_NAMES[named[1].toLowerCase()];
    if (month) {
      return `${month}-${named[2].padStart(2, "0")}`;
    }
  }

  return trimmed;
}

export function formatFiscalYearEnd(value: string): string {
  const normalized = normalizeFiscalYearEnd(value);
  return normalized || "—";
}

export function formatFiscalYearEndLong(value: string): string {
  const normalized = normalizeFiscalYearEnd(value);
  const match = normalized.match(/^(\d{2})-(\d{2})$/);
  if (!match) return normalized || "—";
  return `${MONTH_NUMBERS[match[1]]} ${Number(match[2])}`;
}

export function formatShortDate(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(date);
}

export function formatTaxId(value: string): string {
  return value.trim() || "—";
}

export function formatFileSize(bytes: number): string {
  if (bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  const i = Math.min(
    Math.floor(Math.log(bytes) / Math.log(1024)),
    units.length - 1
  );
  const size = bytes / Math.pow(1024, i);
  return `${size.toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}

export const APP_TIMEZONE = "Asia/Kolkata";
const IST_OFFSET_MS = 330 * 60 * 1000; // Asia/Kolkata is fixed UTC+05:30 (no DST)

const dateFormatter = new Intl.DateTimeFormat("en-GB", {
  timeZone: APP_TIMEZONE,
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});

const dateTimeFormatter = new Intl.DateTimeFormat("en-GB", {
  timeZone: APP_TIMEZONE,
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

const timeFormatter = new Intl.DateTimeFormat("en-GB", {
  timeZone: APP_TIMEZONE,
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

const inrWholeFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});

const inrDecimalFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

function toDate(value: Date | string | null | undefined): Date | null {
  if (!value) return null;
  const d = value instanceof Date ? value : new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Formats a UTC Date/ISO string as DD/MM/YYYY in Asia/Kolkata. */
export function formatDateIST(value: Date | string | null | undefined): string {
  const d = toDate(value);
  if (!d) return "—";
  return dateFormatter.format(d);
}

/** Formats a UTC Date/ISO string as DD/MM/YYYY, HH:mm in Asia/Kolkata. */
export function formatDateTimeIST(value: Date | string | null | undefined): string {
  const d = toDate(value);
  if (!d) return "—";
  return dateTimeFormatter.format(d);
}

/** Formats a UTC Date/ISO string as HH:mm in Asia/Kolkata. */
export function formatTimeIST(value: Date | string | null | undefined): string {
  const d = toDate(value);
  if (!d) return "—";
  return timeFormatter.format(d);
}

/** Returns exact UTC start/end timestamps corresponding to the Asia/Kolkata calendar day. */
export function getISTDayBoundsUTC(reference: Date = new Date()): {
  start: Date;
  end: Date;
  dateKey: string;
} {
  const istMs = reference.getTime() + IST_OFFSET_MS;
  const ist = new Date(istMs);
  const year = ist.getUTCFullYear();
  const month = ist.getUTCMonth();
  const day = ist.getUTCDate();

  const startUtcMs = Date.UTC(year, month, day, 0, 0, 0, 0) - IST_OFFSET_MS;
  const endUtcMs = Date.UTC(year, month, day, 23, 59, 59, 999) - IST_OFFSET_MS;
  const dateKey = `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;

  return {
    start: new Date(startUtcMs),
    end: new Date(endUtcMs),
    dateKey,
  };
}

/** Converts YYYY-MM-DD (interpreted in Asia/Kolkata) to UTC start-of-day. */
export function istDateStringToUTCStart(dateStr: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const utc = Date.UTC(year, month, day, 0, 0, 0, 0) - IST_OFFSET_MS;
  const d = new Date(utc);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Converts YYYY-MM-DD (interpreted in Asia/Kolkata) to UTC end-of-day. */
export function istDateStringToUTCEnd(dateStr: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const utc = Date.UTC(year, month, day, 23, 59, 59, 999) - IST_OFFSET_MS;
  const d = new Date(utc);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Formats a UTC Date as YYYY-MM-DDTHH:mm for HTML datetime-local inputs in Asia/Kolkata. */
export function toISTDateTimeInputValue(value: Date | string | null | undefined): string {
  const d = toDate(value);
  if (!d) return "";
  const ist = new Date(d.getTime() + IST_OFFSET_MS);
  const yyyy = ist.getUTCFullYear();
  const mm = String(ist.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(ist.getUTCDate()).padStart(2, "0");
  const hh = String(ist.getUTCHours()).padStart(2, "0");
  const min = String(ist.getUTCMinutes()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}T${hh}:${min}`;
}

/** Parses an HTML datetime-local string (interpreted in Asia/Kolkata) into a UTC Date. */
export function parseISTDateTimeInput(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const utc = Date.UTC(year, month, day, hour, minute, 0, 0) - IST_OFFSET_MS;
  const d = new Date(utc);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Formats integer INR paise using en-IN grouping. */
export function formatINRFromPaise(paise: bigint | number | string): string {
  const value = typeof paise === "bigint" ? paise : BigInt(paise);
  const isNegative = value < 0n;
  const abs = isNegative ? -value : value;
  const rupees = Number(abs) / 100;
  const hasRemainder = abs % 100n !== 0n;
  const formatted = hasRemainder
    ? inrDecimalFormatter.format(rupees)
    : inrWholeFormatter.format(rupees);
  return isNegative ? `-${formatted}` : formatted;
}

/** Exact conversion of a rupees string/number (up to 2 decimal places) to integer paise BigInt. */
export function rupeesToPaise(input: string | number): bigint {
  const raw = String(input).trim().replace(/,/g, "");
  if (!/^\d+(?:\.\d{1,2})?$/.test(raw)) {
    throw new Error("Invalid INR amount");
  }
  const [wholePart = "0", fracPart = ""] = raw.split(".");
  const paddedFrac = fracPart.padEnd(2, "0");
  return BigInt(wholePart) * 100n + BigInt(paddedFrac);
}

/** Converts integer paise to plain rupees string for form inputs. */
export function paiseToRupeesString(paise: bigint | number | string): string {
  const value = typeof paise === "bigint" ? paise : BigInt(paise);
  const whole = value / 100n;
  const frac = value % 100n;
  if (frac === 0n) return whole.toString();
  return `${whole.toString()}.${frac.toString().padStart(2, "0")}`;
}

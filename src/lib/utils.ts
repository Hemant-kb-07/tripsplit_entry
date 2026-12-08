import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import type { ExpenseCategory } from "@/types/trip";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const CURRENCY_LOCALES: Record<string, string> = {
  INR: "en-IN",
  USD: "en-US",
  EUR: "de-DE",
  GBP: "en-GB",
  AED: "en-AE",
  SGD: "en-SG",
  THB: "th-TH",
  JPY: "ja-JP",
};

export const CATEGORY_LABELS: Record<ExpenseCategory, string> = {
  stay: "Stay",
  food: "Food",
  transport: "Transport",
  activities: "Activities",
  shopping: "Shopping",
  other: "Other",
};

export function normalizeCategory(raw: string): ExpenseCategory {
  const lower = (raw || "").toLowerCase();
  if (lower === "activity" || lower === "activities") return "activities";
  if (
    lower === "stay" ||
    lower === "food" ||
    lower === "transport" ||
    lower === "shopping" ||
    lower === "other"
  ) {
    return lower;
  }
  return "other";
}

export function toPaise(amount: number): number {
  return Math.round(amount * 100);
}

export function formatCurrency(amount: number, currency = "INR"): string {
  const safeAmount = Number.isFinite(amount) ? amount : 0;
  const code = (currency || "INR").toUpperCase();
  const locale = CURRENCY_LOCALES[code] ?? "en-IN";
  try {
    return new Intl.NumberFormat(locale, {
      style: "currency",
      currency: code,
      minimumFractionDigits: Math.abs(safeAmount % 1) < 0.005 ? 0 : 2,
      maximumFractionDigits: 2,
    }).format(safeAmount);
  } catch {
    return `${code} ${safeAmount.toFixed(2)}`;
  }
}

export function formatPaise(paise: number, currency = "INR"): string {
  const safePaise = Number.isFinite(paise) ? Math.round(paise) : 0;
  const code = (currency || "INR").toUpperCase();
  const locale = CURRENCY_LOCALES[code] ?? "en-IN";
  const hasRemainder = Math.abs(safePaise % 100) !== 0;
  try {
    return new Intl.NumberFormat(locale, {
      style: "currency",
      currency: code,
      minimumFractionDigits: hasRemainder ? 2 : 0,
      maximumFractionDigits: 2,
    }).format(safePaise / 100);
  } catch {
    return `${code} ${(safePaise / 100).toFixed(2)}`;
  }
}

export function formatShortDate(dateStr?: string | null): string {
  if (!dateStr) return "—";
  const datePart = dateStr.slice(0, 10);
  const parsed = new Date(`${datePart}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return parsed.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function formatChartDate(dateStr: string): string {
  const datePart = dateStr.slice(0, 10);
  const parsed = new Date(`${datePart}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return parsed.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
  });
}

export function formatDateTimeShort(
  dateTime?: string | null,
  fallbackDate?: string | null
): string {
  if (dateTime && dateTime.includes("T")) {
    const parsed = new Date(dateTime);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toLocaleString("en-IN", {
        day: "numeric",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
      });
    }
  }
  return formatShortDate(dateTime || fallbackDate);
}

export function formatDateRange(startDate?: string, endDate?: string): string {
  if (!startDate && !endDate) return "Flexible dates";
  if (startDate && !endDate) return `From ${formatShortDate(startDate)}`;
  if (!startDate && endDate) return `Until ${formatShortDate(endDate)}`;
  const start = new Date(`${startDate}T00:00:00`);
  const end = new Date(`${endDate}T00:00:00`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    return `${startDate} – ${endDate}`;
  }
  const sameYear = start.getFullYear() === end.getFullYear();
  const startFormatted = start.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    ...(sameYear ? {} : { year: "numeric" }),
  });
  const endFormatted = end.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
  return `${startFormatted} – ${endFormatted}`;
}

export function todayISODate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function nowDateTimeLocal(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  const hh = String(now.getHours()).padStart(2, "0");
  const mm = String(now.getMinutes()).padStart(2, "0");
  return `${y}-${m}-${d}T${hh}:${mm}`;
}

const INVITE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function generateInviteCode(length = 6): string {
  let result = "";
  for (let i = 0; i < length; i++) {
    result += INVITE_CHARS[Math.floor(Math.random() * INVITE_CHARS.length)];
  }
  return result;
}

export function parseInviteInput(raw: string): {
  tripId?: string;
  inviteCode?: string;
} {
  const trimmed = raw.trim();
  if (!trimmed) return {};

  if (trimmed.includes("://") || trimmed.includes("/trip/")) {
    try {
      const url = new URL(
        trimmed.startsWith("http")
          ? trimmed
          : `https://example.com${trimmed.startsWith("/") ? "" : "/"}${trimmed}`
      );
      const codeParam = url.searchParams.get("code")?.trim().toUpperCase();
      const match = url.pathname.match(/\/trip\/([^/?#]+)/);
      const tripId = match?.[1];
      return {
        tripId: tripId || undefined,
        inviteCode: codeParam && codeParam.length === 6 ? codeParam : undefined,
      };
    } catch {
      // Fallback
    }
  }

  const codeCandidate = trimmed.toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (codeCandidate.length === 6) {
    return { inviteCode: codeCandidate };
  }

  return { tripId: trimmed };
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

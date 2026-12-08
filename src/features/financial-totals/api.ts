import { invoke } from "@tauri-apps/api/core";
import { authError } from "../auth/api";

export type DailyReport = {
  localDate: string;
  grossMinor: number;
  refundMinor: number;
  netMinor: number;
};

const canonicalDatePattern = /^\d{4}-\d{2}-\d{2}$/;

export function todayLocalDate(): string {
  const now = new Date();
  return [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, "0"),
    String(now.getDate()).padStart(2, "0"),
  ].join("-");
}

export function isCanonicalDate(value: string): boolean {
  if (!canonicalDatePattern.test(value)) {
    return false;
  }
  const [yearText, monthText, dayText] = value.split("-");
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const parsed = new Date(year, month - 1, day);
  return (
    parsed.getFullYear() === year &&
    parsed.getMonth() === month - 1 &&
    parsed.getDate() === day
  );
}

export const financialTotalsApi = {
  daily: (token: string, localDate: string) =>
    invoke<DailyReport>("reports_daily", { token, localDate }),
};

export function financialTotalsError(failure: unknown): string {
  if (failure && typeof failure === "object" && "auth" in failure) {
    return authError(failure.auth);
  }
  switch (failure) {
    case "invalid_date":
      return "اختار تاريخ صحيح.";
    case "license_required":
      return "تفعيل Flowery مطلوب.";
    case "storage":
      return "تعذّر قراءة التقرير من قاعدة البيانات. حاول مرة تانية.";
    default:
      return "تعذّر تحميل التقرير المالي. راجع الصلاحيات وحاول مرة تانية.";
  }
}

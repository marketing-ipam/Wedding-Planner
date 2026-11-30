const vnd = new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND", maximumFractionDigits: 0 });
const compact = new Intl.NumberFormat("vi-VN", { notation: "compact", maximumFractionDigits: 1 });

export function formatVND(n: number): string {
  return vnd.format(n || 0);
}

/** 125.000.000 → "125 Tr" — dùng cho trục biểu đồ */
export function formatCompact(n: number): string {
  return compact.format(n || 0);
}

export function formatDate(d: string | null | undefined): string {
  if (!d) return "";
  const [y, m, day] = d.slice(0, 10).split("-");
  return `${day}/${m}/${y}`;
}

export function formatDateTime(d: string | null | undefined): string {
  if (!d) return "";
  return new Date(d).toLocaleString("vi-VN", { dateStyle: "short", timeStyle: "short" });
}

/** Số ngày từ hôm nay (theo giờ địa phương) đến ngày yyyy-mm-dd; âm nếu đã qua. */
export function daysUntil(d: string, today: Date = new Date()): number {
  const [y, m, day] = d.slice(0, 10).split("-").map(Number);
  const target = Date.UTC(y, m - 1, day);
  const now = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.round((target - now) / 86_400_000);
}

/** Đọc số tiền người dùng nhập: "15.000.000", "15,000,000", "15000000" */
export function parseMoney(v: FormDataEntryValue | null): number {
  if (v == null) return 0;
  const digits = String(v).replace(/[^\d]/g, "");
  return digits ? Number(digits) : 0;
}

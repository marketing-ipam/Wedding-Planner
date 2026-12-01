import { daysUntil } from "./format";

export type Urgency = "overdue" | "red" | "yellow" | "green";

export interface Thresholds {
  /** ≤ red ngày → đỏ (gần hạn chót) */
  red: number;
  /** ≤ yellow ngày → vàng (sắp đến hạn) ; còn lại xanh (còn xa) */
  yellow: number;
}

/** Hạn chót công việc */
export const TASK_THRESHOLDS: Thresholds = { red: 3, yellow: 14 };
/** Mốc sự kiện (giai đoạn, ngày cưới) — cần chuẩn bị sớm hơn nên ngưỡng rộng hơn */
export const MILESTONE_THRESHOLDS: Thresholds = { red: 7, yellow: 30 };

export function urgencyOf(days: number, th: Thresholds = TASK_THRESHOLDS): Urgency {
  if (days < 0) return "overdue";
  if (days <= th.red) return "red";
  if (days <= th.yellow) return "yellow";
  return "green";
}

export function urgencyForDate(date: string, th: Thresholds = TASK_THRESHOLDS, today = new Date()) {
  const days = daysUntil(date, today);
  return { days, urgency: urgencyOf(days, th) };
}

const RANK: Record<Urgency, number> = { overdue: 3, red: 2, yellow: 1, green: 0 };

/** Mức khẩn cấp nhất trong danh sách (bỏ qua null). */
export function worstUrgency(list: (Urgency | null | undefined)[]): Urgency | null {
  let best: Urgency | null = null;
  for (const u of list) if (u && (best === null || RANK[u] > RANK[best])) best = u;
  return best;
}

/** "Quá hạn 2 ngày" / "Hôm nay" / "Ngày mai" / "Còn 12 ngày" */
export function dueText(days: number): string {
  if (days < 0) return `Quá hạn ${-days} ngày`;
  if (days === 0) return "Hôm nay";
  if (days === 1) return "Ngày mai";
  return `Còn ${days} ngày`;
}

/** Lớp màu cho từng mức — luôn đi kèm chữ + biểu tượng, không chỉ dựa vào màu. */
export const URGENCY_STYLES: Record<Urgency, { chip: string; dot: string; border: string; icon: string; label: string }> = {
  overdue: { chip: "bg-red-600 text-white", dot: "bg-red-600", border: "border-l-red-600", icon: "⚠", label: "Quá hạn" },
  red: { chip: "bg-red-50 text-red-700 ring-1 ring-inset ring-red-200", dot: "bg-red-500", border: "border-l-red-500", icon: "⏰", label: "Gần hạn chót" },
  yellow: { chip: "bg-amber-50 text-amber-800 ring-1 ring-inset ring-amber-200", dot: "bg-amber-400", border: "border-l-amber-400", icon: "◷", label: "Sắp đến hạn" },
  green: { chip: "bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200", dot: "bg-emerald-500", border: "border-l-emerald-500", icon: "✓", label: "Còn xa" },
};

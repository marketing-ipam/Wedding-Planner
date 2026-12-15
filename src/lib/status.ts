import { daysUntil } from "./format";
import type { Status } from "./types";
import { STATUS_ORDER } from "./types";

/**
 * Trạng thái hiển thị: việc chưa hoàn thành mà đã qua hạn chót tự hiện "Quá hạn",
 * kể cả khi người dùng chưa chọn trạng thái đó.
 */
export function effectiveStatus(status: Status, dueDate: string | null, today: Date = new Date()): Status {
  if (status === "done" || status === "overdue") return status;
  if (dueDate && daysUntil(dueDate, today) < 0) return "overdue";
  return status;
}

/** Màu theo trạng thái — luôn đi kèm chữ, không chỉ dựa vào màu. */
export const STATUS_STYLES: Record<Status, { chip: string; select: string; dot: string; bar: string; tile: string; icon: string }> = {
  todo: {
    chip: "bg-slate-100 text-slate-700 ring-1 ring-inset ring-slate-200",
    select: "bg-slate-100 text-slate-700 border-slate-300",
    dot: "bg-slate-400",
    bar: "bg-slate-400",
    tile: "border-slate-200 bg-slate-50 text-slate-700",
    icon: "○",
  },
  in_progress: {
    chip: "bg-blue-50 text-blue-700 ring-1 ring-inset ring-blue-200",
    select: "bg-blue-50 text-blue-700 border-blue-300",
    dot: "bg-blue-600",
    bar: "bg-blue-600",
    tile: "border-blue-200 bg-blue-50 text-blue-800",
    icon: "◐",
  },
  done: {
    chip: "bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200",
    select: "bg-emerald-50 text-emerald-700 border-emerald-300",
    dot: "bg-emerald-600",
    bar: "bg-emerald-600",
    tile: "border-emerald-200 bg-emerald-50 text-emerald-800",
    icon: "●",
  },
  overdue: {
    chip: "bg-orange-50 text-orange-700 ring-1 ring-inset ring-orange-300",
    select: "bg-orange-50 text-orange-700 border-orange-400",
    dot: "bg-orange-600",
    bar: "bg-orange-600",
    tile: "border-orange-300 bg-orange-50 text-orange-800",
    icon: "⚠",
  },
};

export type StatusCounts = Record<Status, number> & { total: number };

export function countByStatus(items: { status: Status; due_date: string | null }[], today: Date = new Date()): StatusCounts {
  const c = { todo: 0, in_progress: 0, done: 0, overdue: 0, total: items.length } as StatusCounts;
  for (const it of items) c[effectiveStatus(it.status, it.due_date, today)]++;
  return c;
}

export { STATUS_ORDER };

/**
 * Trạng thái của công việc lớn khi có việc con:
 * - tất cả việc con hoàn thành → Hoàn thành
 * - có việc con quá hạn, hoặc công việc lớn đã qua hạn chót mà chưa xong → Quá hạn
 * - có việc con đang thực hiện hoặc đã xong một phần → Đang thực hiện
 * - còn lại → Chưa thực hiện
 * Công việc chưa có việc con giữ trạng thái chọn tay.
 */
export function deriveTaskStatus(
  task: { status: Status; due_date: string | null },
  subs: { status: Status; due_date: string | null }[],
  today: Date = new Date(),
): Status {
  if (!subs.length) return task.status;
  const states = subs.map((s) => effectiveStatus(s.status, s.due_date, today));
  if (states.every((s) => s === "done")) return "done";
  if (states.includes("overdue")) return "overdue";
  if (task.due_date && daysUntil(task.due_date, today) < 0) return "overdue";
  if (states.some((s) => s === "in_progress" || s === "done")) return "in_progress";
  return "todo";
}

/** Gán trạng thái tự tính (và người/lúc hoàn thành) cho các công việc có việc con. */
export function applyDerivedStatus<
  T extends { id: string; status: Status; due_date: string | null; completed_by: string | null; completed_at: string | null },
>(
  tasks: T[],
  subtasks: { task_id: string; status: Status; due_date: string | null; completed_by: string | null; completed_at: string | null }[],
  today: Date = new Date(),
): T[] {
  const byTask = new Map<string, typeof subtasks>();
  for (const s of subtasks) byTask.set(s.task_id, [...(byTask.get(s.task_id) ?? []), s]);
  return tasks.map((t) => {
    const subs = byTask.get(t.id);
    if (!subs?.length) return t;
    const status = deriveTaskStatus(t, subs, today);
    if (status !== "done") return { ...t, status, completed_by: null, completed_at: null };
    const last = [...subs].sort((a, b) => (b.completed_at ?? "").localeCompare(a.completed_at ?? ""))[0];
    return { ...t, status, completed_by: last.completed_by, completed_at: last.completed_at };
  });
}

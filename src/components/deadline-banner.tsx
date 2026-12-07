import Link from "next/link";
import type { Subtask, Task } from "@/lib/types";
import { TASK_THRESHOLDS, urgencyForDate } from "@/lib/deadline";

/** Thanh thông báo trên đầu mọi trang khi có việc / hạng mục con quá hạn hoặc gần hạn chót. */
export function DeadlineBanner({ tasks, subtasks = [] }: { tasks: Task[]; subtasks?: Subtask[] }) {
  let overdue = 0;
  let near = 0;
  const count = (date: string | null) => {
    if (!date) return;
    const { urgency } = urgencyForDate(date, TASK_THRESHOLDS);
    if (urgency === "overdue") overdue++;
    else if (urgency === "red") near++;
  };
  const openTaskIds = new Set<string>();
  for (const t of tasks) {
    if (t.status === "done") continue;
    openTaskIds.add(t.id);
    if (t.status === "overdue") overdue++;
    else count(t.due_date);
  }
  // Hạng mục con chưa xong của các công việc chưa xong
  for (const s of subtasks) {
    if (s.done || !openTaskIds.has(s.task_id)) continue;
    if (s.status === "overdue") overdue++;
    else count(s.due_date);
  }
  if (!overdue && !near) return null;

  return (
    <div className="border-b border-red-200 bg-red-50 text-red-800" role="status">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-2 text-sm">
        <span>
          <span aria-hidden>⚠ </span>
          {overdue > 0 && <b>{overdue} mục quá hạn</b>}
          {overdue > 0 && near > 0 && " · "}
          {near > 0 && <b>{near} mục đến hạn trong {TASK_THRESHOLDS.red} ngày tới</b>}
          <span className="text-red-700/80"> (công việc & hạng mục con)</span>
        </span>
        <Link href="/tasks?due=urgent" className="font-semibold underline underline-offset-2">
          Xem ngay
        </Link>
      </div>
    </div>
  );
}

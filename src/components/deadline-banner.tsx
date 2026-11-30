import Link from "next/link";
import type { Task } from "@/lib/types";
import { TASK_THRESHOLDS, urgencyForDate } from "@/lib/deadline";

/** Thanh thông báo trên đầu mọi trang khi có việc quá hạn / gần hạn chót. */
export function DeadlineBanner({ tasks }: { tasks: Task[] }) {
  let overdue = 0;
  let near = 0;
  for (const t of tasks) {
    if (t.status === "done" || !t.due_date) continue;
    const { urgency } = urgencyForDate(t.due_date, TASK_THRESHOLDS);
    if (urgency === "overdue") overdue++;
    else if (urgency === "red") near++;
  }
  if (!overdue && !near) return null;

  return (
    <div className="border-b border-red-200 bg-red-50 text-red-800" role="status">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-2 text-sm">
        <span>
          <span aria-hidden>⚠ </span>
          {overdue > 0 && <b>{overdue} việc quá hạn</b>}
          {overdue > 0 && near > 0 && " · "}
          {near > 0 && <b>{near} việc đến hạn trong {TASK_THRESHOLDS.red} ngày tới</b>}
        </span>
        <Link href="/tasks?due=urgent" className="font-semibold underline underline-offset-2">
          Xem ngay
        </Link>
      </div>
    </div>
  );
}

import Link from "next/link";
import { STATUS_LABELS } from "@/lib/types";
import { STATUS_ORDER, STATUS_STYLES, type StatusCounts } from "@/lib/status";

/** Số lượng công việc & hạng mục con theo trạng thái, kèm thanh tỉ lệ. Bấm vào ô để lọc danh sách. */
export function StatusSummary({ tasks, subtasks }: { tasks: StatusCounts; subtasks: StatusCounts }) {
  return (
    <section className="card">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-display text-xl font-semibold">Trạng thái công việc</h2>
        <span className="text-xs text-muted">Bấm vào một ô để xem danh sách</span>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {STATUS_ORDER.map((st) => {
          const s = STATUS_STYLES[st];
          return (
            <Link
              key={st}
              href={`/tasks?status=${st}`}
              className={`rounded-xl border p-3 transition hover:shadow-sm ${s.tile}`}
            >
              <div className="flex items-center gap-1.5 text-xs font-medium">
                <span className={`h-2 w-2 rounded-full ${s.dot}`} aria-hidden />
                {STATUS_LABELS[st]}
              </div>
              <div className="mt-1 font-display text-3xl font-semibold tabular-nums leading-none">{tasks[st]}</div>
              <div className="mt-1 text-[11px] opacity-80">
                công việc{subtasks.total > 0 && <> · {subtasks[st]} hạng mục con</>}
              </div>
            </Link>
          );
        })}
      </div>

      <StatusBar label="Công việc" counts={tasks} />
      {subtasks.total > 0 && <StatusBar label="Hạng mục con" counts={subtasks} />}
    </section>
  );
}

function StatusBar({ label, counts }: { label: string; counts: StatusCounts }) {
  if (!counts.total) return null;
  const parts = STATUS_ORDER.filter((st) => counts[st] > 0);
  return (
    <div className="mt-3">
      <div className="mb-1 flex justify-between text-xs text-muted">
        <span>{label}</span>
        <span className="tabular-nums">
          {counts.done}/{counts.total} hoàn thành · {Math.round((counts.done / counts.total) * 100)}%
        </span>
      </div>
      <div
        className="flex h-2.5 gap-0.5 overflow-hidden rounded-full bg-line"
        role="img"
        aria-label={`${label}: ${parts.map((st) => `${counts[st]} ${STATUS_LABELS[st].toLowerCase()}`).join(", ")}`}
      >
        {parts.map((st) => (
          <div
            key={st}
            className={`${STATUS_STYLES[st].bar} first:rounded-l-full last:rounded-r-full`}
            style={{ width: `${(counts[st] / counts.total) * 100}%` }}
            title={`${STATUS_LABELS[st]}: ${counts[st]}`}
          />
        ))}
      </div>
    </div>
  );
}

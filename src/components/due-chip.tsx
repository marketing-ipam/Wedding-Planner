import { dueText, MILESTONE_THRESHOLDS, TASK_THRESHOLDS, URGENCY_STYLES, urgencyForDate } from "@/lib/deadline";
import { formatDate } from "@/lib/format";

/** Nhãn hạn chót có màu cảnh báo: đỏ (gần hạn / quá hạn), vàng (sắp đến), xanh (còn xa). */
export function DueChip({
  date,
  milestone = false,
  showDate = false,
  prefix,
  className = "",
}: {
  date: string;
  milestone?: boolean;
  showDate?: boolean;
  /** Chữ đứng trước, VD "Mục con:" */
  prefix?: string;
  className?: string;
}) {
  const { days, urgency } = urgencyForDate(date, milestone ? MILESTONE_THRESHOLDS : TASK_THRESHOLDS);
  const s = URGENCY_STYLES[urgency];
  return (
    <span className={`chip gap-1 ${s.chip} ${className}`} title={`${s.label} — hạn ${formatDate(date)}`} suppressHydrationWarning>
      <span aria-hidden>{s.icon}</span>
      {prefix && <span>{prefix}</span>}
      {dueText(days)}
      {showDate && <span className="opacity-75">· {formatDate(date)}</span>}
    </span>
  );
}

/** Chú thích ý nghĩa màu */
export function UrgencyLegend({ milestone = false }: { milestone?: boolean }) {
  const th = milestone ? MILESTONE_THRESHOLDS : TASK_THRESHOLDS;
  const items = [
    ["red", `≤ ${th.red} ngày hoặc quá hạn`],
    ["yellow", `≤ ${th.yellow} ngày`],
    ["green", `> ${th.yellow} ngày`],
  ] as const;
  return (
    <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-muted">
      {items.map(([k, text]) => (
        <span key={k} className="inline-flex items-center gap-1">
          <span className={`h-2 w-2 rounded-full ${URGENCY_STYLES[k].dot}`} aria-hidden />
          {text}
        </span>
      ))}
    </div>
  );
}

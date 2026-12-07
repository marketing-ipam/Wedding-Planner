"use client";

import type { Status } from "@/lib/types";
import { STATUS_LABELS } from "@/lib/types";
import { effectiveStatus, STATUS_ORDER, STATUS_STYLES } from "@/lib/status";

/**
 * Ô drop-down chọn trạng thái, tô màu theo trạng thái đang hiển thị:
 * xám (Chưa thực hiện), xanh dương (Đang thực hiện), xanh lá (Hoàn thành), đỏ cam (Quá hạn).
 * Việc chưa hoàn thành mà đã qua hạn chót tự hiện "Quá hạn".
 */
export function StatusSelect({
  status,
  dueDate,
  onChange,
  label,
  size = "sm",
}: {
  status: Status;
  dueDate: string | null;
  onChange: (s: Status) => void;
  /** Mô tả cho trình đọc màn hình, VD "Trạng thái: Đặt nhà hàng" */
  label: string;
  size?: "xs" | "sm";
}) {
  const shown = effectiveStatus(status, dueDate);
  const auto = shown === "overdue" && status !== "overdue";
  const s = STATUS_STYLES[shown];
  return (
    <span className="relative inline-flex" onClick={(e) => e.stopPropagation()}>
      <select
        value={shown}
        aria-label={label}
        title={auto ? "Tự chuyển “Quá hạn” vì đã qua hạn chót — chọn “Hoàn thành” khi xong" : undefined}
        onChange={(e) => onChange(e.target.value as Status)}
        className={`cursor-pointer appearance-none rounded-full border font-medium outline-none transition focus:ring-2 focus:ring-rose/20 ${s.select} ${
          size === "xs" ? "py-0.5 pl-5 pr-5 text-[11px]" : "py-1 pl-6 pr-6 text-xs"
        }`}
      >
        {STATUS_ORDER.map((v) => (
          <option key={v} value={v}>
            {STATUS_LABELS[v]}
          </option>
        ))}
      </select>
      <span
        className={`pointer-events-none absolute top-1/2 -translate-y-1/2 rounded-full ${s.dot} ${size === "xs" ? "left-2 h-1.5 w-1.5" : "left-2.5 h-2 w-2"}`}
        aria-hidden
      />
      <svg
        width="10"
        height="10"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
        className={`pointer-events-none absolute top-1/2 -translate-y-1/2 opacity-70 ${size === "xs" ? "right-1.5" : "right-2"}`}
        aria-hidden
      >
        <path d="M6 9l6 6 6-6" />
      </svg>
    </span>
  );
}

/** Nhãn trạng thái chỉ để xem (không chọn được). */
export function StatusChip({ status, dueDate }: { status: Status; dueDate: string | null }) {
  const shown = effectiveStatus(status, dueDate);
  const s = STATUS_STYLES[shown];
  return (
    <span className={`chip gap-1 ${s.chip}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${s.dot}`} aria-hidden />
      {STATUS_LABELS[shown]}
    </span>
  );
}

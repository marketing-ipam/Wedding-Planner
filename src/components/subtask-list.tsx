"use client";

import { useRef, useState, useTransition } from "react";
import { SortableContext, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { addSubtask } from "@/app/(app)/actions";
import { DueChip } from "./due-chip";
import { StatusSelect } from "./status-select";
import type { Member, Status, Subtask, Task } from "@/lib/types";
import { CATEGORY_LABELS, PAID_BY_ORDER } from "@/lib/types";
import { formatVND } from "@/lib/format";
import { effectiveCost } from "@/lib/stats";

/** Danh sách việc con của một công việc lớn: kéo thả sắp xếp, trạng thái, hạn chót, chi phí; bút chì mở chi tiết. */
export function SubtaskList({
  id,
  task,
  subtasks,
  members,
  paidByOf,
  photosOf,
  dragEnabled,
  onToggle,
  onStatus,
  onEdit,
}: {
  id: string;
  task: Task;
  subtasks: Subtask[];
  members: Member[];
  /** Ai đã trả cho từng việc con */
  paidByOf: (s: Subtask) => string[];
  photosOf: (s: Subtask) => number;
  dragEnabled: boolean;
  onToggle: (s: Subtask) => void;
  onStatus: (s: Subtask, status: Status) => void;
  onEdit: (s: Subtask) => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const titleRef = useRef<HTMLInputElement>(null);
  const dateRef = useRef<HTMLInputElement>(null);
  const nameOf = (uid: string | null) => members.find((m) => m.user_id === uid)?.display_name ?? "";

  const add = () => {
    const title = titleRef.current?.value ?? "";
    if (!title.trim()) {
      titleRef.current?.focus();
      return;
    }
    const due = dateRef.current?.value || null;
    start(async () => {
      setError(null);
      const r = await addSubtask(task.id, title, due);
      if (r?.error) setError(r.error);
      else {
        if (titleRef.current) titleRef.current.value = "";
        if (dateRef.current) dateRef.current.value = "";
        titleRef.current?.focus();
      }
    });
  };

  return (
    <div id={id} className="mt-2 rounded-xl border border-line bg-paper/60 p-2 sm:ml-9">
      <SortableContext id={`subs:${task.id}`} items={subtasks.map((s) => `s:${s.id}`)} strategy={verticalListSortingStrategy}>
        {subtasks.length > 0 ? (
          <ul className="space-y-0.5">
            {subtasks.map((s) => (
              <SubtaskRow
                key={s.id}
                subtask={s}
                taskId={task.id}
                parentCategory={task.category}
                dragEnabled={dragEnabled}
                doneBy={nameOf(s.completed_by)}
                payers={paidByOf(s)}
                photos={photosOf(s)}
                onToggle={() => onToggle(s)}
                onStatus={(st) => onStatus(s, st)}
                onEdit={() => onEdit(s)}
              />
            ))}
          </ul>
        ) : (
          <p className="px-1.5 py-1 text-xs text-muted">
            Chưa có việc con. Thêm việc con để ghi chi phí, thanh toán, ảnh{dragEnabled && " — hoặc kéo việc con từ công việc khác thả vào đây"}.
          </p>
        )}
      </SortableContext>

      <div className={`flex flex-wrap items-center gap-2 px-1 ${subtasks.length ? "mt-1.5 border-t border-line pt-2" : "mt-1"}`}>
        <input
          ref={titleRef}
          className="input min-w-0 flex-1 basis-40 !py-1.5"
          placeholder={subtasks.length ? "Thêm việc con…" : "Thêm việc con đầu tiên…"}
          aria-label="Tên việc con mới"
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              add();
            }
          }}
        />
        <input ref={dateRef} type="date" className="input w-auto !py-1.5" aria-label="Hạn chót việc con" />
        <button type="button" className="btn-primary !px-3 !py-1.5" disabled={pending} onClick={add}>
          {pending ? "…" : "Thêm"}
        </button>
      </div>
      {error && <p className="px-1.5 pt-1 text-xs text-danger">{error}</p>}
    </div>
  );
}

function SubtaskRow({
  subtask: s,
  taskId,
  parentCategory,
  dragEnabled,
  doneBy,
  payers,
  photos,
  onToggle,
  onStatus,
  onEdit,
}: {
  subtask: Subtask;
  taskId: string;
  parentCategory: string;
  dragEnabled: boolean;
  doneBy: string;
  payers: string[];
  photos: number;
  onToggle: () => void;
  onStatus: (s: Status) => void;
  onEdit: () => void;
}) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
    id: `s:${s.id}`,
    data: { type: "subtask", taskId },
    disabled: !dragEnabled,
  });
  const cost = effectiveCost(s);
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={`group flex items-start gap-1.5 rounded-lg px-1 py-1.5 hover:bg-surface ${isDragging ? "relative z-10 opacity-40" : ""}`}
    >
      {dragEnabled && (
        <DragHandle ref={setActivatorNodeRef} label={`Kéo để sắp xếp: ${s.title}`} {...attributes} {...listeners} small />
      )}
      <button
        onClick={onToggle}
        aria-label={s.done ? `Đánh dấu chưa xong: ${s.title}` : `Đánh dấu đã xong: ${s.title}`}
        className="-m-1 mt-[-3px] shrink-0 p-1.5"
      >
        <span
          className={`flex h-4 w-4 items-center justify-center rounded-full border-2 transition ${
            s.done ? "border-sage bg-sage text-white" : "border-muted/40 hover:border-rose"
          }`}
        >
          {s.done && (
            <svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="4" aria-hidden>
              <path d="M5 12l5 5 9-10" />
            </svg>
          )}
        </span>
      </button>
      <div className="min-w-0 flex-1">
        <button onClick={onEdit} className="block w-full text-left">
          <span className={`break-words text-sm ${s.done ? "text-muted line-through" : ""}`}>{s.title}</span>
        </button>
        <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
          <StatusSelect size="xs" status={s.status} dueDate={s.due_date} label={`Trạng thái việc con: ${s.title}`} onChange={onStatus} />
          {s.done ? doneBy && <span className="chip bg-sage-soft text-sage">✓ {doneBy}</span> : s.due_date && <DueChip date={s.due_date} showDate />}
          {s.category !== "other" && s.category !== parentCategory && <span className="chip bg-paper text-muted">{CATEGORY_LABELS[s.category]}</span>}
          {(cost > 0 || s.paid_amount > 0) && (
            <span className="chip bg-gold-soft text-gold tabular-nums" title={payers.length ? `Đã trả bởi ${payers.join(", ")}` : undefined}>
              {formatVND(cost || s.paid_amount)}
              {s.paid_amount > 0 && (cost && s.paid_amount >= cost ? " · đã trả đủ" : ` · đã trả ${formatVND(s.paid_amount)}`)}
            </span>
          )}
          {photos > 0 && <span className="chip bg-paper text-muted">📷 {photos}</span>}
          {s.notes && <span className="chip bg-paper text-muted" title={s.notes}>📝</span>}
        </div>
      </div>
      <button
        onClick={onEdit}
        className="shrink-0 rounded-md p-1.5 text-muted hover:bg-paper hover:text-ink"
        aria-label={`Sửa chi tiết việc con "${s.title}"`}
        title="Chi tiết: chi phí, thanh toán, ảnh, ghi chú"
      >
        <PencilIcon size={15} />
      </button>
    </li>
  );
}

/** Tay nắm kéo thả (⋮⋮). Chỉ tay nắm mới kéo được, nên cuộn và bấm vào hàng không bị kéo nhầm. */
export function DragHandle({
  ref,
  label,
  small = false,
  ...props
}: { ref?: (el: HTMLElement | null) => void; label: string; small?: boolean } & React.HTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      ref={ref}
      type="button"
      aria-label={label}
      title="Giữ và kéo để sắp xếp"
      className={`shrink-0 cursor-grab touch-none rounded-md text-muted/60 hover:bg-paper hover:text-ink active:cursor-grabbing ${small ? "-ml-0.5 mt-[-2px] p-1" : "-ml-2 p-1"}`}
      {...props}
    >
      <svg width={small ? 12 : 14} height={small ? 16 : 18} viewBox="0 0 12 18" fill="currentColor" aria-hidden>
        <circle cx="3" cy="3" r="1.5" />
        <circle cx="9" cy="3" r="1.5" />
        <circle cx="3" cy="9" r="1.5" />
        <circle cx="9" cy="9" r="1.5" />
        <circle cx="3" cy="15" r="1.5" />
        <circle cx="9" cy="15" r="1.5" />
      </svg>
    </button>
  );
}

export function PencilIcon({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
    </svg>
  );
}

export { PAID_BY_ORDER };

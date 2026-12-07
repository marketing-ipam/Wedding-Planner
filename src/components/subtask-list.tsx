"use client";

import { useRef, useState, useTransition } from "react";
import { addSubtask, deleteSubtask, updateSubtask } from "@/app/(app)/actions";
import { DueChip } from "./due-chip";
import { StatusSelect } from "./status-select";
import type { Member, Status, Subtask, Task } from "@/lib/types";
import { formatDate } from "@/lib/format";

/** Danh sách hạng mục con của một công việc: tích xong, hạn chót riêng, thêm/sửa/xoá. */
export function SubtaskList({
  id,
  task,
  subtasks,
  members,
  onToggle,
  onStatus,
  onCompleteTask,
}: {
  id: string;
  task: Task;
  subtasks: Subtask[];
  members: Member[];
  onToggle: (s: Subtask) => void;
  onStatus: (s: Subtask, status: Status) => void;
  onCompleteTask: () => void;
}) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const titleRef = useRef<HTMLInputElement>(null);
  const dateRef = useRef<HTMLInputElement>(null);

  const doneCount = subtasks.filter((s) => s.done).length;
  const allDone = subtasks.length > 0 && doneCount === subtasks.length;
  const nameOf = (uid: string | null) => members.find((m) => m.user_id === uid)?.display_name ?? "";

  const run = (fn: () => Promise<{ error?: string } | undefined>, after?: () => void) =>
    start(async () => {
      setError(null);
      const r = await fn();
      if (r?.error) setError(r.error);
      else after?.();
    });

  const add = () => {
    const title = titleRef.current?.value ?? "";
    if (!title.trim()) {
      titleRef.current?.focus();
      return;
    }
    const due = dateRef.current?.value || null;
    run(
      () => addSubtask(task.id, title, due),
      () => {
        if (titleRef.current) titleRef.current.value = "";
        if (dateRef.current) dateRef.current.value = "";
        titleRef.current?.focus();
      },
    );
  };

  return (
    <div id={id} className="mt-2 rounded-xl border border-line bg-paper/60 p-2 sm:ml-9">
      {subtasks.length > 0 && (
        <ul className="space-y-0.5">
          {subtasks.map((s) =>
            editingId === s.id ? (
              <EditRow
                key={s.id}
                subtask={s}
                pending={pending}
                onCancel={() => setEditingId(null)}
                onSave={(title, due) => run(() => updateSubtask(s.id, { title, due_date: due }), () => setEditingId(null))}
                onDelete={() => {
                  if (confirm(`Xoá hạng mục "${s.title}"?`)) run(() => deleteSubtask(s.id), () => setEditingId(null));
                }}
              />
            ) : (
              <li key={s.id} className="group flex items-start gap-2 rounded-lg px-1.5 py-1.5 hover:bg-surface">
                <button
                  onClick={() => onToggle(s)}
                  aria-label={s.done ? `Đánh dấu chưa xong: ${s.title}` : `Đánh dấu đã xong: ${s.title}`}
                  className="-m-1.5 mt-[-3px] shrink-0 p-1.5"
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
                  <span className={`block break-words text-sm ${s.done ? "text-muted line-through" : ""}`}>{s.title}</span>
                  <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                    <StatusSelect
                      size="xs"
                      status={s.status}
                      dueDate={s.due_date}
                      label={`Trạng thái hạng mục: ${s.title}`}
                      onChange={(st) => onStatus(s, st)}
                    />
                    {s.done
                      ? s.completed_by && <span className="chip bg-sage-soft text-sage">✓ {nameOf(s.completed_by)}</span>
                      : s.due_date && <DueChip date={s.due_date} showDate />}
                  </div>
                </div>
                <button
                  onClick={() => setEditingId(s.id)}
                  className="shrink-0 rounded-md p-1 text-muted hover:bg-paper hover:text-ink"
                  aria-label={`Sửa hạng mục "${s.title}"`}
                  title="Sửa"
                >
                  <PencilIcon size={14} />
                </button>
              </li>
            ),
          )}
        </ul>
      )}

      {allDone && task.status !== "done" && (
        <button
          onClick={onCompleteTask}
          className="mx-1.5 my-1 rounded-lg bg-sage-soft px-2.5 py-1 text-xs font-medium text-sage hover:bg-sage/20"
        >
          ✓ Đã xong cả {subtasks.length} hạng mục — đánh dấu công việc hoàn thành
        </button>
      )}

      <div className={`flex flex-wrap items-center gap-2 px-1 ${subtasks.length ? "mt-1.5 border-t border-line pt-2" : ""}`}>
        <input
          ref={titleRef}
          className="input min-w-0 flex-1 basis-40 !py-1.5"
          placeholder={subtasks.length ? "Thêm hạng mục con…" : "Thêm hạng mục con đầu tiên…"}
          aria-label="Tên hạng mục con mới"
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              add();
            }
          }}
        />
        <input ref={dateRef} type="date" className="input w-auto !py-1.5" aria-label="Hạn chót hạng mục con" />
        <button type="button" className="btn-primary !px-3 !py-1.5" disabled={pending} onClick={add}>
          {pending ? "…" : "Thêm"}
        </button>
      </div>
      {error && <p className="px-1.5 pt-1 text-xs text-danger">{error}</p>}
    </div>
  );
}

function EditRow({
  subtask,
  pending,
  onSave,
  onCancel,
  onDelete,
}: {
  subtask: Subtask;
  pending: boolean;
  onSave: (title: string, due: string | null) => void;
  onCancel: () => void;
  onDelete: () => void;
}) {
  const [title, setTitle] = useState(subtask.title);
  const [due, setDue] = useState(subtask.due_date ?? "");
  return (
    <li className="flex flex-wrap items-center gap-2 rounded-lg bg-surface px-1.5 py-1.5 ring-1 ring-rose/30">
      <input
        className="input min-w-0 flex-1 basis-40 !py-1.5"
        value={title}
        autoFocus
        aria-label="Tên hạng mục con"
        onChange={(e) => setTitle(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") onSave(title, due || null);
          if (e.key === "Escape") {
            e.stopPropagation();
            onCancel();
          }
        }}
      />
      <input type="date" className="input w-auto !py-1.5" value={due} onChange={(e) => setDue(e.target.value)} aria-label="Hạn chót" />
      <div className="flex gap-1.5">
        <button type="button" className="btn-primary !px-3 !py-1.5" disabled={pending} onClick={() => onSave(title, due || null)}>
          Lưu
        </button>
        <button type="button" className="btn-ghost !px-3 !py-1.5" onClick={onCancel}>
          Huỷ
        </button>
        <button type="button" className="btn-danger !px-2.5 !py-1.5" onClick={onDelete} aria-label="Xoá hạng mục con" title="Xoá">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
            <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />
          </svg>
        </button>
      </div>
      {subtask.due_date && <span className="sr-only">Hạn hiện tại {formatDate(subtask.due_date)}</span>}
    </li>
  );
}

export function PencilIcon({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
    </svg>
  );
}

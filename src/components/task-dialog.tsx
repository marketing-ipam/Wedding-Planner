"use client";

import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import {
  addPayment,
  deleteAttachment,
  deletePayment,
  deleteTask,
  getAttachmentUrls,
  saveTask,
  uploadAttachment,
} from "@/app/(app)/actions";
import { MoneyInput } from "./money-input";
import { DueChip } from "./due-chip";
import { PersonBadge } from "./person-badge";
import type { Attachment, AttachmentKind, Member, Payment, Phase, Task } from "@/lib/types";
import {
  ASSIGNEE_LABELS,
  ATTACHMENT_KIND_LABELS,
  CATEGORY_LABELS,
  PAID_BY_ORDER,
  PAYER_LABELS,
  ROLE_LABELS,
  STATUS_LABELS,
  paidByLabel,
} from "@/lib/types";
import { formatDate, formatDateTime, formatVND } from "@/lib/format";
import { effectiveCost } from "@/lib/stats";
import { compressImage } from "@/lib/image";

export function TaskDialog({
  task,
  phases,
  members,
  payments,
  attachments,
  defaultPhaseId,
  onClose,
  onCreated,
}: {
  task: Task | null;
  phases: Phase[];
  members: Member[];
  payments: Payment[];
  attachments: Attachment[];
  defaultPhaseId?: string;
  onClose: () => void;
  onCreated: (id: string) => void;
}) {
  const [state, action, pending] = useActionState(saveTask, undefined);
  const [deleting, startDelete] = useTransition();
  const [lightbox, setLightbox] = useState<{ url: string; title: string } | null>(null);

  useEffect(() => {
    if (!state?.ok) return;
    if (state.createdId) onCreated(state.createdId);
    else onClose();
  }, [state, onClose, onCreated]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (lightbox) setLightbox(null);
      else onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, lightbox]);

  // Khoá cuộn trang phía sau khi mở dialog
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  const nameOf = (uid: string | null) => {
    const m = members.find((x) => x.user_id === uid);
    return m ? `${m.display_name} (${ROLE_LABELS[m.role]})` : "—";
  };

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-ink/40 sm:items-center sm:p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={task ? "Sửa công việc" : "Thêm công việc"}
        className="flex max-h-[94dvh] w-full flex-col overflow-hidden rounded-t-2xl bg-surface shadow-xl sm:max-w-2xl sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-3">
          <div className="min-w-0">
            <h2 className="font-display text-xl font-semibold">{task ? "Sửa công việc" : "Thêm công việc"}</h2>
            {task?.due_date && task.status !== "done" && (
              <div className="mt-0.5"><DueChip date={task.due_date} /></div>
            )}
          </div>
          <button onClick={onClose} className="-mr-2 rounded-lg p-2 text-2xl leading-none text-muted hover:bg-paper hover:text-ink" aria-label="Đóng">
            ×
          </button>
        </div>

        <div className="flex-1 space-y-6 overflow-y-auto px-5 py-4">
          <form id="task-form" action={action} className="space-y-4">
            {task && <input type="hidden" name="id" value={task.id} />}
            <div>
              <label className="label" htmlFor="title">Tên công việc</label>
              <input id="title" name="title" required defaultValue={task?.title} className="input" autoFocus={!task} />
            </div>

            <div className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2">
              <Select label="Giai đoạn" name="phase_id" defaultValue={task?.phase_id ?? defaultPhaseId ?? phases[0]?.id}
                options={phases.map((p) => [p.id, p.name])} />
              <Select label="Hạng mục" name="category" defaultValue={task?.category ?? "other"}
                options={Object.entries(CATEGORY_LABELS)} />
              <Select label="Người phụ trách" name="assignee" defaultValue={task?.assignee ?? "both"}
                options={Object.entries(ASSIGNEE_LABELS)} />
              <Select label="Trạng thái" name="status" defaultValue={task?.status ?? "todo"}
                options={Object.entries(STATUS_LABELS)} />
              <div>
                <label className="label" htmlFor="due_date">Hạn chót</label>
                <input id="due_date" name="due_date" type="date" defaultValue={task?.due_date ?? ""} className="input" />
              </div>
              <div>
                <label className="label" htmlFor="vendor">Nhà cung cấp</label>
                <input id="vendor" name="vendor" defaultValue={task?.vendor ?? ""} className="input" placeholder="Tên, SĐT…" />
              </div>
            </div>

            <fieldset className="rounded-xl bg-gold-soft/50 p-3">
              <legend className="px-1 text-xs font-semibold text-gold">Chi phí</legend>
              <div className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2 sm:grid-cols-3">
                <div>
                  <label className="label" htmlFor="estimated_cost">Dự kiến</label>
                  <MoneyInput id="estimated_cost" name="estimated_cost" defaultValue={task?.estimated_cost} />
                </div>
                <div>
                  <label className="label" htmlFor="actual_cost">Thực tế</label>
                  <MoneyInput id="actual_cost" name="actual_cost" defaultValue={task?.actual_cost} />
                </div>
                <Select label="Bên chịu chi phí" name="payer" defaultValue={task?.payer ?? "chung"} options={Object.entries(PAYER_LABELS)} />
              </div>
            </fieldset>

            <div>
              <label className="label" htmlFor="notes">Ghi chú</label>
              <textarea id="notes" name="notes" rows={2} defaultValue={task?.notes ?? ""} className="input" />
            </div>

            {task && (
              <p className="text-xs text-muted">
                {task.status === "done" && <>Hoàn thành bởi {nameOf(task.completed_by)} lúc {formatDateTime(task.completed_at)} · </>}
                Sửa lần cuối bởi {nameOf(task.updated_by)} lúc {formatDateTime(task.updated_at)}
              </p>
            )}
            {state?.error && <p className="text-sm text-danger">{state.error}</p>}
          </form>

          {task ? (
            <>
              <PaymentsSection task={task} payments={payments} members={members} />
              <AttachmentsSection task={task} attachments={attachments} members={members} onOpen={setLightbox} />
            </>
          ) : (
            <p className="rounded-xl border border-dashed border-line p-3 text-sm text-muted">
              Sau khi lưu, bạn có thể ghi lại các lần thanh toán (ai trả, bao nhiêu) và đính kèm ảnh kết quả / hóa đơn.
            </p>
          )}
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-line bg-surface px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          {task ? (
            <button
              type="button"
              className="btn-danger"
              disabled={deleting}
              onClick={() => {
                const extra = payments.length || attachments.length ? " Các lần thanh toán và ảnh đính kèm cũng sẽ bị xoá." : "";
                if (!confirm(`Xoá công việc "${task.title}"?${extra}`)) return;
                startDelete(async () => {
                  const r = await deleteTask(task.id);
                  if (r?.error) alert(r.error);
                  else onClose();
                });
              }}
            >
              Xoá
            </button>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <button type="button" className="btn-ghost" onClick={onClose}>Đóng</button>
            <button form="task-form" className="btn-primary" disabled={pending}>
              {pending ? "Đang lưu…" : task ? "Lưu thay đổi" : "Lưu công việc"}
            </button>
          </div>
        </div>
      </div>

      {lightbox && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black/85 p-4" onClick={(e) => { e.stopPropagation(); setLightbox(null); }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={lightbox.url} alt={lightbox.title} className="max-h-[85dvh] max-w-full rounded-lg object-contain" />
          <div className="mt-3 flex items-center gap-4 text-sm text-white/90">
            <span>{lightbox.title}</span>
            <a href={lightbox.url} target="_blank" rel="noreferrer" className="underline" onClick={(e) => e.stopPropagation()}>Mở tab mới</a>
            <button className="underline">Đóng</button>
          </div>
        </div>
      )}
    </div>
  );
}

// ---------------- Thanh toán ----------------

function PaymentsSection({ task, payments, members }: { task: Task; payments: Payment[]; members: Member[] }) {
  const [state, action, pending] = useActionState(addPayment, undefined);
  const [removing, startRemove] = useTransition();
  const formRef = useRef<HTMLFormElement>(null);
  const [formKey, setFormKey] = useState(0);
  const cost = effectiveCost(task);
  const remaining = Math.max(0, cost - task.paid_amount);

  useEffect(() => {
    if (state?.ok) setFormKey((k) => k + 1); // làm trống form
  }, [state]);

  return (
    <section>
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="font-semibold">Thanh toán</h3>
        <span className="text-xs text-muted tabular-nums">
          Đã trả <b className="text-ink">{formatVND(task.paid_amount)}</b>
          {cost > 0 && <> / {formatVND(cost)} · {remaining > 0 ? <>còn <b className="text-rose">{formatVND(remaining)}</b></> : <b className="text-sage">đã trả đủ</b>}</>}
        </span>
      </div>

      {payments.length > 0 && (
        <ul className="mb-3 divide-y divide-line rounded-xl border border-line">
          {payments.map((p) => (
            <li key={p.id} className="flex items-center gap-3 px-3 py-2 text-sm">
              <PersonBadge paidBy={p.paid_by} />
              <div className="min-w-0 flex-1">
                <div className="font-medium">{paidByLabel(p.paid_by, members)}</div>
                <div className="text-xs text-muted">{formatDate(p.paid_at)}{p.note ? ` · ${p.note}` : ""}</div>
              </div>
              <div className="font-semibold tabular-nums">{formatVND(p.amount)}</div>
              <button
                type="button"
                className="rounded-lg p-1 text-muted hover:bg-danger/10 hover:text-danger"
                aria-label="Xoá lần thanh toán"
                disabled={removing}
                onClick={() => {
                  if (!confirm(`Xoá khoản ${formatVND(p.amount)} của ${paidByLabel(p.paid_by, members)}?`)) return;
                  startRemove(async () => {
                    const r = await deletePayment(p.id);
                    if (r?.error) alert(r.error);
                  });
                }}
              >
                <TrashIcon />
              </button>
            </li>
          ))}
        </ul>
      )}

      <form key={formKey} ref={formRef} action={action} className="grid grid-cols-2 gap-2 rounded-xl bg-paper p-3 sm:grid-cols-[1.2fr_1.3fr_1fr_auto]">
        <input type="hidden" name="task_id" value={task.id} />
        <div className="col-span-2 sm:col-span-1">
          <label className="label" htmlFor="pay_amount">Số tiền</label>
          <MoneyInput id="pay_amount" name="amount" defaultValue={payments.length === 0 && remaining > 0 ? remaining : 0} />
        </div>
        <div>
          <label className="label" htmlFor="pay_by">Người trả</label>
          <select id="pay_by" name="paid_by" className="input" defaultValue="">
            <option value="" disabled>Chọn…</option>
            {PAID_BY_ORDER.map((v) => <option key={v} value={v}>{paidByLabel(v, members)}</option>)}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="pay_at">Ngày</label>
          <input id="pay_at" name="paid_at" type="date" className="input" defaultValue={todayISO()} />
        </div>
        <input name="note" className="input col-span-2 sm:order-last sm:col-span-4" placeholder="Ghi chú (VD: đặt cọc, chuyển khoản…)" aria-label="Ghi chú thanh toán" />
        <div className="col-span-2 flex items-end sm:col-span-1">
          <button className="btn-primary w-full" disabled={pending}>{pending ? "Đang ghi…" : "Thêm"}</button>
        </div>
        {state?.error && <p className="col-span-2 text-sm text-danger sm:order-last sm:col-span-4">{state.error}</p>}
      </form>
    </section>
  );
}

// ---------------- Ảnh đính kèm ----------------

function AttachmentsSection({
  task,
  attachments,
  members,
  onOpen,
}: {
  task: Task;
  attachments: Attachment[];
  members: Member[];
  onOpen: (v: { url: string; title: string }) => void;
}) {
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [uploading, setUploading] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [, startRemove] = useTransition();
  const ids = attachments.map((a) => a.id).join(",");

  useEffect(() => {
    if (!ids) return;
    let alive = true;
    getAttachmentUrls(task.id).then((u) => alive && setUrls(u));
    return () => {
      alive = false;
    };
  }, [ids, task.id]);

  async function onFiles(kind: AttachmentKind, files: FileList | null) {
    if (!files?.length) return;
    setError(null);
    const list = Array.from(files);
    setUploading((n) => n + list.length);
    for (const original of list) {
      try {
        const file = await compressImage(original);
        if (!file) {
          setError(`Không đọc được ảnh "${original.name}". Hãy chọn ảnh JPG/PNG (ảnh HEIC của iPhone: chọn "Định dạng tương thích nhất" khi chụp).`);
          continue;
        }
        const fd = new FormData();
        fd.set("task_id", task.id);
        fd.set("kind", kind);
        fd.set("file", file);
        fd.set("file_name", original.name);
        const r = await uploadAttachment(fd);
        if (r?.error) setError(r.error);
      } catch {
        setError("Tải ảnh thất bại, vui lòng thử lại.");
      } finally {
        setUploading((n) => n - 1);
      }
    }
  }

  const uploaderName = (uid: string | null) => members.find((m) => m.user_id === uid)?.display_name ?? "";

  return (
    <section>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold">Ảnh đính kèm</h3>
        <div className="flex gap-2">
          <UploadButton label="+ Ảnh kết quả" onFiles={(f) => onFiles("result", f)} />
          <UploadButton label="+ Hóa đơn" onFiles={(f) => onFiles("invoice", f)} />
        </div>
      </div>
      {uploading > 0 && <p className="mb-2 text-sm text-muted">Đang tải lên {uploading} ảnh…</p>}
      {error && <p className="mb-2 text-sm text-danger">{error}</p>}
      {attachments.length === 0 && uploading === 0 ? (
        <p className="rounded-xl border border-dashed border-line p-4 text-center text-sm text-muted">
          Chưa có ảnh. Lưu lại ảnh kết quả công việc hoặc ảnh hóa đơn, biên nhận thanh toán.
        </p>
      ) : (
        <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
          {attachments.map((a) => {
            const url = urls[a.id];
            const title = `${ATTACHMENT_KIND_LABELS[a.kind]} · ${a.file_name ?? ""}`;
            return (
              <li key={a.id} className="group relative aspect-square overflow-hidden rounded-xl border border-line bg-paper">
                {url ? (
                  <button type="button" className="h-full w-full" onClick={() => onOpen({ url, title })} aria-label={`Xem ${title}`}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={url} alt={title} className="h-full w-full object-cover" loading="lazy" />
                  </button>
                ) : (
                  <div className="flex h-full items-center justify-center text-xs text-muted">Đang tải…</div>
                )}
                <span className={`chip pointer-events-none absolute left-1 top-1 ${a.kind === "invoice" ? "bg-gold text-white" : "bg-sage text-white"}`}>
                  {ATTACHMENT_KIND_LABELS[a.kind]}
                </span>
                <span className="pointer-events-none absolute inset-x-0 bottom-0 truncate bg-gradient-to-t from-black/60 px-1.5 pb-1 pt-3 text-[10px] text-white">
                  {uploaderName(a.uploaded_by)} · {formatDate(a.created_at)}
                </span>
                <button
                  type="button"
                  className="absolute right-1 top-1 rounded-lg bg-white/90 p-1 text-danger shadow"
                  aria-label="Xoá ảnh"
                  onClick={() => {
                    if (!confirm("Xoá ảnh này?")) return;
                    startRemove(async () => {
                      const r = await deleteAttachment(a.id);
                      if (r?.error) alert(r.error);
                    });
                  }}
                >
                  <TrashIcon />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function UploadButton({ label, onFiles }: { label: string; onFiles: (f: FileList | null) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <>
      <button type="button" className="btn-ghost !px-3 !py-1.5" onClick={() => ref.current?.click()}>{label}</button>
      <input
        ref={ref}
        type="file"
        accept="image/*"
        multiple
        hidden
        onChange={(e) => {
          onFiles(e.target.files);
          e.target.value = "";
        }}
      />
    </>
  );
}

function TrashIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
      <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />
    </svg>
  );
}

function todayISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function Select({
  label,
  name,
  defaultValue,
  options,
}: {
  label: string;
  name: string;
  defaultValue?: string;
  options: [string, string][];
}) {
  return (
    <div>
      <label className="label" htmlFor={name}>{label}</label>
      <select id={name} name={name} defaultValue={defaultValue} className="input">
        {options.map(([v, l]) => (
          <option key={v} value={v}>{l}</option>
        ))}
      </select>
    </div>
  );
}

"use client";

import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import {
  addPayment,
  deleteAttachment,
  deletePayment,
  deleteSubtask,
  deleteTask,
  getAttachmentUrls,
  saveSubtask,
  saveTask,
  uploadAttachment,
} from "@/app/(app)/actions";
import { MoneyInput } from "./money-input";
import { DueChip } from "./due-chip";
import { PersonBadge } from "./person-badge";
import { StatusChip } from "./status-select";
import type { Attachment, AttachmentKind, Member, Payment, Phase, Subtask, Task } from "@/lib/types";
import {
  ASSIGNEE_LABELS,
  ATTACHMENT_KIND_LABELS,
  CATEGORY_LABELS,
  PAID_BY_ORDER,
  PAYER_LABELS,
  ROLE_LABELS,
  STATUS_LABELS,
  STATUS_ORDER,
  paidByLabel,
} from "@/lib/types";
import { formatDate, formatDateTime, formatVND } from "@/lib/format";
import { effectiveCost, sumMoney } from "@/lib/stats";
import { compressImage } from "@/lib/image";

// ---------------- Khung dialog dùng chung ----------------

function Modal({
  title,
  subtitle,
  onClose,
  footer,
  wide = false,
  children,
}: {
  title: string;
  subtitle?: React.ReactNode;
  onClose: () => void;
  footer: React.ReactNode;
  wide?: boolean;
  children: React.ReactNode;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // Lightbox ảnh tự xử lý Escape của nó
      if (e.key === "Escape" && !document.querySelector("[data-lightbox]")) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  // Khoá cuộn trang phía sau khi mở dialog
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-ink/40 sm:items-center sm:p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`flex max-h-[94dvh] w-full flex-col overflow-hidden rounded-t-2xl bg-surface shadow-xl sm:rounded-2xl ${wide ? "sm:max-w-2xl" : "sm:max-w-lg"}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-line px-5 py-3">
          <div className="min-w-0">
            <h2 className="font-display text-xl font-semibold">{title}</h2>
            {subtitle && <div className="mt-0.5 text-xs text-muted">{subtitle}</div>}
          </div>
          <button onClick={onClose} className="-mr-2 rounded-lg p-2 text-2xl leading-none text-muted hover:bg-paper hover:text-ink" aria-label="Đóng">
            ×
          </button>
        </div>
        <div className="flex-1 space-y-6 overflow-y-auto px-5 py-4">{children}</div>
        <div className="flex items-center justify-between gap-2 border-t border-line bg-surface px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          {footer}
        </div>
      </div>
    </div>
  );
}

// ---------------- Công việc lớn: tên, người thực hiện, hạn chót, xoá ----------------

export function TaskDialog({
  task,
  phases,
  subtasks,
  defaultPhaseId,
  onClose,
  onCreated,
}: {
  task: Task | null;
  phases: Phase[];
  subtasks: Subtask[];
  defaultPhaseId?: string;
  onClose: () => void;
  onCreated: (id: string) => void;
}) {
  const [state, action, pending] = useActionState(saveTask, undefined);
  const [deleting, startDelete] = useTransition();

  useEffect(() => {
    if (!state?.ok) return;
    if (state.createdId) onCreated(state.createdId);
    else onClose();
  }, [state, onClose, onCreated]);

  const money = sumMoney(subtasks);
  const done = subtasks.filter((s) => s.status === "done").length;

  return (
    <Modal
      title={task ? "Sửa công việc" : "Thêm công việc"}
      subtitle={task ? "Chi phí, thanh toán, ảnh và ghi chú nằm ở từng việc con" : undefined}
      onClose={onClose}
      footer={
        <>
          {task ? (
            <button
              type="button"
              className="btn-danger"
              disabled={deleting}
              onClick={() => {
                const extra = subtasks.length
                  ? ` Toàn bộ ${subtasks.length} việc con cùng thanh toán và ảnh của chúng cũng sẽ bị xoá.`
                  : "";
                if (!confirm(`Xoá công việc "${task.title}"?${extra}`)) return;
                startDelete(async () => {
                  const r = await deleteTask(task.id);
                  if (r?.error) alert(r.error);
                  else onClose();
                });
              }}
            >
              Xoá công việc
            </button>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <button type="button" className="btn-ghost" onClick={onClose}>Đóng</button>
            <button form="task-form" className="btn-primary" disabled={pending}>
              {pending ? "Đang lưu…" : task ? "Lưu" : "Tạo công việc"}
            </button>
          </div>
        </>
      }
    >
      <form id="task-form" action={action} className="space-y-4">
        {task && <input type="hidden" name="id" value={task.id} />}
        <div>
          <label className="label" htmlFor="title">Tên công việc</label>
          <input id="title" name="title" required defaultValue={task?.title} className="input" autoFocus={!task} />
        </div>
        <div className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2">
          {!task && (
            <div className="min-[360px]:col-span-2">
              <Select label="Giai đoạn" name="phase_id" defaultValue={defaultPhaseId ?? phases[0]?.id} options={phases.map((p) => [p.id, p.name])} />
            </div>
          )}
          <Select label="Người thực hiện" name="assignee" defaultValue={task?.assignee ?? "both"} options={Object.entries(ASSIGNEE_LABELS)} />
          <div>
            <label className="label" htmlFor="due_date">Hạn chót</label>
            <input id="due_date" name="due_date" type="date" defaultValue={task?.due_date ?? ""} className="input" />
          </div>
        </div>
        {state?.error && <p className="text-sm text-danger">{state.error}</p>}
      </form>

      {task ? (
        <div className="rounded-xl bg-paper p-3 text-sm">
          {subtasks.length ? (
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <StatusChip status={task.status} dueDate={task.due_date} />
                <span className="text-muted">Tự tính từ {subtasks.length} việc con · {done} hoàn thành</span>
              </div>
              <div className="text-xs text-muted tabular-nums">
                Dự trù {formatVND(money.planned)} · Đã trả {formatVND(money.paid)}
                {money.remaining > 0 && <> · Còn {formatVND(money.remaining)}</>}
              </div>
            </div>
          ) : (
            <p className="text-muted">
              Chưa có việc con. Bấm vào công việc trong danh sách để thêm việc con, sau đó nhập chi phí, thanh toán, ảnh cho từng việc con.
            </p>
          )}
        </div>
      ) : (
        <p className="rounded-xl border border-dashed border-line p-3 text-sm text-muted">
          Sau khi tạo, thêm các việc con bên dưới công việc này. Chi phí, thanh toán, ảnh và ghi chú nhập ở từng việc con.
        </p>
      )}
    </Modal>
  );
}

// ---------------- Việc con: toàn bộ thông tin chi tiết ----------------

export function SubtaskDialog({
  subtask,
  parent,
  members,
  payments,
  attachments,
  onClose,
}: {
  subtask: Subtask;
  parent: Task | null;
  members: Member[];
  payments: Payment[];
  attachments: Attachment[];
  onClose: () => void;
}) {
  const [state, action, pending] = useActionState(saveSubtask, undefined);
  const [deleting, startDelete] = useTransition();
  const [lightbox, setLightbox] = useState<{ url: string; title: string } | null>(null);

  useEffect(() => {
    if (state?.ok) onClose();
  }, [state, onClose]);

  const nameOf = (uid: string | null | undefined) => {
    const m = members.find((x) => x.user_id === uid);
    return m ? `${m.display_name} (${ROLE_LABELS[m.role]})` : "—";
  };

  return (
    <Modal
      wide
      title="Sửa việc con"
      subtitle={
        <>
          {parent && <>Thuộc: <b className="font-medium text-ink">{parent.title}</b></>}
          {subtask.due_date && subtask.status !== "done" && <span className="ml-2 inline-block align-middle"><DueChip date={subtask.due_date} /></span>}
        </>
      }
      onClose={onClose}
      footer={
        <>
          <button
            type="button"
            className="btn-danger"
            disabled={deleting}
            onClick={() => {
              const extra = payments.length || attachments.length ? " Các lần thanh toán và ảnh đính kèm cũng sẽ bị xoá." : "";
              if (!confirm(`Xoá việc con "${subtask.title}"?${extra}`)) return;
              startDelete(async () => {
                const r = await deleteSubtask(subtask.id);
                if (r?.error) alert(r.error);
                else onClose();
              });
            }}
          >
            Xoá
          </button>
          <div className="flex gap-2">
            <button type="button" className="btn-ghost" onClick={onClose}>Đóng</button>
            <button form="subtask-form" className="btn-primary" disabled={pending}>
              {pending ? "Đang lưu…" : "Lưu thay đổi"}
            </button>
          </div>
        </>
      }
    >
      <form id="subtask-form" action={action} className="space-y-4">
        <input type="hidden" name="id" value={subtask.id} />
        <div>
          <label className="label" htmlFor="sub_title">Tên việc con</label>
          <input id="sub_title" name="title" required defaultValue={subtask.title} className="input" />
        </div>

        <div className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2">
          <Select label="Hạng mục" name="category" defaultValue={subtask.category} options={Object.entries(CATEGORY_LABELS)} />
          <Select label="Người phụ trách" name="assignee" defaultValue={subtask.assignee} options={Object.entries(ASSIGNEE_LABELS)} />
          <Select label="Trạng thái" name="status" defaultValue={subtask.status} options={STATUS_ORDER.map((v) => [v, STATUS_LABELS[v]])} />
          <div>
            <label className="label" htmlFor="sub_due">Hạn chót</label>
            <input id="sub_due" name="due_date" type="date" defaultValue={subtask.due_date ?? ""} className="input" />
          </div>
          <div className="min-[360px]:col-span-2">
            <label className="label" htmlFor="sub_vendor">Nhà cung cấp</label>
            <input id="sub_vendor" name="vendor" defaultValue={subtask.vendor ?? ""} className="input" placeholder="Tên, SĐT…" />
          </div>
        </div>

        <fieldset className="rounded-xl bg-gold-soft/50 p-3">
          <legend className="px-1 text-xs font-semibold text-gold">Chi phí</legend>
          <div className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2 sm:grid-cols-3">
            <div>
              <label className="label" htmlFor="estimated_cost">Dự kiến</label>
              <MoneyInput id="estimated_cost" name="estimated_cost" defaultValue={subtask.estimated_cost} />
            </div>
            <div>
              <label className="label" htmlFor="actual_cost">Thực tế</label>
              <MoneyInput id="actual_cost" name="actual_cost" defaultValue={subtask.actual_cost} />
            </div>
            <Select label="Bên chịu chi phí" name="payer" defaultValue={subtask.payer} options={Object.entries(PAYER_LABELS)} />
          </div>
        </fieldset>

        <div>
          <label className="label" htmlFor="sub_notes">Ghi chú</label>
          <textarea id="sub_notes" name="notes" rows={2} defaultValue={subtask.notes ?? ""} className="input" />
        </div>

        <p className="text-xs text-muted">
          {subtask.status === "done" && <>Hoàn thành bởi {nameOf(subtask.completed_by)} lúc {formatDateTime(subtask.completed_at)} · </>}
          {subtask.updated_at && <>Sửa lần cuối bởi {nameOf(subtask.updated_by)} lúc {formatDateTime(subtask.updated_at)}</>}
        </p>
        {state?.error && <p className="text-sm text-danger">{state.error}</p>}
      </form>

      <PaymentsSection item={subtask} payments={payments} members={members} />
      <AttachmentsSection item={subtask} attachments={attachments} members={members} onOpen={setLightbox} />

      {lightbox && (
        <div
          data-lightbox
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black/85 p-4"
          onClick={(e) => {
            e.stopPropagation();
            setLightbox(null);
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={lightbox.url} alt={lightbox.title} className="max-h-[85dvh] max-w-full rounded-lg object-contain" />
          <div className="mt-3 flex items-center gap-4 text-sm text-white/90">
            <span>{lightbox.title}</span>
            <a href={lightbox.url} target="_blank" rel="noreferrer" className="underline" onClick={(e) => e.stopPropagation()}>Mở tab mới</a>
            <button className="underline">Đóng</button>
          </div>
          <LightboxEscape onClose={() => setLightbox(null)} />
        </div>
      )}
    </Modal>
  );
}

function LightboxEscape({ onClose }: { onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return null;
}

// ---------------- Thanh toán ----------------

function PaymentsSection({ item, payments, members }: { item: Subtask; payments: Payment[]; members: Member[] }) {
  const [state, action, pending] = useActionState(addPayment, undefined);
  const [removing, startRemove] = useTransition();
  const formRef = useRef<HTMLFormElement>(null);
  const [formKey, setFormKey] = useState(0);
  const cost = effectiveCost(item);
  const remaining = Math.max(0, cost - item.paid_amount);

  useEffect(() => {
    if (state?.ok) setFormKey((k) => k + 1); // làm trống form
  }, [state]);

  return (
    <section>
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="font-semibold">Thanh toán</h3>
        <span className="text-xs text-muted tabular-nums">
          Đã trả <b className="text-ink">{formatVND(item.paid_amount)}</b>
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
        <input type="hidden" name="subtask_id" value={item.id} />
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
  item,
  attachments,
  members,
  onOpen,
}: {
  item: Subtask;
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
    getAttachmentUrls(item.id).then((u) => alive && setUrls(u));
    return () => {
      alive = false;
    };
  }, [ids, item.id]);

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
        fd.set("subtask_id", item.id);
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

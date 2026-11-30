"use client";

import { useCallback, useMemo, useOptimistic, useState, useTransition } from "react";
import { setTaskStatus } from "../actions";
import { TaskDialog } from "@/components/task-dialog";
import { ProgressBar } from "@/components/progress-bar";
import { DueChip, UrgencyLegend } from "@/components/due-chip";
import { SeedTemplateButton } from "@/components/seed-template-button";
import type { Assignee, Attachment, Category, Member, Payment, Phase, Status, Task } from "@/lib/types";
import { ASSIGNEE_LABELS, CATEGORY_LABELS, PAID_BY_ORDER, ROLE_LABELS, STATUS_LABELS, paidByLabel } from "@/lib/types";
import { formatVND } from "@/lib/format";
import { effectiveCost, progress, sumMoney } from "@/lib/stats";
import { TASK_THRESHOLDS, URGENCY_STYLES, urgencyForDate, type Urgency } from "@/lib/deadline";

type DueFilter = "all" | "urgent" | "overdue" | "soon";
type Filters = {
  assignee: Assignee | "all" | "mine";
  status: Status | "all" | "open";
  category: Category | "all";
  due: DueFilter;
  q: string;
};

export function TaskBoard({
  phases,
  tasks,
  payments,
  attachments,
  members,
  me,
  initialDue = "all",
}: {
  phases: Phase[];
  tasks: Task[];
  payments: Payment[];
  attachments: Attachment[];
  members: Member[];
  me: Member;
  initialDue?: DueFilter;
}) {
  const [filters, setFilters] = useState<Filters>({
    assignee: "all",
    status: initialDue === "all" ? "all" : "open",
    category: "all",
    due: initialDue,
    q: "",
  });
  const [editing, setEditing] = useState<{ taskId: string | null; phaseId?: string } | null>(null);
  const [, startTransition] = useTransition();
  const [optimisticTasks, applyStatus] = useOptimistic(tasks, (state, u: { id: string; status: Status }) =>
    state.map((t) => (t.id === u.id ? { ...t, status: u.status, completed_by: u.status === "done" ? me.user_id : null } : t)),
  );

  const closeDialog = useCallback(() => setEditing(null), []);
  const onCreated = useCallback((id: string) => setEditing({ taskId: id }), []);

  const toggle = (t: Task) => {
    const status: Status = t.status === "done" ? "todo" : "done";
    startTransition(async () => {
      applyStatus({ id: t.id, status });
      const r = await setTaskStatus(t.id, status);
      if (r?.error) alert(r.error);
    });
  };

  const urgencyOfTask = (t: Task): Urgency | null =>
    t.status === "done" || !t.due_date ? null : urgencyForDate(t.due_date, TASK_THRESHOLDS).urgency;

  const visible = useMemo(() => {
    const q = filters.q.trim().toLowerCase();
    return optimisticTasks.filter((t) => {
      if (filters.assignee === "mine" && t.assignee !== me.role && t.assignee !== "both") return false;
      if (filters.assignee !== "all" && filters.assignee !== "mine" && t.assignee !== filters.assignee) return false;
      if (filters.status === "open" && t.status === "done") return false;
      if (filters.status !== "all" && filters.status !== "open" && t.status !== filters.status) return false;
      if (filters.category !== "all" && t.category !== filters.category) return false;
      if (filters.due !== "all") {
        const u = urgencyOfTask(t);
        if (!u) return false;
        if (filters.due === "overdue" && u !== "overdue") return false;
        if (filters.due === "urgent" && u !== "overdue" && u !== "red") return false;
        if (filters.due === "soon" && u === "green") return false;
      }
      if (q && !`${t.title} ${t.notes ?? ""} ${t.vendor ?? ""}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [optimisticTasks, filters, me.role]);

  const paymentsByTask = useMemo(() => groupBy(payments, (p) => p.task_id), [payments]);
  const attachmentsByTask = useMemo(() => groupBy(attachments, (a) => a.task_id), [attachments]);

  const nameOf = (uid: string | null) => members.find((m) => m.user_id === uid)?.display_name ?? "";
  const overall = progress(optimisticTasks);
  const filtered = filters.assignee !== "all" || filters.status !== "all" || filters.category !== "all" || filters.due !== "all" || filters.q;
  const editingTask = editing?.taskId ? optimisticTasks.find((t) => t.id === editing.taskId) ?? null : null;

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="heading">Công việc</h1>
          <p className="text-sm text-muted">
            Đã xong {overall.done}/{overall.total} việc ({overall.percent}%)
          </p>
        </div>
        <button className="btn-primary" onClick={() => setEditing({ taskId: null })} disabled={!phases.length}>
          + Thêm việc
        </button>
      </div>

      <div className="card mb-5 space-y-2 !p-3">
        <div className="grid grid-cols-2 gap-2 lg:grid-cols-5">
          <input
            className="input col-span-2 lg:col-span-1"
            placeholder="Tìm việc, nhà cung cấp…"
            aria-label="Tìm kiếm"
            value={filters.q}
            onChange={(e) => setFilters({ ...filters, q: e.target.value })}
          />
          <select className="input" value={filters.assignee} aria-label="Người phụ trách"
            onChange={(e) => setFilters({ ...filters, assignee: e.target.value as Filters["assignee"] })}>
            <option value="all">Mọi người</option>
            <option value="mine">Việc của tôi</option>
            {Object.entries(ASSIGNEE_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
          <select className="input" value={filters.status} aria-label="Trạng thái"
            onChange={(e) => setFilters({ ...filters, status: e.target.value as Filters["status"] })}>
            <option value="all">Mọi trạng thái</option>
            <option value="open">Chưa xong</option>
            {Object.entries(STATUS_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
          <select className="input" value={filters.category} aria-label="Hạng mục"
            onChange={(e) => setFilters({ ...filters, category: e.target.value as Filters["category"] })}>
            <option value="all">Mọi hạng mục</option>
            {Object.entries(CATEGORY_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
          <select className="input" value={filters.due} aria-label="Hạn chót"
            onChange={(e) => setFilters({ ...filters, due: e.target.value as DueFilter })}>
            <option value="all">Mọi hạn chót</option>
            <option value="urgent">Gần hạn & quá hạn</option>
            <option value="overdue">Quá hạn</option>
            <option value="soon">Trong {TASK_THRESHOLDS.yellow} ngày tới</option>
          </select>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <UrgencyLegend />
          {filtered && (
            <button className="text-xs font-medium text-rose"
              onClick={() => setFilters({ assignee: "all", status: "all", category: "all", due: "all", q: "" })}>
              Xoá bộ lọc
            </button>
          )}
        </div>
      </div>

      <div className="space-y-5">
        {phases.map((phase) => {
          const all = optimisticTasks.filter((t) => t.phase_id === phase.id);
          const rows = visible.filter((t) => t.phase_id === phase.id);
          if (filtered && rows.length === 0) return null;
          const p = progress(all);
          const money = sumMoney(all);
          return (
            <section key={phase.id} className="card overflow-hidden !p-0">
              <header className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-display text-lg font-semibold">{phase.name}</h2>
                    {phase.target_date && p.percent < 100 && <DueChip date={phase.target_date} milestone showDate />}
                  </div>
                  <div className="mt-1 flex items-center gap-3">
                    <ProgressBar value={p.percent} className="w-32" tone={p.percent === 100 ? "sage" : "rose"} />
                    <span className="text-xs text-muted tabular-nums">{p.done}/{p.total} · {formatVND(money.planned)}</span>
                  </div>
                </div>
                <button className="rounded-lg px-2 py-1 text-sm font-medium text-rose hover:bg-rose-soft"
                  onClick={() => setEditing({ taskId: null, phaseId: phase.id })}>
                  + Thêm
                </button>
              </header>
              {rows.length === 0 ? (
                <p className="px-4 py-4 text-sm text-muted">Chưa có việc nào.</p>
              ) : (
                <ul className="divide-y divide-line">
                  {rows.map((t) => {
                    const isDone = t.status === "done";
                    const urgency = urgencyOfTask(t);
                    const cost = effectiveCost(t);
                    const pays = paymentsByTask.get(t.id) ?? [];
                    const payers = PAID_BY_ORDER.filter((w) => pays.some((p) => p.paid_by === w));
                    const photos = attachmentsByTask.get(t.id)?.length ?? 0;
                    return (
                      <li key={t.id}
                        className={`flex items-start gap-3 border-l-4 px-4 py-3 hover:bg-paper/60 ${urgency ? URGENCY_STYLES[urgency].border : "border-l-transparent"}`}>
                        <button
                          onClick={() => toggle(t)}
                          aria-label={isDone ? `Đánh dấu chưa xong: ${t.title}` : `Đánh dấu đã xong: ${t.title}`}
                          className={`-m-2 flex shrink-0 items-center justify-center p-2`}
                        >
                          <span className={`flex h-5 w-5 items-center justify-center rounded-md border-2 transition ${
                            isDone ? "border-sage bg-sage text-white" : "border-muted/40 hover:border-rose"
                          }`}>
                            {isDone && (
                              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.5" aria-hidden>
                                <path d="M5 12l5 5 9-10" />
                              </svg>
                            )}
                          </span>
                        </button>
                        <button className="min-w-0 flex-1 text-left" onClick={() => setEditing({ taskId: t.id })}>
                          <div className={`text-sm font-medium ${isDone ? "text-muted line-through" : ""}`}>{t.title}</div>
                          <div className="mt-1 flex flex-wrap items-center gap-1.5">
                            <span className="chip bg-paper text-muted">{CATEGORY_LABELS[t.category]}</span>
                            <span className={`chip ${t.assignee === "bride" ? "bg-rose-soft text-rose" : t.assignee === "groom" ? "bg-sky-50 text-sky-700" : "bg-gold-soft text-gold"}`}>
                              {ASSIGNEE_LABELS[t.assignee]}
                            </span>
                            {t.status === "in_progress" && <span className="chip bg-violet-50 text-violet-700">Đang làm</span>}
                            {!isDone && t.due_date && <DueChip date={t.due_date} showDate />}
                            {isDone && t.completed_by && (
                              <span className="chip bg-sage-soft text-sage">✓ {nameOf(t.completed_by)}</span>
                            )}
                            {photos > 0 && <span className="chip bg-paper text-muted">📷 {photos}</span>}
                          </div>
                        </button>
                        {(cost > 0 || t.paid_amount > 0) && (
                          <div className="shrink-0 text-right text-xs">
                            <div className="font-medium tabular-nums">{formatVND(cost || t.paid_amount)}</div>
                            {t.paid_amount > 0 && (
                              <div className="text-muted tabular-nums">
                                {cost && t.paid_amount >= cost ? "Đã trả đủ" : `Đã trả ${formatVND(t.paid_amount)}`}
                              </div>
                            )}
                            {payers.length > 0 && (
                              <div className="mt-0.5 max-w-40 truncate text-[11px] text-muted" title={payers.map((w) => paidByLabel(w, members)).join(", ")}>
                                bởi {payers.map((w) => shortPayer(w, members)).join(", ")}
                              </div>
                            )}
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          );
        })}
        {filtered && visible.length === 0 && (
          <p className="card text-center text-sm text-muted">Không có công việc nào khớp bộ lọc.</p>
        )}
        {!phases.length && <SeedTemplateButton />}
      </div>

      {editing && (!editing.taskId || editingTask) && (
        <TaskDialog
          key={editing.taskId ?? "new"}
          task={editingTask}
          phases={phases}
          members={members}
          payments={editing.taskId ? paymentsByTask.get(editing.taskId) ?? [] : []}
          attachments={editing.taskId ? attachmentsByTask.get(editing.taskId) ?? [] : []}
          defaultPhaseId={editing.phaseId}
          onClose={closeDialog}
          onCreated={onCreated}
        />
      )}
      <p className="mt-6 text-center text-xs text-muted">
        Bạn đang đăng nhập là {me.display_name} ({ROLE_LABELS[me.role]}). Thay đổi của người kia sẽ tự cập nhật.
      </p>
    </div>
  );
}

function shortPayer(w: Payment["paid_by"], members: Member[]) {
  if (w === "bride" || w === "groom") return members.find((m) => m.role === w)?.display_name ?? ROLE_LABELS[w];
  return { family_groom: "Nhà trai", family_bride: "Nhà gái", other: "Khác" }[w];
}

function groupBy<T>(items: T[], key: (x: T) => string) {
  const m = new Map<string, T[]>();
  for (const it of items) {
    const k = key(it);
    m.set(k, [...(m.get(k) ?? []), it]);
  }
  return m;
}

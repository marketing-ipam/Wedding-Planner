"use client";

import { useCallback, useEffect, useMemo, useOptimistic, useState, useTransition } from "react";
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  closestCenter,
  pointerWithin,
  useDroppable,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { reorderSubtasks, reorderTasks, setTaskStatus, updateSubtask } from "../actions";
import { SubtaskDialog, TaskDialog } from "@/components/task-dialog";
import { ProgressBar } from "@/components/progress-bar";
import { DueChip, UrgencyLegend } from "@/components/due-chip";
import { SeedTemplateButton } from "@/components/seed-template-button";
import { DragHandle, PencilIcon, SubtaskList } from "@/components/subtask-list";
import { StatusChip, StatusSelect } from "@/components/status-select";
import type { Assignee, Attachment, Category, Member, Payment, Phase, Status, Subtask, Task } from "@/lib/types";
import { ASSIGNEE_LABELS, CATEGORY_LABELS, PAID_BY_ORDER, ROLE_LABELS, STATUS_LABELS, paidByLabel } from "@/lib/types";
import { formatVND } from "@/lib/format";
import { costItems, progress, sumMoney } from "@/lib/stats";
import { TASK_THRESHOLDS, URGENCY_STYLES, urgencyForDate, worstUrgency, type Urgency } from "@/lib/deadline";
import { applyDerivedStatus, effectiveStatus, STATUS_ORDER } from "@/lib/status";

type DueFilter = "all" | "urgent" | "overdue" | "soon";
type Filters = {
  assignee: Assignee | "all" | "mine";
  status: Status | "all" | "open";
  category: Category | "all";
  due: DueFilter;
  q: string;
};
type Dialog = { kind: "task"; taskId: string | null; phaseId?: string } | { kind: "sub"; subId: string } | null;
type Order = { phases: Record<string, string[]>; subs: Record<string, string[]> };

export function TaskBoard({
  phases,
  tasks,
  payments,
  attachments,
  subtasks,
  members,
  me,
  initialDue = "all",
  initialStatus,
}: {
  phases: Phase[];
  tasks: Task[];
  payments: Payment[];
  attachments: Attachment[];
  subtasks: Subtask[];
  members: Member[];
  me: Member;
  initialDue?: DueFilter;
  initialStatus?: Status;
}) {
  const [filters, setFilters] = useState<Filters>({
    assignee: "all",
    status: initialStatus ?? (initialDue === "all" ? "all" : "open"),
    category: "all",
    due: initialDue,
    q: "",
  });
  const [dialog, setDialog] = useState<Dialog>(null);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [, startTransition] = useTransition();

  // ---- Trạng thái chọn tay (cập nhật ngay, server xác nhận sau) ----
  const [optTasks, applyTaskStatus] = useOptimistic(tasks, (state, u: { id: string; status: Status }) =>
    state.map((t) => (t.id === u.id ? { ...t, status: u.status, completed_by: u.status === "done" ? me.user_id : null } : t)),
  );
  const [optSubs, applySubStatus] = useOptimistic(subtasks, (state, u: { id: string; status: Status }) =>
    state.map((s) =>
      s.id === u.id ? { ...s, status: u.status, done: u.status === "done", completed_by: u.status === "done" ? me.user_id : null } : s,
    ),
  );

  // ---- Thứ tự (kéo thả): lấy từ server, ghi đè tạm khi vừa kéo xong ----
  const baseOrder = useMemo<Order>(() => {
    const o: Order = { phases: {}, subs: {} };
    for (const p of phases) o.phases[p.id] = [];
    for (const t of tasks) (o.phases[t.phase_id] ??= []).push(t.id);
    for (const t of tasks) o.subs[t.id] = [];
    for (const s of subtasks) (o.subs[s.task_id] ??= []).push(s.id);
    return o;
  }, [phases, tasks, subtasks]);
  const [override, setOverride] = useState<Order | null>(null);
  useEffect(() => setOverride(null), [baseOrder]); // dữ liệu mới từ server → bỏ bản tạm
  const order = override ?? baseOrder;

  const subById = useMemo(() => new Map(optSubs.map((s) => [s.id, s])), [optSubs]);
  const taskById = useMemo(() => new Map(optTasks.map((t) => [t.id, t])), [optTasks]);

  const liveSubsByTask = useMemo(() => {
    const m = new Map<string, Subtask[]>();
    for (const [taskId, ids] of Object.entries(order.subs)) {
      m.set(taskId, ids.map((id) => subById.get(id)).filter((s): s is Subtask => !!s).map((s) => (s.task_id === taskId ? s : { ...s, task_id: taskId })));
    }
    return m;
  }, [order, subById]);
  const liveSubs = useMemo(() => [...liveSubsByTask.values()].flat(), [liveSubsByTask]);

  const liveTasks = useMemo(() => {
    const placed: Task[] = [];
    for (const [phaseId, ids] of Object.entries(order.phases)) {
      for (const id of ids) {
        const t = taskById.get(id);
        if (t) placed.push(t.phase_id === phaseId ? t : { ...t, phase_id: phaseId });
      }
    }
    return applyDerivedStatus(placed, liveSubs);
  }, [order, taskById, liveSubs]);

  const subsOf = useCallback((taskId: string) => liveSubsByTask.get(taskId) ?? [], [liveSubsByTask]);

  // ---- Thay đổi trạng thái ----
  const setStatus = (t: Task, status: Status) =>
    startTransition(async () => {
      applyTaskStatus({ id: t.id, status });
      const r = await setTaskStatus(t.id, status);
      if (r?.error) alert(r.error);
    });
  const setSubStatus = (s: Subtask, status: Status) =>
    startTransition(async () => {
      applySubStatus({ id: s.id, status });
      const r = await updateSubtask(s.id, { status });
      if (r?.error) alert(r.error);
    });
  const toggleSub = (s: Subtask) => setSubStatus(s, s.status === "done" ? "todo" : "done");

  const toggleExpand = (id: string) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  // ---- Mức khẩn cấp & bộ lọc ----
  const ownUrgency = (t: Task): Urgency | null =>
    t.status === "done" ? null : t.status === "overdue" ? "overdue" : t.due_date ? urgencyForDate(t.due_date, TASK_THRESHOLDS).urgency : null;
  const subUrgency = (t: Task): Urgency | null =>
    t.status === "done"
      ? null
      : worstUrgency(
          subsOf(t.id)
            .filter((s) => !s.done)
            .map((s) => (s.status === "overdue" ? "overdue" : s.due_date ? urgencyForDate(s.due_date, TASK_THRESHOLDS).urgency : null)),
        );
  const urgencyOfTask = (t: Task) => worstUrgency([ownUrgency(t), subUrgency(t)]);
  const matchesDue = (u: Urgency | null) =>
    !!u && (filters.due === "overdue" ? u === "overdue" : filters.due === "urgent" ? u === "overdue" || u === "red" : filters.due === "soon" ? u !== "green" : true);

  const q = filters.q.trim().toLowerCase();
  const subMatchesQ = (s: Subtask) => `${s.title} ${s.notes ?? ""} ${s.vendor ?? ""}`.toLowerCase().includes(q);
  const visibleIds = new Set(
    liveTasks
      .filter((t) => {
        const subs = subsOf(t.id);
        if (filters.assignee === "mine" && ![t.assignee, ...subs.map((s) => s.assignee)].some((a) => a === me.role || a === "both")) return false;
        if (filters.assignee !== "all" && filters.assignee !== "mine" && ![t.assignee, ...subs.map((s) => s.assignee)].includes(filters.assignee)) return false;
        if (filters.status === "open" && t.status === "done") return false;
        if (filters.status !== "all" && filters.status !== "open" && effectiveStatus(t.status, t.due_date) !== filters.status) return false;
        if (filters.category !== "all" && !subs.some((s) => s.category === filters.category) && t.category !== filters.category) return false;
        if (filters.due !== "all" && !matchesDue(urgencyOfTask(t))) return false;
        if (q && !t.title.toLowerCase().includes(q) && !subs.some(subMatchesQ)) return false;
        return true;
      })
      .map((t) => t.id),
  );
  const autoExpanded = new Set(
    liveTasks
      .filter((t) => visibleIds.has(t.id))
      .filter((t) => (q && subsOf(t.id).some(subMatchesQ)) || (filters.due !== "all" && matchesDue(subUrgency(t))))
      .map((t) => t.id),
  );

  const filtered = filters.assignee !== "all" || filters.status !== "all" || filters.category !== "all" || filters.due !== "all" || !!q;
  const dragEnabled = !filtered;

  // ---- Tiền, thanh toán, ảnh ----
  const items = useMemo(() => costItems(liveTasks, liveSubs, payments), [liveTasks, liveSubs, payments]);
  const paymentsBySub = useMemo(() => groupBy(payments.filter((p) => p.subtask_id), (p) => p.subtask_id!), [payments]);
  const attachmentsBySub = useMemo(() => groupBy(attachments.filter((a) => a.subtask_id), (a) => a.subtask_id!), [attachments]);
  const attachmentsByTask = useMemo(() => groupBy(attachments, (a) => a.task_id), [attachments]);
  const paymentsByTask = useMemo(() => groupBy(payments, (p) => p.task_id), [payments]);
  const payersOf = (ps: Payment[]) => PAID_BY_ORDER.filter((w) => ps.some((p) => p.paid_by === w)).map((w) => shortPayer(w, members));

  const nameOf = (uid: string | null) => members.find((m) => m.user_id === uid)?.display_name ?? "";
  const overall = progress(liveTasks);

  // ---- Kéo thả ----
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const [activeId, setActiveId] = useState<string | null>(null);

  const collision: CollisionDetection = (args) => {
    const type = args.active.data.current?.type;
    const containers = args.droppableContainers.filter((c) => {
      const t = c.data.current?.type;
      return type === "task" ? t === "task" || t === "phase" : t === "subtask" || t === "task";
    });
    const rank = (id: string) => (id.startsWith("s:") ? 0 : id.startsWith("t:") ? 1 : 2);
    const hits = pointerWithin({ ...args, droppableContainers: containers });
    if (hits.length) return [...hits].sort((a, b) => rank(String(a.id)) - rank(String(b.id)));
    return closestCenter({ ...args, droppableContainers: containers });
  };

  const onDragStart = (e: DragStartEvent) => setActiveId(String(e.active.id));
  const onDragEnd = (e: DragEndEvent) => {
    setActiveId(null);
    const { active, over } = e;
    if (!over || active.id === over.id) return;
    const a = String(active.id);
    const o = String(over.id);

    if (a.startsWith("t:")) {
      const id = a.slice(2);
      const from = Object.keys(order.phases).find((p) => order.phases[p].includes(id));
      let to: string | undefined;
      let index: number;
      if (o.startsWith("t:")) {
        const oid = o.slice(2);
        to = Object.keys(order.phases).find((p) => order.phases[p].includes(oid));
        index = to ? order.phases[to].indexOf(oid) : -1;
      } else if (o.startsWith("p:")) {
        to = o.slice(2);
        index = order.phases[to]?.length ?? 0;
      } else return;
      if (!from || !to || index < 0) return;
      const next: Order = { phases: { ...order.phases }, subs: order.subs };
      if (from === to) {
        next.phases[to] = arrayMove(order.phases[to], order.phases[to].indexOf(id), index);
      } else {
        next.phases[from] = order.phases[from].filter((x) => x !== id);
        next.phases[to] = [...order.phases[to]];
        next.phases[to].splice(index, 0, id);
      }
      setOverride(next);
      startTransition(async () => {
        const r = await reorderTasks(to, next.phases[to]);
        const r2 = from !== to ? await reorderTasks(from, next.phases[from]) : undefined;
        if (r?.error || r2?.error) {
          alert(r?.error ?? r2?.error);
          setOverride(null);
        }
      });
      return;
    }

    if (a.startsWith("s:")) {
      const id = a.slice(2);
      const from = Object.keys(order.subs).find((t) => order.subs[t].includes(id));
      let to: string | undefined;
      let index: number;
      if (o.startsWith("s:")) {
        const oid = o.slice(2);
        to = Object.keys(order.subs).find((t) => order.subs[t].includes(oid));
        index = to ? order.subs[to].indexOf(oid) : -1;
      } else if (o.startsWith("t:")) {
        to = o.slice(2);
        index = order.subs[to]?.length ?? 0;
        if (to === from) return; // thả lên chính công việc đang chứa nó: giữ nguyên
      } else return;
      if (!from || !to || index < 0) return;
      const next: Order = { phases: order.phases, subs: { ...order.subs } };
      if (from === to) {
        next.subs[to] = arrayMove(order.subs[to], order.subs[to].indexOf(id), index);
      } else {
        next.subs[from] = order.subs[from].filter((x) => x !== id);
        next.subs[to] = [...(order.subs[to] ?? [])];
        next.subs[to].splice(index, 0, id);
        setExpanded((prev) => new Set(prev).add(to!));
      }
      setOverride(next);
      startTransition(async () => {
        const r = await reorderSubtasks(to, next.subs[to]);
        const r2 = from !== to ? await reorderSubtasks(from, next.subs[from]) : undefined;
        if (r?.error || r2?.error) {
          alert(r?.error ?? r2?.error);
          setOverride(null);
        }
      });
    }
  };

  const activeLabel = activeId
    ? activeId.startsWith("t:")
      ? taskById.get(activeId.slice(2))?.title
      : subById.get(activeId.slice(2))?.title
    : null;

  // ---- Dialog ----
  const closeDialog = useCallback(() => setDialog(null), []);
  const onCreated = useCallback((id: string) => {
    setDialog(null);
    setExpanded((prev) => new Set(prev).add(id));
  }, []);
  const dialogTask = dialog?.kind === "task" && dialog.taskId ? liveTasks.find((t) => t.id === dialog.taskId) ?? null : null;
  const dialogSub = dialog?.kind === "sub" ? subById.get(dialog.subId) ?? null : null;

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="heading">Công việc</h1>
          <p className="text-sm text-muted">
            Hoàn thành {overall.done}/{overall.total} việc ({overall.percent}%)
          </p>
        </div>
        <button className="btn-primary" onClick={() => setDialog({ kind: "task", taskId: null })} disabled={!phases.length}>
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
            {STATUS_ORDER.map((v) => <option key={v} value={v}>{STATUS_LABELS[v]}</option>)}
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
          {filtered ? (
            <span className="flex items-center gap-3 text-xs">
              <span className="text-muted">Đang lọc — tắt kéo thả</span>
              <button className="font-medium text-rose" onClick={() => setFilters({ assignee: "all", status: "all", category: "all", due: "all", q: "" })}>
                Xoá bộ lọc
              </button>
            </span>
          ) : (
            <span className="text-xs text-muted">Giữ ⋮⋮ và kéo để sắp xếp hoặc chuyển chỗ</span>
          )}
        </div>
      </div>

      <DndContext id="task-board" sensors={sensors} collisionDetection={collision} onDragStart={onDragStart} onDragEnd={onDragEnd} onDragCancel={() => setActiveId(null)}>
        <div className="space-y-5">
          {phases.map((phase) => {
            const all = liveTasks.filter((t) => t.phase_id === phase.id);
            const rows = all.filter((t) => visibleIds.has(t.id));
            if (filtered && rows.length === 0) return null;
            const p = progress(all);
            const money = sumMoney(items.filter((i) => i.phase_id === phase.id));
            return (
              <PhaseSection key={phase.id} phaseId={phase.id} dropActive={!!activeId?.startsWith("t:")}>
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
                    onClick={() => setDialog({ kind: "task", taskId: null, phaseId: phase.id })}>
                    + Thêm
                  </button>
                </header>
                <SortableContext id={`phase:${phase.id}`} items={rows.map((t) => `t:${t.id}`)} strategy={verticalListSortingStrategy}>
                  {rows.length === 0 ? (
                    <p className="px-4 py-4 text-sm text-muted">{activeId?.startsWith("t:") ? "Thả vào đây để chuyển sang giai đoạn này." : "Chưa có việc nào."}</p>
                  ) : (
                    <ul className="divide-y divide-line">
                      {rows.map((t) => {
                        const subs = subsOf(t.id);
                        const open = expanded.has(t.id) || autoExpanded.has(t.id);
                        const subMoney = sumMoney(items.filter((i) => ("task_id" in i ? i.task_id === t.id : i.id === t.id)));
                        const nextSub =
                          t.status === "done"
                            ? null
                            : subs.filter((x) => !x.done && x.due_date).sort((x, y) => x.due_date!.localeCompare(y.due_date!))[0] ?? null;
                        return (
                          <TaskRow
                            key={t.id}
                            task={t}
                            subs={subs}
                            open={open}
                            dragEnabled={dragEnabled}
                            urgency={urgencyOfTask(t)}
                            money={subMoney}
                            payers={payersOf(paymentsByTask.get(t.id) ?? [])}
                            photos={attachmentsByTask.get(t.id)?.length ?? 0}
                            nextSubDue={open || !nextSub?.due_date || nextSub.due_date === t.due_date ? null : nextSub.due_date}
                            doneBy={nameOf(t.completed_by)}
                            isSubDropTarget={!!activeId?.startsWith("s:")}
                            onToggleExpand={() => toggleExpand(t.id)}
                            onStatus={(st) => setStatus(t, st)}
                            onEdit={() => setDialog({ kind: "task", taskId: t.id })}
                          >
                            {open && (
                              <SubtaskList
                                id={`subs-${t.id}`}
                                task={t}
                                subtasks={subs}
                                members={members}
                                dragEnabled={dragEnabled}
                                paidByOf={(s) => payersOf(paymentsBySub.get(s.id) ?? [])}
                                photosOf={(s) => attachmentsBySub.get(s.id)?.length ?? 0}
                                onToggle={toggleSub}
                                onStatus={setSubStatus}
                                onEdit={(s) => setDialog({ kind: "sub", subId: s.id })}
                              />
                            )}
                          </TaskRow>
                        );
                      })}
                    </ul>
                  )}
                </SortableContext>
              </PhaseSection>
            );
          })}
          {filtered && visibleIds.size === 0 && <p className="card text-center text-sm text-muted">Không có công việc nào khớp bộ lọc.</p>}
          {!phases.length && <SeedTemplateButton />}
        </div>

        <DragOverlay dropAnimation={null}>
          {activeLabel && (
            <div className="max-w-sm rounded-xl border border-rose/40 bg-surface px-3 py-2 text-sm font-medium shadow-lg">
              {activeId?.startsWith("s:") && <span className="text-muted">↳ </span>}
              {activeLabel}
            </div>
          )}
        </DragOverlay>
      </DndContext>

      {dialog?.kind === "task" && (!dialog.taskId || dialogTask) && (
        <TaskDialog
          key={dialog.taskId ?? "new"}
          task={dialogTask}
          phases={phases}
          subtasks={dialogTask ? subsOf(dialogTask.id) : []}
          defaultPhaseId={dialog.phaseId}
          onClose={closeDialog}
          onCreated={onCreated}
        />
      )}
      {dialog?.kind === "sub" && dialogSub && (
        <SubtaskDialog
          key={dialogSub.id}
          subtask={dialogSub}
          parent={taskById.get(dialogSub.task_id) ?? null}
          members={members}
          payments={paymentsBySub.get(dialogSub.id) ?? []}
          attachments={attachmentsBySub.get(dialogSub.id) ?? []}
          onClose={closeDialog}
        />
      )}
      <p className="mt-6 text-center text-xs text-muted">
        Bạn đang đăng nhập là {me.display_name} ({ROLE_LABELS[me.role]}). Thay đổi của người kia sẽ tự cập nhật.
      </p>
    </div>
  );
}

/** Mỗi giai đoạn là một vùng thả để kéo công việc từ giai đoạn khác sang (kể cả khi đang trống). */
function PhaseSection({ phaseId, dropActive, children }: { phaseId: string; dropActive: boolean; children: React.ReactNode }) {
  const { setNodeRef, isOver } = useDroppable({ id: `p:${phaseId}`, data: { type: "phase", phaseId } });
  return (
    <section ref={setNodeRef} className={`card overflow-hidden !p-0 transition ${dropActive && isOver ? "ring-2 ring-rose/40" : ""}`}>
      {children}
    </section>
  );
}

function TaskRow({
  task: t,
  subs,
  open,
  dragEnabled,
  urgency,
  money,
  payers,
  photos,
  nextSubDue,
  doneBy,
  isSubDropTarget,
  onToggleExpand,
  onStatus,
  onEdit,
  children,
}: {
  task: Task;
  subs: Subtask[];
  open: boolean;
  dragEnabled: boolean;
  urgency: Urgency | null;
  money: ReturnType<typeof sumMoney>;
  payers: string[];
  photos: number;
  nextSubDue: string | null;
  doneBy: string;
  isSubDropTarget: boolean;
  onToggleExpand: () => void;
  onStatus: (s: Status) => void;
  onEdit: () => void;
  children: React.ReactNode;
}) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging, isOver } = useSortable({
    id: `t:${t.id}`,
    data: { type: "task", phaseId: t.phase_id },
    disabled: !dragEnabled,
  });
  const isDone = t.status === "done";
  const hasSubs = subs.length > 0;
  const subsDone = subs.filter((x) => x.done).length;
  const panelId = `subs-${t.id}`;

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={`border-l-4 px-4 py-3 ${open ? "bg-paper/40" : "hover:bg-paper/60"} ${urgency ? URGENCY_STYLES[urgency].border : "border-l-transparent"} ${
        isDragging ? "relative z-10 opacity-40" : ""
      } ${isSubDropTarget && isOver && !open ? "bg-rose-soft/50 ring-2 ring-inset ring-rose/40" : ""}`}
    >
      <div className="flex items-start gap-2.5">
        {dragEnabled && <DragHandle ref={setActivatorNodeRef} label={`Kéo để sắp xếp: ${t.title}`} {...attributes} {...listeners} />}
        {hasSubs ? (
          <ProgressRing done={subsDone} total={subs.length} />
        ) : (
          <button
            onClick={() => onStatus(isDone ? "todo" : "done")}
            aria-label={isDone ? `Đánh dấu chưa xong: ${t.title}` : `Đánh dấu đã xong: ${t.title}`}
            className="-m-2 flex shrink-0 items-center justify-center p-2"
          >
            <span className={`flex h-5 w-5 items-center justify-center rounded-md border-2 transition ${isDone ? "border-sage bg-sage text-white" : "border-muted/40 hover:border-rose"}`}>
              {isDone && (
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.5" aria-hidden>
                  <path d="M5 12l5 5 9-10" />
                </svg>
              )}
            </span>
          </button>
        )}
        <div className="min-w-0 flex-1">
          <button className="block w-full text-left" onClick={onToggleExpand} aria-expanded={open} aria-controls={panelId}>
            <div className="flex items-start gap-1.5">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"
                className={`mt-0.5 shrink-0 text-muted transition-transform ${open ? "rotate-90" : ""}`} aria-hidden>
                <path d="M9 6l6 6-6 6" />
              </svg>
              <span className={`text-sm font-medium ${isDone ? "text-muted line-through" : ""}`}>{t.title}</span>
            </div>
          </button>
          <div className="mt-1 flex cursor-pointer flex-wrap items-center gap-1.5 pl-5" onClick={onToggleExpand}>
            {hasSubs ? (
              <span title="Tự tính từ việc con"><StatusChip status={t.status} dueDate={t.due_date} /></span>
            ) : (
              <StatusSelect status={t.status} dueDate={t.due_date} label={`Trạng thái: ${t.title}`} onChange={onStatus} />
            )}
            <span className={`chip ${t.assignee === "bride" ? "bg-rose-soft text-rose" : t.assignee === "groom" ? "bg-sky-50 text-sky-700" : "bg-gold-soft text-gold"}`}>
              {ASSIGNEE_LABELS[t.assignee]}
            </span>
            {!isDone && t.due_date && <DueChip date={t.due_date} showDate />}
            {nextSubDue && <DueChip date={nextSubDue} prefix="Việc con:" />}
            {isDone && doneBy && <span className="chip bg-sage-soft text-sage">✓ {doneBy}</span>}
            {(money.planned > 0 || money.paid > 0) && (
              <span className="chip bg-gold-soft text-gold tabular-nums" title={payers.length ? `Đã trả bởi ${payers.join(", ")}` : undefined}>
                {formatVND(money.planned || money.paid)}
                {money.paid > 0 && (money.planned && money.remaining === 0 ? " · đã trả đủ" : ` · đã trả ${formatVND(money.paid)}`)}
              </span>
            )}
            {photos > 0 && <span className="chip bg-paper text-muted">📷 {photos}</span>}
            {!hasSubs && !open && <span className="text-[11px] text-muted">+ việc con</span>}
          </div>
        </div>
        <button
          onClick={onEdit}
          className="-my-1 shrink-0 rounded-lg border border-line bg-surface p-2 text-muted hover:border-rose/40 hover:text-rose"
          aria-label={`Sửa công việc: ${t.title}`}
          title="Đổi tên, người thực hiện, hạn chót, xoá"
        >
          <PencilIcon />
        </button>
      </div>
      {children}
    </li>
  );
}

/** Vòng tiến độ việc con (thay ô tích khi công việc có việc con). */
function ProgressRing({ done, total }: { done: number; total: number }) {
  const r = 8;
  const c = 2 * Math.PI * r;
  const pct = total ? done / total : 0;
  const full = done === total;
  return (
    <span className="relative -m-0.5 flex h-6 w-6 shrink-0 items-center justify-center" role="img" aria-label={`${done}/${total} việc con hoàn thành`} title={`${done}/${total} việc con hoàn thành`}>
      <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden>
        <circle cx="12" cy="12" r={r} fill="none" stroke="var(--color-line)" strokeWidth="3" />
        <circle
          cx="12"
          cy="12"
          r={r}
          fill="none"
          stroke={full ? "#059669" : "#2563eb"}
          strokeWidth="3"
          strokeDasharray={`${pct * c} ${c}`}
          strokeLinecap="round"
          transform="rotate(-90 12 12)"
        />
      </svg>
      <span className="absolute text-[8px] font-bold tabular-nums text-ink">{full ? "✓" : done}</span>
    </span>
  );
}

function shortPayer(w: Payment["paid_by"], members: Member[]) {
  if (w === "bride" || w === "groom") return members.find((m) => m.role === w)?.display_name ?? ROLE_LABELS[w];
  return paidByLabel(w, members).replace("Gia đình ", "");
}

function groupBy<T>(items: T[], key: (x: T) => string) {
  const m = new Map<string, T[]>();
  for (const it of items) {
    const k = key(it);
    m.set(k, [...(m.get(k) ?? []), it]);
  }
  return m;
}

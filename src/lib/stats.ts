import type { Category, PaidBy, Payer, Payment, Phase, Subtask, Task } from "./types";

/** Một khoản chi: việc con (hoặc công việc lớn cũ còn chi phí chưa chuyển). */
export interface CostItem {
  phase_id: string;
  category: Category;
  payer: Payer;
  estimated_cost: number;
  actual_cost: number;
  paid_amount: number;
}

/**
 * Các khoản chi để thống kê. Chi phí nằm ở việc con (migration 0006); công việc lớn chỉ còn
 * phần chưa chuyển (thường = 0). Số đã trả của công việc lớn chỉ tính thanh toán chưa gắn việc con
 * để không cộng hai lần.
 */
export function costItems(tasks: Task[], subtasks: Subtask[], payments: Payment[] = []): (CostItem & { id: string; title: string })[] {
  const phaseOf = new Map(tasks.map((t) => [t.id, t.phase_id]));
  const subItems = subtasks
    .filter((s) => phaseOf.has(s.task_id))
    .map((s) => ({ ...s, phase_id: phaseOf.get(s.task_id)! }));
  const legacyPaid = new Map<string, number>();
  for (const p of payments) if (!p.subtask_id) legacyPaid.set(p.task_id, (legacyPaid.get(p.task_id) ?? 0) + p.amount);
  const taskItems = tasks
    .map((t) => ({ ...t, paid_amount: legacyPaid.get(t.id) ?? 0 }))
    .filter((t) => t.estimated_cost > 0 || t.actual_cost > 0 || t.paid_amount > 0);
  return [...taskItems, ...subItems];
}
import { CATEGORIES, PAID_BY_ORDER } from "./types";

export interface Money {
  estimated: number;
  actual: number;
  paid: number;
  /** Chi phí dự trù = tổng của (thực tế nếu có, không thì dự kiến) */
  planned: number;
  /** Chênh lệch thực tế − dự kiến, chỉ tính các việc đã có chi phí thực tế (dương = vượt) */
  variance: number;
  /** Còn phải trả = chi phí (thực tế nếu có, không thì dự kiến) − đã trả */
  remaining: number;
}

export interface Progress {
  total: number;
  done: number;
  inProgress: number;
  percent: number;
}

export interface PhaseStats extends Money, Progress {
  phase: Phase;
}

const emptyMoney = (): Money => ({ estimated: 0, actual: 0, paid: 0, planned: 0, variance: 0, remaining: 0 });

/** Chi phí dùng để tính "còn phải trả": ưu tiên thực tế, chưa có thì dùng dự kiến. */
export function effectiveCost(t: Pick<CostItem, "estimated_cost" | "actual_cost">): number {
  return t.actual_cost > 0 ? t.actual_cost : t.estimated_cost;
}

export function sumMoney(tasks: Pick<CostItem, "estimated_cost" | "actual_cost" | "paid_amount">[]): Money {
  const m = emptyMoney();
  for (const t of tasks) {
    m.estimated += t.estimated_cost;
    m.actual += t.actual_cost;
    m.paid += t.paid_amount;
    m.planned += effectiveCost(t);
    if (t.actual_cost > 0 && t.estimated_cost > 0) m.variance += t.actual_cost - t.estimated_cost;
    m.remaining += Math.max(0, effectiveCost(t) - t.paid_amount);
  }
  return m;
}

export function progress(tasks: Pick<Task, "status">[]): Progress {
  const total = tasks.length;
  const done = tasks.filter((t) => t.status === "done").length;
  const inProgress = tasks.filter((t) => t.status === "in_progress").length;
  return { total, done, inProgress, percent: total ? Math.round((done / total) * 100) : 0 };
}

/** Tiến độ theo công việc lớn, tiền theo các khoản chi (mặc định: chính các công việc). */
export function statsByPhase(phases: Phase[], tasks: Task[], items: CostItem[] = tasks): PhaseStats[] {
  return [...phases]
    .sort((a, b) => a.sort_order - b.sort_order)
    .map((phase) => {
      const ts = tasks.filter((t) => t.phase_id === phase.id);
      return { phase, ...sumMoney(items.filter((i) => i.phase_id === phase.id)), ...progress(ts) };
    });
}

export function statsByCategory(tasks: CostItem[]): ({ category: Category } & Money)[] {
  return CATEGORIES.map((category) => ({
    category,
    ...sumMoney(tasks.filter((t) => t.category === category)),
  })).filter((r) => r.estimated || r.actual || r.paid);
}

export function statsByPayer(tasks: CostItem[]): ({ payer: Payer } & Money)[] {
  return (["nha_trai", "nha_gai", "chung"] as Payer[]).map((payer) => ({
    payer,
    ...sumMoney(tasks.filter((t) => t.payer === payer)),
  }));
}

export interface PersonStats {
  paidBy: PaidBy;
  amount: number;
  count: number;
}

/** Tổng tiền từng người đã thực sự bỏ ra (theo các lần thanh toán). Chỉ trả về người đã có thanh toán. */
export function statsByPerson(payments: Payment[]): PersonStats[] {
  return PAID_BY_ORDER.map((paidBy) => {
    const ps = payments.filter((p) => p.paid_by === paidBy);
    return { paidBy, amount: ps.reduce((s, p) => s + p.amount, 0), count: ps.length };
  }).filter((r) => r.count > 0);
}

/** Giai đoạn × người thanh toán */
export function phasePersonMatrix(phases: Phase[], tasks: Task[], payments: Payment[]) {
  const people = statsByPerson(payments).map((p) => p.paidBy);
  const phaseOf = new Map(tasks.map((t) => [t.id, t.phase_id]));
  const rows = [...phases]
    .sort((a, b) => a.sort_order - b.sort_order)
    .map((phase) => {
      const cells = people.map((who) =>
        payments.filter((p) => p.paid_by === who && phaseOf.get(p.task_id) === phase.id).reduce((s, p) => s + p.amount, 0),
      );
      return { phase, cells, total: cells.reduce((a, b) => a + b, 0) };
    });
  const colTotals = people.map((_, i) => rows.reduce((s, r) => s + r.cells[i], 0));
  return { people, rows, colTotals, grandTotal: colTotals.reduce((a, b) => a + b, 0) };
}

/** Ma trận giai đoạn × hạng mục (chi phí thực tế nếu có, không thì dự kiến) */
export function phaseCategoryMatrix(phases: Phase[], tasks: CostItem[]) {
  const cats = CATEGORIES.filter((c) => tasks.some((t) => t.category === c && effectiveCost(t) > 0));
  const rows = [...phases]
    .sort((a, b) => a.sort_order - b.sort_order)
    .map((phase) => {
      const cells = cats.map((c) =>
        tasks
          .filter((t) => t.phase_id === phase.id && t.category === c)
          .reduce((s, t) => s + effectiveCost(t), 0),
      );
      return { phase, cells, total: cells.reduce((a, b) => a + b, 0) };
    });
  const colTotals = cats.map((_, i) => rows.reduce((s, r) => s + r.cells[i], 0));
  return { categories: cats, rows, colTotals, grandTotal: colTotals.reduce((a, b) => a + b, 0) };
}

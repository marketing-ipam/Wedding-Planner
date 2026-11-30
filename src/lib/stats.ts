import type { Category, PaidBy, Payer, Payment, Phase, Task } from "./types";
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
export function effectiveCost(t: Pick<Task, "estimated_cost" | "actual_cost">): number {
  return t.actual_cost > 0 ? t.actual_cost : t.estimated_cost;
}

export function sumMoney(tasks: Task[]): Money {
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

export function progress(tasks: Task[]): Progress {
  const total = tasks.length;
  const done = tasks.filter((t) => t.status === "done").length;
  const inProgress = tasks.filter((t) => t.status === "in_progress").length;
  return { total, done, inProgress, percent: total ? Math.round((done / total) * 100) : 0 };
}

export function statsByPhase(phases: Phase[], tasks: Task[]): PhaseStats[] {
  return [...phases]
    .sort((a, b) => a.sort_order - b.sort_order)
    .map((phase) => {
      const ts = tasks.filter((t) => t.phase_id === phase.id);
      return { phase, ...sumMoney(ts), ...progress(ts) };
    });
}

export function statsByCategory(tasks: Task[]): ({ category: Category } & Money)[] {
  return CATEGORIES.map((category) => ({
    category,
    ...sumMoney(tasks.filter((t) => t.category === category)),
  })).filter((r) => r.estimated || r.actual || r.paid);
}

export function statsByPayer(tasks: Task[]): ({ payer: Payer } & Money)[] {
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
export function phaseCategoryMatrix(phases: Phase[], tasks: Task[]) {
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

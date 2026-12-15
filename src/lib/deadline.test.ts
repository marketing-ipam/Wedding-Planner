import { describe, expect, it } from "vitest";
import { dueText, MILESTONE_THRESHOLDS, TASK_THRESHOLDS, urgencyForDate, urgencyOf, worstUrgency } from "./deadline";
import { phasePersonMatrix, statsByPerson } from "./stats";
import type { Payment, Phase, Status, Subtask, Task } from "./types";

describe("urgency", () => {
  it("tasks: đỏ ≤3 ngày, vàng ≤14, xanh còn lại, quá hạn khi âm", () => {
    expect(urgencyOf(-1, TASK_THRESHOLDS)).toBe("overdue");
    expect(urgencyOf(0, TASK_THRESHOLDS)).toBe("red");
    expect(urgencyOf(3, TASK_THRESHOLDS)).toBe("red");
    expect(urgencyOf(4, TASK_THRESHOLDS)).toBe("yellow");
    expect(urgencyOf(14, TASK_THRESHOLDS)).toBe("yellow");
    expect(urgencyOf(15, TASK_THRESHOLDS)).toBe("green");
  });
  it("milestones dùng ngưỡng rộng hơn", () => {
    expect(urgencyOf(7, MILESTONE_THRESHOLDS)).toBe("red");
    expect(urgencyOf(30, MILESTONE_THRESHOLDS)).toBe("yellow");
    expect(urgencyOf(31, MILESTONE_THRESHOLDS)).toBe("green");
  });
  it("tính theo ngày", () => {
    expect(urgencyForDate("2026-12-01", TASK_THRESHOLDS, new Date(2026, 10, 27))).toEqual({ days: 4, urgency: "yellow" });
  });
  it("worstUrgency chọn mức gấp nhất, bỏ qua null", () => {
    expect(worstUrgency([null, "green", "yellow"])).toBe("yellow");
    expect(worstUrgency(["red", "overdue", "green"])).toBe("overdue");
    expect(worstUrgency([null, undefined])).toBeNull();
    expect(worstUrgency([])).toBeNull();
  });
  it("dueText", () => {
    expect(dueText(-2)).toBe("Quá hạn 2 ngày");
    expect(dueText(0)).toBe("Hôm nay");
    expect(dueText(1)).toBe("Ngày mai");
    expect(dueText(9)).toBe("Còn 9 ngày");
  });
});

describe("statsByPerson", () => {
  const pay = (task_id: string, amount: number, paid_by: Payment["paid_by"]): Payment => ({
    id: Math.random().toString(), wedding_id: "w", task_id, subtask_id: null, amount, paid_by, paid_at: "2026-11-01", note: null, created_at: "",
  });
  const payments = [pay("t1", 10, "bride"), pay("t1", 20, "groom"), pay("t2", 5, "bride"), pay("t2", 7, "family_bride")];

  it("cộng theo người, bỏ người chưa trả, giữ thứ tự cố định", () => {
    expect(statsByPerson(payments)).toEqual([
      { paidBy: "bride", amount: 15, count: 2 },
      { paidBy: "groom", amount: 20, count: 1 },
      { paidBy: "family_bride", amount: 7, count: 1 },
    ]);
  });

  it("ma trận giai đoạn × người", () => {
    const phases: Phase[] = [
      { id: "a", wedding_id: "w", name: "A", sort_order: 0, target_date: null },
      { id: "b", wedding_id: "w", name: "B", sort_order: 1, target_date: null },
    ];
    const tasks = [{ id: "t1", phase_id: "a" }, { id: "t2", phase_id: "b" }] as Task[];
    const m = phasePersonMatrix(phases, tasks, payments);
    expect(m.people).toEqual(["bride", "groom", "family_bride"]);
    expect(m.rows[0].cells).toEqual([10, 20, 0]);
    expect(m.rows[1].cells).toEqual([5, 0, 7]);
    expect(m.grandTotal).toBe(42);
  });
});

describe("trạng thái", async () => {
  const { effectiveStatus, countByStatus } = await import("./status");
  const today = new Date(2026, 11, 7);
  it("việc chưa xong đã qua hạn tự thành Quá hạn", () => {
    expect(effectiveStatus("todo", "2026-12-06", today)).toBe("overdue");
    expect(effectiveStatus("in_progress", "2026-12-06", today)).toBe("overdue");
    expect(effectiveStatus("in_progress", "2026-12-07", today)).toBe("in_progress");
    expect(effectiveStatus("done", "2026-12-01", today)).toBe("done");
    expect(effectiveStatus("overdue", null, today)).toBe("overdue");
    expect(effectiveStatus("todo", null, today)).toBe("todo");
  });
  it("đếm theo trạng thái hiển thị", () => {
    const c = countByStatus(
      [
        { status: "todo", due_date: null },
        { status: "todo", due_date: "2026-12-01" },
        { status: "in_progress", due_date: "2026-12-20" },
        { status: "done", due_date: "2026-12-01" },
        { status: "overdue", due_date: null },
      ],
      today,
    );
    expect(c).toEqual({ todo: 1, in_progress: 1, done: 1, overdue: 2, total: 5 });
  });
});

describe("công việc lớn tính từ việc con", async () => {
  const { deriveTaskStatus } = await import("./status");
  const { costItems, sumMoney } = await import("./stats");
  const today = new Date(2026, 11, 15);
  const sub = (status: Status, due: string | null = null) => ({ status, due_date: due });
  const parent = { status: "todo" as Status, due_date: null };

  it("trạng thái tự tính", () => {
    expect(deriveTaskStatus(parent, [], today)).toBe("todo");
    expect(deriveTaskStatus({ status: "in_progress", due_date: null }, [], today)).toBe("in_progress");
    expect(deriveTaskStatus(parent, [sub("done"), sub("done")], today)).toBe("done");
    expect(deriveTaskStatus(parent, [sub("done"), sub("todo")], today)).toBe("in_progress");
    expect(deriveTaskStatus(parent, [sub("todo"), sub("todo")], today)).toBe("todo");
    expect(deriveTaskStatus(parent, [sub("todo", "2026-12-01"), sub("done")], today)).toBe("overdue");
    expect(deriveTaskStatus({ status: "todo", due_date: "2026-12-10" }, [sub("in_progress")], today)).toBe("overdue");
    expect(deriveTaskStatus({ status: "todo", due_date: "2026-12-10" }, [sub("done")], today)).toBe("done");
  });

  it("chi phí cộng từ việc con, không cộng hai lần số đã trả", () => {
    const tasks = [
      { id: "t1", phase_id: "a", category: "venue", payer: "chung", estimated_cost: 0, actual_cost: 0, paid_amount: 30 },
      { id: "t2", phase_id: "b", category: "other", payer: "chung", estimated_cost: 5, actual_cost: 0, paid_amount: 2 },
    ] as unknown as Task[];
    const subs = [
      { id: "s1", task_id: "t1", category: "venue", payer: "chung", estimated_cost: 100, actual_cost: 0, paid_amount: 30 },
      { id: "s2", task_id: "t1", category: "decor", payer: "nha_trai", estimated_cost: 20, actual_cost: 25, paid_amount: 0 },
    ] as unknown as Subtask[];
    const pays = [
      { task_id: "t1", subtask_id: "s1", amount: 30 },
      { task_id: "t2", subtask_id: null, amount: 2 },
    ] as unknown as Payment[];
    const items = costItems(tasks, subs, pays);
    expect(items.map((i) => i.phase_id).sort()).toEqual(["a", "a", "b"]);
    const m = sumMoney(items);
    expect(m.planned).toBe(100 + 25 + 5);
    expect(m.paid).toBe(32);
  });
});

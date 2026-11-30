import { describe, expect, it } from "vitest";
import { effectiveCost, phaseCategoryMatrix, progress, statsByPhase, sumMoney } from "./stats";
import { daysUntil, parseMoney } from "./format";
import type { Phase, Task } from "./types";

const phase = (id: string, sort_order: number): Phase => ({ id, wedding_id: "w", name: id, sort_order, target_date: null });
const task = (p: Partial<Task>): Task => ({
  id: Math.random().toString(),
  wedding_id: "w",
  phase_id: "a",
  title: "t",
  notes: null,
  category: "other",
  assignee: "both",
  due_date: null,
  status: "todo",
  completed_by: null,
  completed_at: null,
  estimated_cost: 0,
  actual_cost: 0,
  paid_amount: 0,
  payer: "chung",
  vendor: null,
  sort_order: 0,
  updated_by: null,
  updated_at: "",
  ...p,
});

describe("stats", () => {
  const phases = [phase("b", 1), phase("a", 0)];
  const tasks = [
    task({ phase_id: "a", estimated_cost: 10_000_000, actual_cost: 12_000_000, paid_amount: 5_000_000, status: "done", category: "venue" }),
    task({ phase_id: "a", estimated_cost: 3_000_000, category: "venue" }),
    task({ phase_id: "b", estimated_cost: 2_000_000, paid_amount: 2_500_000, category: "rings" }),
  ];

  it("effectiveCost prefers actual", () => {
    expect(effectiveCost(tasks[0])).toBe(12_000_000);
    expect(effectiveCost(tasks[1])).toBe(3_000_000);
  });

  it("sums money; remaining never negative per task", () => {
    expect(sumMoney(tasks)).toEqual({
      estimated: 15_000_000,
      actual: 12_000_000,
      paid: 7_500_000,
      planned: 17_000_000,
      variance: 2_000_000,
      remaining: 7_000_000 + 3_000_000 + 0,
    });
  });

  it("computes progress", () => {
    expect(progress(tasks)).toEqual({ total: 3, done: 1, inProgress: 0, percent: 33 });
    expect(progress([]).percent).toBe(0);
  });

  it("groups by phase in sort order", () => {
    const s = statsByPhase(phases, tasks);
    expect(s.map((x) => x.phase.id)).toEqual(["a", "b"]);
    expect(s[0]).toMatchObject({ total: 2, done: 1, percent: 50, estimated: 13_000_000, actual: 12_000_000 });
  });

  it("builds phase × category matrix", () => {
    const m = phaseCategoryMatrix(phases, tasks);
    expect(m.categories).toEqual(["rings", "venue"]);
    expect(m.rows[0].cells).toEqual([0, 15_000_000]);
    expect(m.grandTotal).toBe(17_000_000);
  });
});

describe("format", () => {
  it("parses money input", () => {
    expect(parseMoney("15.000.000")).toBe(15_000_000);
    expect(parseMoney("1,500")).toBe(1500);
    expect(parseMoney("")).toBe(0);
    expect(parseMoney(null)).toBe(0);
  });
  it("counts days", () => {
    expect(daysUntil("2026-12-01", new Date(2026, 10, 27))).toBe(4);
    expect(daysUntil("2026-11-26", new Date(2026, 10, 27))).toBe(-1);
  });
});

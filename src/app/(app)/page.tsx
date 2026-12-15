import Link from "next/link";
import { getContext, getPhasesAndTasks } from "@/lib/data";
import { daysUntil, formatDate, formatVND } from "@/lib/format";
import { costItems, effectiveCost, progress, statsByCategory, statsByPayer, statsByPerson, statsByPhase, sumMoney } from "@/lib/stats";
import { ASSIGNEE_LABELS, CATEGORY_LABELS, PAYER_LABELS, paidByLabel } from "@/lib/types";
import { MILESTONE_THRESHOLDS, URGENCY_STYLES, urgencyOf } from "@/lib/deadline";
import { ProgressBar } from "@/components/progress-bar";
import { CategoryCostChart, PhaseCostChart } from "@/components/charts";
import { Countdown } from "@/components/countdown";
import { DueChip, UrgencyLegend } from "@/components/due-chip";
import { PersonBadge } from "@/components/person-badge";
import { SeedTemplateButton } from "@/components/seed-template-button";
import { StatusSummary } from "@/components/status-summary";
import { countByStatus } from "@/lib/status";

export default async function DashboardPage() {
  const { wedding, members } = await getContext();
  const { phases, tasks, payments, subtasks } = await getPhasesAndTasks(wedding.id);

  const overall = progress(tasks);
  const taskStatus = countByStatus(tasks);
  const subStatus = countByStatus(subtasks);
  // Chi phí nằm ở việc con (công việc lớn chỉ còn phần chưa chuyển, thường = 0)
  const items = costItems(tasks, subtasks, payments);
  const money = sumMoney(items);
  const byPhase = statsByPhase(phases, tasks, items);
  const byCategory = statsByCategory(items);
  const byPayer = statsByPayer(items);
  const byPerson = statsByPerson(payments);
  const totalPaidByPeople = byPerson.reduce((s, p) => s + p.amount, 0);
  const days = wedding.wedding_date ? daysUntil(wedding.wedding_date) : null;
  const budgetUsedPct = wedding.total_budget ? Math.round((money.planned / wedding.total_budget) * 100) : 0;

  // Các mốc sự kiện chưa qua: ngày dự kiến của từng giai đoạn chưa xong + ngày cưới
  const milestones = [
    ...byPhase
      .filter((s) => s.phase.target_date && s.percent < 100)
      .map((s) => ({ key: s.phase.id, name: s.phase.name, date: s.phase.target_date!, done: s.done, total: s.total })),
    ...(wedding.wedding_date ? [{ key: "wedding", name: "💍 Ngày cưới", date: wedding.wedding_date, done: -1, total: -1 }] : []),
  ]
    .filter((m) => daysUntil(m.date) >= -7)
    .sort((a, b) => a.date.localeCompare(b.date) || (a.key === "wedding" ? 1 : -1));
  const nextMilestone = milestones.find((m) => daysUntil(m.date) >= 0);

  // Việc và hạng mục con chưa xong có hạn chót, gần nhất trước
  const taskById = new Map(tasks.map((t) => [t.id, t]));
  const upcoming = [
    ...tasks
      .filter((t) => t.status !== "done" && t.due_date)
      .map((t) => ({ key: t.id, title: t.title, parent: null as string | null, due: t.due_date!, assignee: t.assignee })),
    ...subtasks
      .filter((s) => !s.done && s.due_date && taskById.get(s.task_id)?.status !== "done")
      .map((s) => {
        const parent = taskById.get(s.task_id);
        return { key: s.id, title: s.title, parent: parent?.title ?? null, due: s.due_date!, assignee: parent?.assignee ?? "both" };
      }),
  ]
    .sort((a, b) => a.due.localeCompare(b.due))
    .slice(0, 8);

  const recentDone = tasks
    .filter((t) => t.status === "done" && t.completed_at)
    .sort((a, b) => b.completed_at!.localeCompare(a.completed_at!))
    .slice(0, 5);
  const nameOf = (uid: string | null) => members.find((m) => m.user_id === uid)?.display_name ?? "";

  return (
    <div className="space-y-6">
      {/* Hero */}
      <section className="card flex flex-col gap-5 bg-gradient-to-br from-rose-soft/70 to-surface lg:flex-row lg:items-center lg:justify-between">
        <div>
          <p className="text-sm text-muted">
            {wedding.wedding_date ? `Ngày cưới ${formatDate(wedding.wedding_date)}` : "Chưa đặt ngày cưới"} ·{" "}
            {members.map((m) => m.display_name).join(" & ")}
          </p>
          {wedding.wedding_date && days !== null && days > 0 ? (
            <div className="mt-2 text-rose">
              <Countdown date={wedding.wedding_date} />
              <p className="mt-1.5 text-xs text-muted">Đếm ngược tới 0 giờ ngày cưới</p>
            </div>
          ) : (
            <div className="mt-1 font-display text-4xl font-semibold text-rose">
              {days === null ? <Link href="/settings" className="text-2xl underline">Đặt ngày cưới →</Link> : days === 0 ? "Hôm nay!" : "Đã cưới 🎉"}
            </div>
          )}
        </div>
        <div className="lg:min-w-64">
          <div className="flex items-baseline justify-between">
            <span className="text-sm text-muted">Tiến độ chung</span>
            <span className="font-display text-2xl font-semibold">{overall.percent}%</span>
          </div>
          <ProgressBar value={overall.percent} className="mt-2 h-2.5" />
          <p className="mt-1 text-xs text-muted">
            {overall.done}/{overall.total} việc hoàn thành · {taskStatus.in_progress} đang thực hiện{taskStatus.overdue > 0 && ` · ${taskStatus.overdue} quá hạn`}
          </p>
        </div>
      </section>

      {phases.length === 0 && <SeedTemplateButton />}

      {tasks.length > 0 && <StatusSummary tasks={taskStatus} subtasks={subStatus} />}

      {/* Mốc sự kiện */}
      {milestones.length > 0 && (
        <section className="card">
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="font-display text-xl font-semibold">Các mốc sự kiện</h2>
            <UrgencyLegend milestone />
          </div>
          <ol className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {milestones.map((m) => {
              const d = daysUntil(m.date);
              const u = URGENCY_STYLES[urgencyOf(d, MILESTONE_THRESHOLDS)];
              const isNext = m === nextMilestone;
              return (
                <li key={m.key} className={`min-w-0 rounded-xl border border-line border-l-4 ${u.border} bg-surface p-3 ${isNext ? "ring-2 ring-rose/20" : ""}`}>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="truncate font-medium">{m.name}</div>
                      <div className="text-xs text-muted">
                        {formatDate(m.date)}
                        {m.total > 0 && ` · xong ${m.done}/${m.total} việc`}
                      </div>
                    </div>
                    <DueChip date={m.date} milestone className="shrink-0" />
                  </div>
                  {isNext && (
                    <div className="mt-2 text-xs text-muted">
                      Mốc tiếp theo · còn <span className="font-semibold text-ink"><Countdown date={m.date} compact /></span>
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
        </section>
      )}

      {/* Budget tiles */}
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Tile label="Tổng ngân sách" value={formatVND(wedding.total_budget)}
          hint={wedding.total_budget ? `Dự trù dùng ${budgetUsedPct}%` : "Chưa đặt — vào Cài đặt"} warn={budgetUsedPct > 100} />
        <Tile label="Dự kiến" value={formatVND(money.estimated)} />
        <Tile label="Thực tế" value={formatVND(money.actual)}
          hint={money.variance ? `${money.variance > 0 ? "Vượt" : "Dưới"} dự kiến ${formatVND(Math.abs(money.variance))}` : undefined}
          warn={money.variance > 0} />
        <Tile label="Đã trả" value={formatVND(money.paid)} />
        <Tile label="Còn phải trả" value={formatVND(money.remaining)} accent className="col-span-2 lg:col-span-1" />
      </section>

      {/* Ai đã chi bao nhiêu */}
      <section className="grid gap-6 lg:grid-cols-5">
        <div className="card min-w-0 lg:col-span-3">
          <div className="mb-3 flex items-baseline justify-between gap-2">
            <h2 className="font-display text-xl font-semibold">Mỗi người đã chi</h2>
            <Link href="/budget#by-person" className="text-sm font-medium text-rose">Chi tiết →</Link>
          </div>
          {byPerson.length ? (
            <ul className="space-y-3">
              {byPerson.map((p) => {
                const pct = totalPaidByPeople ? Math.round((p.amount / totalPaidByPeople) * 100) : 0;
                return (
                  <li key={p.paidBy} className="flex items-center gap-3">
                    <PersonBadge paidBy={p.paidBy} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-2 text-sm">
                        <span className="truncate font-medium">{paidByLabel(p.paidBy, members)}</span>
                        <span className="shrink-0 font-semibold tabular-nums">{formatVND(p.amount)}</span>
                      </div>
                      <div className="mt-1 flex items-center gap-2">
                        <ProgressBar value={pct} className="flex-1" tone="gold" />
                        <span className="w-24 text-right text-[11px] text-muted tabular-nums">{pct}% · {p.count} lần</span>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="py-6 text-center text-sm text-muted">Chưa ghi lần thanh toán nào. Mở một công việc → mục “Thanh toán” để ghi ai đã trả.</p>
          )}
        </div>
        <div className="card min-w-0 lg:col-span-2">
          <h2 className="font-display text-xl font-semibold">Theo bên chịu chi phí</h2>
          <p className="mb-3 text-xs text-muted">Khoản chi thuộc về bên nào theo phong tục</p>
          <ul className="space-y-3">
            {byPayer.map((p) => (
              <li key={p.payer} className="flex items-baseline justify-between gap-3 text-sm">
                <span className="font-medium">{PAYER_LABELS[p.payer]}</span>
                <span className="text-right tabular-nums">
                  {formatVND(p.planned)}
                  <span className="block text-xs text-muted">Đã trả {formatVND(p.paid)}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Phase progress + cost */}
      <section className="card">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-display text-xl font-semibold">Theo giai đoạn</h2>
          <Link href="/budget" className="text-sm font-medium text-rose">Bảng chi phí →</Link>
        </div>
        <div className="grid gap-x-8 gap-y-4 md:grid-cols-2">
          {byPhase.map((s) => (
            <div key={s.phase.id}>
              <div className="flex items-baseline justify-between gap-2 text-sm">
                <span className="font-medium">{s.phase.name}</span>
                <span className="tabular-nums text-muted">{s.done}/{s.total} · {s.percent}%</span>
              </div>
              <ProgressBar value={s.percent} className="mt-1.5" tone={s.percent === 100 ? "sage" : "rose"} />
              <div className="mt-1 flex flex-wrap gap-x-3 text-xs text-muted tabular-nums">
                <span>Dự trù {formatVND(s.planned)}</span>
                <span>Đã trả {formatVND(s.paid)}</span>
                {s.remaining > 0 && <span>Còn {formatVND(s.remaining)}</span>}
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="grid gap-6 lg:grid-cols-2">
        <div className="card min-w-0">
          <h2 className="font-display text-xl font-semibold">Chi phí theo giai đoạn</h2>
          <p className="mb-3 text-xs text-muted">So sánh dự kiến và thực tế</p>
          {money.estimated || money.actual ? (
            <PhaseCostChart data={byPhase.map((s) => ({ name: s.phase.name, estimated: s.estimated, actual: s.actual }))} />
          ) : (
            <Empty />
          )}
        </div>
        <div className="card min-w-0">
          <h2 className="font-display text-xl font-semibold">Chi phí theo hạng mục</h2>
          <p className="mb-3 text-xs text-muted">Thực tế nếu đã có, không thì dự kiến</p>
          {byCategory.length ? (
            <CategoryCostChart
              data={byCategory.map((c) => ({
                name: CATEGORY_LABELS[c.category],
                value: items.filter((t) => t.category === c.category).reduce((s, t) => s + effectiveCost(t), 0),
              }))}
            />
          ) : (
            <Empty />
          )}
        </div>
      </section>

      <section className="grid gap-6 lg:grid-cols-2">
        <div className="card min-w-0">
          <div className="mb-3 flex items-baseline justify-between gap-2">
            <h2 className="font-display text-xl font-semibold">Sắp đến hạn</h2>
            <Link href="/tasks?due=soon" className="text-sm font-medium text-rose">Xem tất cả →</Link>
          </div>
          {upcoming.length ? (
            <ul className="space-y-2 text-sm">
              {upcoming.map((t) => (
                <li key={t.key} className="flex items-start justify-between gap-3">
                  <span className="min-w-0">
                    <span className="block truncate">{t.parent && <span className="text-muted">↳ </span>}{t.title}</span>
                    <span className="block truncate text-xs text-muted">
                      {t.parent ? `Thuộc: ${t.parent}` : ASSIGNEE_LABELS[t.assignee]} · {formatDate(t.due)}
                    </span>
                  </span>
                  <DueChip date={t.due} className="shrink-0" />
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted">Không có việc nào có hạn chót sắp tới.</p>
          )}
        </div>

        <div className="card min-w-0">
          <h2 className="mb-3 font-display text-xl font-semibold">Vừa hoàn thành</h2>
          {recentDone.length ? (
            <ul className="space-y-2 text-sm">
              {recentDone.map((t) => (
                <li key={t.id} className="flex items-start justify-between gap-3">
                  <span className="min-w-0 truncate">{t.title}</span>
                  <span className="chip shrink-0 bg-sage-soft text-sage">✓ {nameOf(t.completed_by)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted">Chưa có việc nào xong. Bắt đầu thôi!</p>
          )}
        </div>
      </section>
    </div>
  );
}

function Tile({ label, value, hint, accent, warn, className = "" }: { label: string; value: string; hint?: string; accent?: boolean; warn?: boolean; className?: string }) {
  return (
    <div className={`card !p-4 ${accent ? "border-rose/30 bg-rose-soft/40" : ""} ${className}`}>
      <div className="text-xs text-muted">{label}</div>
      <div className="mt-1 text-lg font-semibold tabular-nums sm:text-xl">{value}</div>
      {hint && <div className={`mt-0.5 text-xs ${warn ? "text-danger" : "text-muted"}`}>{hint}</div>}
    </div>
  );
}

function Empty() {
  return <p className="py-10 text-center text-sm text-muted">Chưa có chi phí. Thêm chi phí vào từng công việc để xem thống kê.</p>;
}

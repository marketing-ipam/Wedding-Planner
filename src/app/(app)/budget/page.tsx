import { getContext, getPhasesAndTasks } from "@/lib/data";
import { formatDate, formatVND } from "@/lib/format";
import { phaseCategoryMatrix, phasePersonMatrix, statsByPhase, sumMoney } from "@/lib/stats";
import { CATEGORY_LABELS, PAYER_LABELS, STATUS_LABELS, paidByLabel } from "@/lib/types";
import { effectiveStatus } from "@/lib/status";
import { PersonBadge } from "@/components/person-badge";
import { ExportCsvButton } from "./export-csv";

export default async function BudgetPage() {
  const { wedding, members } = await getContext();
  const { phases, tasks, payments } = await getPhasesAndTasks(wedding.id);
  const byPhase = statsByPhase(phases, tasks);
  const total = sumMoney(tasks);
  const matrix = phaseCategoryMatrix(phases, tasks);
  const personMatrix = phasePersonMatrix(phases, tasks, payments);
  const phaseName = new Map(phases.map((p) => [p.id, p.name]));
  const taskById = new Map(tasks.map((t) => [t.id, t]));

  const csvRows = tasks.map((t) => ({
    "Giai đoạn": phaseName.get(t.phase_id) ?? "",
    "Công việc": t.title,
    "Hạng mục": CATEGORY_LABELS[t.category],
    "Bên chịu chi phí": PAYER_LABELS[t.payer],
    "Nhà cung cấp": t.vendor ?? "",
    "Dự kiến": t.estimated_cost,
    "Thực tế": t.actual_cost,
    "Đã trả": t.paid_amount,
    "Người đã trả": [...new Set(payments.filter((p) => p.task_id === t.id).map((p) => paidByLabel(p.paid_by, members)))].join("; "),
    "Trạng thái": STATUS_LABELS[effectiveStatus(t.status, t.due_date)],
  }));

  const paymentRows = payments.map((p) => {
    const t = taskById.get(p.task_id);
    return {
      "Ngày": formatDate(p.paid_at),
      "Người trả": paidByLabel(p.paid_by, members),
      "Số tiền": p.amount,
      "Công việc": t?.title ?? "",
      "Giai đoạn": t ? phaseName.get(t.phase_id) ?? "" : "",
      "Ghi chú": p.note ?? "",
    };
  });
  const recentPayments = [...payments].sort((a, b) => b.paid_at.localeCompare(a.paid_at) || b.created_at.localeCompare(a.created_at));

  const diff = (d: number) => {
    if (!d) return <span className="text-muted">—</span>;
    return <span className={d > 0 ? "text-danger" : "text-sage"}>{d > 0 ? "+" : "−"}{formatVND(Math.abs(d))}</span>;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="heading">Chi phí</h1>
          <p className="text-sm text-muted">Thống kê chi phí theo từng giai đoạn và hạng mục</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <ExportCsvButton rows={csvRows} filename="chi-phi-dam-cuoi.csv" label="Xuất CSV công việc" />
          <ExportCsvButton rows={paymentRows} filename="thanh-toan-dam-cuoi.csv" label="Xuất CSV thanh toán" />
        </div>
      </div>

      <section className="card overflow-x-auto !p-0">
        <table className="w-full min-w-[640px] text-sm">
          <thead className="border-b border-line text-left text-xs text-muted">
            <tr>
              <th className="px-4 py-3 font-medium">Giai đoạn</th>
              <th className="px-4 py-3 text-right font-medium">Dự kiến</th>
              <th className="px-4 py-3 text-right font-medium">Thực tế</th>
              <th className="px-4 py-3 text-right font-medium">Chênh lệch</th>
              <th className="px-4 py-3 text-right font-medium">Đã trả</th>
              <th className="px-4 py-3 text-right font-medium">Còn phải trả</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line tabular-nums">
            {byPhase.map((s) => (
              <tr key={s.phase.id}>
                <td className="px-4 py-3 font-medium">{s.phase.name}</td>
                <td className="px-4 py-3 text-right">{formatVND(s.estimated)}</td>
                <td className="px-4 py-3 text-right">{formatVND(s.actual)}</td>
                <td className="px-4 py-3 text-right">{diff(s.variance)}</td>
                <td className="px-4 py-3 text-right">{formatVND(s.paid)}</td>
                <td className="px-4 py-3 text-right font-medium">{formatVND(s.remaining)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot className="border-t-2 border-line font-semibold tabular-nums">
            <tr>
              <td className="px-4 py-3">Tổng cộng</td>
              <td className="px-4 py-3 text-right">{formatVND(total.estimated)}</td>
              <td className="px-4 py-3 text-right">{formatVND(total.actual)}</td>
              <td className="px-4 py-3 text-right">{diff(total.variance)}</td>
              <td className="px-4 py-3 text-right">{formatVND(total.paid)}</td>
              <td className="px-4 py-3 text-right text-rose">{formatVND(total.remaining)}</td>
            </tr>
          </tfoot>
        </table>
      </section>

      {wedding.total_budget > 0 && (
        <p className="text-sm text-muted">
          Ngân sách {formatVND(wedding.total_budget)} · Còn lại sau các khoản dự trù:{" "}
          <span className={`font-semibold ${wedding.total_budget - matrix.grandTotal < 0 ? "text-danger" : "text-sage"}`}>
            {formatVND(wedding.total_budget - matrix.grandTotal)}
          </span>
        </p>
      )}

      {/* Chi phí từng người bỏ ra */}
      <section id="by-person" className="card scroll-mt-24 overflow-x-auto !p-0">
        <div className="px-4 pt-4">
          <h2 className="font-display text-xl font-semibold">Chi phí từng người đã bỏ ra</h2>
          <p className="text-xs text-muted">Tổng các lần thanh toán theo người trả, chia theo giai đoạn</p>
        </div>
        {personMatrix.people.length ? (
          <table className="mt-3 w-full min-w-[560px] text-sm">
            <thead className="border-b border-line text-left text-xs text-muted">
              <tr>
                <th className="px-4 py-2 font-medium">Giai đoạn</th>
                {personMatrix.people.map((w) => (
                  <th key={w} className="px-3 py-2 text-right font-medium">{paidByLabel(w, members)}</th>
                ))}
                <th className="px-4 py-2 text-right font-medium">Tổng</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line tabular-nums">
              {personMatrix.rows.filter((r) => r.total > 0).map((r) => (
                <tr key={r.phase.id}>
                  <td className="px-4 py-2 font-medium">{r.phase.name}</td>
                  {r.cells.map((v, i) => (
                    <td key={i} className={`px-3 py-2 text-right ${v ? "" : "text-muted/50"}`}>{v ? formatVND(v) : "—"}</td>
                  ))}
                  <td className="px-4 py-2 text-right font-medium">{formatVND(r.total)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot className="border-t-2 border-line font-semibold tabular-nums">
              <tr>
                <td className="px-4 py-2">Tổng</td>
                {personMatrix.colTotals.map((v, i) => (
                  <td key={i} className="px-3 py-2 text-right">{formatVND(v)}</td>
                ))}
                <td className="px-4 py-2 text-right text-rose">{formatVND(personMatrix.grandTotal)}</td>
              </tr>
            </tfoot>
          </table>
        ) : (
          <p className="px-4 py-8 text-sm text-muted">Chưa ghi lần thanh toán nào.</p>
        )}
      </section>

      {/* Nhật ký thanh toán */}
      {recentPayments.length > 0 && (
        <section className="card !p-0">
          <div className="px-4 pt-4">
            <h2 className="font-display text-xl font-semibold">Nhật ký thanh toán</h2>
            <p className="text-xs text-muted">Mọi khoản đã trả, mới nhất trước</p>
          </div>
          <ul className="mt-3 divide-y divide-line">
            {recentPayments.map((p) => {
              const t = taskById.get(p.task_id);
              return (
                <li key={p.id} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                  <PersonBadge paidBy={p.paid_by} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium">{t?.title ?? "—"}</div>
                    <div className="truncate text-xs text-muted">
                      {paidByLabel(p.paid_by, members)} · {formatDate(p.paid_at)}
                      {t && ` · ${phaseName.get(t.phase_id)}`}
                      {p.note && ` · ${p.note}`}
                    </div>
                  </div>
                  <div className="shrink-0 font-semibold tabular-nums">{formatVND(p.amount)}</div>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <section className="card overflow-x-auto !p-0">
        <div className="px-4 pt-4">
          <h2 className="font-display text-xl font-semibold">Giai đoạn × hạng mục</h2>
          <p className="text-xs text-muted">Chi phí thực tế nếu đã có, không thì dự kiến</p>
        </div>
        {matrix.categories.length ? (
          <table className="mt-3 w-full min-w-[640px] text-sm">
            <thead className="border-b border-line text-left text-xs text-muted">
              <tr>
                <th className="px-4 py-2 font-medium">Giai đoạn</th>
                {matrix.categories.map((c) => (
                  <th key={c} className="px-3 py-2 text-right font-medium">{CATEGORY_LABELS[c]}</th>
                ))}
                <th className="px-4 py-2 text-right font-medium">Tổng</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line tabular-nums">
              {matrix.rows.map((r) => (
                <tr key={r.phase.id}>
                  <td className="px-4 py-2 font-medium">{r.phase.name}</td>
                  {r.cells.map((v, i) => (
                    <td key={i} className={`px-3 py-2 text-right ${v ? "" : "text-line"}`}>{v ? formatVND(v) : "—"}</td>
                  ))}
                  <td className="px-4 py-2 text-right font-medium">{formatVND(r.total)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot className="border-t-2 border-line font-semibold tabular-nums">
              <tr>
                <td className="px-4 py-2">Tổng</td>
                {matrix.colTotals.map((v, i) => (
                  <td key={i} className="px-3 py-2 text-right">{formatVND(v)}</td>
                ))}
                <td className="px-4 py-2 text-right text-rose">{formatVND(matrix.grandTotal)}</td>
              </tr>
            </tfoot>
          </table>
        ) : (
          <p className="px-4 py-8 text-sm text-muted">Chưa có chi phí nào được nhập.</p>
        )}
      </section>
    </div>
  );
}

"use client";

import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatCompact, formatVND } from "@/lib/format";

// Đã kiểm tra bằng validate_palette (CVD ΔE ≥ 14). Bảng số liệu ở trang Chi phí là phương án thay thế.
const ESTIMATED = "#c08a2c";
const ACTUAL = "#b4475d";
const GRID = "#ece3dc";
const AXIS = "#7a6c74";

type Row = { name: string; estimated: number; actual: number };

function MoneyTooltip({ active, payload, label }: { active?: boolean; payload?: { name: string; value: number; color: string }[]; label?: string }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl border border-line bg-surface px-3 py-2 text-xs shadow-lg">
      <div className="mb-1 font-semibold text-ink">{label}</div>
      {payload.map((p) => (
        <div key={p.name} className="flex items-center gap-2 text-muted">
          <span className="h-2 w-2 rounded-sm" style={{ background: p.color }} />
          {p.name}: <span className="font-medium tabular-nums text-ink">{formatVND(p.value)}</span>
        </div>
      ))}
    </div>
  );
}

/** Chi phí dự kiến vs thực tế theo giai đoạn (cột nhóm, một trục). */
export function PhaseCostChart({ data }: { data: Row[] }) {
  return (
    <div className="h-80 w-full">
      <ResponsiveContainer>
        <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }} barGap={2} barCategoryGap="24%">
          <CartesianGrid vertical={false} stroke={GRID} />
          <XAxis dataKey="name" tick={{ fontSize: 11, fill: AXIS }} tickLine={false} axisLine={{ stroke: GRID }} interval={0}
            angle={-30} textAnchor="end" height={64}
            tickFormatter={(v: string) => (v.length > 16 ? v.slice(0, 15) + "…" : v)} />
          <YAxis tick={{ fontSize: 11, fill: AXIS }} tickLine={false} axisLine={false} width={48} tickFormatter={formatCompact} />
          <Tooltip content={<MoneyTooltip />} cursor={{ fill: "rgba(45,34,48,0.04)" }} />
          <Legend iconType="square" iconSize={10} wrapperStyle={{ fontSize: 12, color: AXIS }} />
          <Bar dataKey="estimated" name="Dự kiến" fill={ESTIMATED} radius={[4, 4, 0, 0]} maxBarSize={28} />
          <Bar dataKey="actual" name="Thực tế" fill={ACTUAL} radius={[4, 4, 0, 0]} maxBarSize={28} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Chi phí theo hạng mục — thanh ngang, một chuỗi, sắp xếp giảm dần. */
export function CategoryCostChart({ data }: { data: { name: string; value: number }[] }) {
  const sorted = [...data].sort((a, b) => b.value - a.value);
  return (
    <div className="w-full" style={{ height: Math.max(160, sorted.length * 34 + 20) }}>
      <ResponsiveContainer>
        <BarChart data={sorted} layout="vertical" margin={{ top: 0, right: 16, left: 0, bottom: 0 }} barCategoryGap="28%">
          <CartesianGrid horizontal={false} stroke={GRID} />
          <XAxis type="number" tick={{ fontSize: 11, fill: AXIS }} tickLine={false} axisLine={false} tickFormatter={formatCompact} />
          <YAxis type="category" dataKey="name" tick={{ fontSize: 12, fill: AXIS }} tickLine={false} axisLine={false} width={120} />
          <Tooltip content={<MoneyTooltip />} cursor={{ fill: "rgba(45,34,48,0.04)" }} />
          <Bar dataKey="value" name="Chi phí" fill={ACTUAL} radius={[0, 4, 4, 0]} maxBarSize={18} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

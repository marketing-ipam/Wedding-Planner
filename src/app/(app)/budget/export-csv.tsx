"use client";

type Row = Record<string, string | number>;

function toCsv(rows: Row[]): string {
  if (!rows.length) return "";
  const headers = Object.keys(rows[0]);
  const esc = (v: string | number) => {
    const s = String(v);
    return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [headers.join(","), ...rows.map((r) => headers.map((h) => esc(r[h])).join(","))].join("\n");
}

export function ExportCsvButton({ rows, filename, label = "Xuất CSV" }: { rows: Row[]; filename: string; label?: string }) {
  return (
    <button
      className="btn-ghost"
      disabled={!rows.length}
      onClick={() => {
        // BOM để Excel đọc đúng tiếng Việt
        const blob = new Blob(["﻿" + toCsv(rows)], { type: "text/csv;charset=utf-8" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = filename;
        a.click();
        URL.revokeObjectURL(url);
      }}
    >
      {label}
    </button>
  );
}

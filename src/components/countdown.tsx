"use client";

import { useEffect, useState } from "react";

/** Đồng hồ đếm ngược tới 00:00 (giờ máy) của ngày yyyy-mm-dd. Chỉ chạy sau khi mount để tránh lệch hydrate. */
export function Countdown({ date, compact = false }: { date: string; compact?: boolean }) {
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const [y, m, d] = date.slice(0, 10).split("-").map(Number);
  const target = new Date(y, m - 1, d).getTime();

  if (now === null) return <span className="tabular-nums opacity-0">00</span>;
  const diff = target - now;
  if (diff <= 0) return <span>Đã đến ngày!</span>;

  const s = Math.floor(diff / 1000);
  const parts = [
    [Math.floor(s / 86400), "ngày"],
    [Math.floor((s % 86400) / 3600), "giờ"],
    [Math.floor((s % 3600) / 60), "phút"],
    [s % 60, "giây"],
  ] as const;

  if (compact) {
    const [days, h, mi, se] = parts.map((p) => p[0]);
    return (
      <span className="tabular-nums">
        {days} ngày {String(h).padStart(2, "0")}:{String(mi).padStart(2, "0")}:{String(se).padStart(2, "0")}
      </span>
    );
  }

  return (
    <span className="inline-flex gap-2" role="timer" aria-live="off">
      {parts.map(([v, label]) => (
        <span key={label} className="flex min-w-12 flex-col items-center rounded-xl bg-surface/80 px-2 py-1.5 shadow-sm ring-1 ring-line">
          <span className="font-display text-2xl font-semibold tabular-nums leading-none sm:text-3xl">
            {label === "ngày" ? v : String(v).padStart(2, "0")}
          </span>
          <span className="mt-1 text-[10px] uppercase tracking-wide text-muted">{label}</span>
        </span>
      ))}
    </span>
  );
}

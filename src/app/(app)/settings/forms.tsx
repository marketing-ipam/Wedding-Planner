"use client";

import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { deletePhase, movePhase, savePhase, updateWedding } from "../actions";
import { MoneyInput } from "@/components/money-input";
import type { Member, Phase, Wedding } from "@/lib/types";

export function InviteCode({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="mt-3 flex items-center gap-3">
      <span className="rounded-xl border border-dashed border-rose/50 bg-surface px-4 py-2 font-mono text-2xl font-semibold tracking-[0.3em] text-rose">
        {code}
      </span>
      <button
        className="btn-ghost"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(code);
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          } catch {
            /* trình duyệt chặn clipboard */
          }
        }}
      >
        {copied ? "Đã chép" : "Sao chép"}
      </button>
    </div>
  );
}

export function WeddingForm({ wedding, me }: { wedding: Wedding; me: Member }) {
  const [state, action, pending] = useActionState(updateWedding, undefined);
  return (
    <form action={action} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="name">Tên sổ tay</label>
          <input id="name" name="name" defaultValue={wedding.name} className="input" required />
        </div>
        <div>
          <label className="label" htmlFor="display_name">Tên hiển thị của bạn</label>
          <input id="display_name" name="display_name" defaultValue={me.display_name} className="input" required />
        </div>
        <div>
          <label className="label" htmlFor="wedding_date">Ngày cưới</label>
          <input id="wedding_date" name="wedding_date" type="date" defaultValue={wedding.wedding_date ?? ""} className="input" />
        </div>
        <div>
          <label className="label" htmlFor="total_budget">Tổng ngân sách</label>
          <MoneyInput id="total_budget" name="total_budget" defaultValue={wedding.total_budget} />
        </div>
      </div>
      <div className="flex items-center gap-3">
        <button className="btn-primary" disabled={pending}>{pending ? "Đang lưu…" : "Lưu"}</button>
        {state?.ok && <span className="text-sm text-sage">Đã lưu</span>}
        {state?.error && <span className="text-sm text-danger">{state.error}</span>}
      </div>
    </form>
  );
}

export function PhaseManager({ phases, counts }: { phases: Phase[]; counts: Record<string, number> }) {
  const [pending, start] = useTransition();
  const run = (fn: () => Promise<{ error?: string } | undefined>) =>
    start(async () => {
      const r = await fn();
      if (r?.error) alert(r.error);
    });

  return (
    <div className="space-y-2">
      {phases.map((p, i) => (
        <PhaseRow
          key={p.id}
          phase={p}
          count={counts[p.id] ?? 0}
          first={i === 0}
          last={i === phases.length - 1}
          disabled={pending}
          onMove={(d) => run(() => movePhase(p.id, d))}
          onDelete={() => {
            if (confirm(`Xoá giai đoạn "${p.name}"?`)) run(() => deletePhase(p.id));
          }}
        />
      ))}
      <NewPhaseForm />
    </div>
  );
}

function PhaseRow({
  phase,
  count,
  first,
  last,
  disabled,
  onMove,
  onDelete,
}: {
  phase: Phase;
  count: number;
  first: boolean;
  last: boolean;
  disabled: boolean;
  onMove: (d: -1 | 1) => void;
  onDelete: () => void;
}) {
  const [state, action, saving] = useActionState(savePhase, undefined);
  return (
    <form action={action} className="flex flex-wrap items-center gap-2 rounded-xl border border-line p-2 sm:flex-nowrap">
      <input type="hidden" name="id" value={phase.id} />
      <div className="flex shrink-0 flex-col">
        <button type="button" disabled={first || disabled} onClick={() => onMove(-1)}
          className="flex h-6 w-8 items-center justify-center rounded text-xs text-muted hover:bg-paper disabled:opacity-30" aria-label={`Chuyển "${phase.name}" lên`}>▲</button>
        <button type="button" disabled={last || disabled} onClick={() => onMove(1)}
          className="flex h-6 w-8 items-center justify-center rounded text-xs text-muted hover:bg-paper disabled:opacity-30" aria-label={`Chuyển "${phase.name}" xuống`}>▼</button>
      </div>
      <input name="name" defaultValue={phase.name} className="input min-w-0 flex-1 basis-40" required aria-label="Tên giai đoạn" />
      <div className="flex w-full items-center gap-2 sm:w-auto">
        <input name="target_date" type="date" defaultValue={phase.target_date ?? ""} className="input min-w-0 flex-1 sm:w-40 sm:flex-none" aria-label="Ngày diễn ra (mốc)" />
        <span className="w-12 shrink-0 text-center text-xs text-muted">{count} việc</span>
        <button className="btn-ghost shrink-0 !px-3" disabled={saving}>{saving ? "…" : state?.ok ? "✓ Đã lưu" : "Lưu"}</button>
        <button type="button" className="btn-danger shrink-0 !px-2.5" disabled={disabled || count > 0} onClick={onDelete}
          aria-label={`Xoá giai đoạn "${phase.name}"`}
          title={count > 0 ? "Chỉ xoá được giai đoạn không còn việc" : "Xoá giai đoạn"}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
            <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />
          </svg>
        </button>
      </div>
      {state?.error && <p className="w-full text-sm text-danger">{state.error}</p>}
    </form>
  );
}

function NewPhaseForm() {
  const [state, action, pending] = useActionState(savePhase, undefined);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok) ref.current?.reset();
  }, [state]);
  return (
    <form ref={ref} action={action} className="flex flex-wrap gap-2 pt-2">
      <input name="name" placeholder="Tên giai đoạn mới" className="input min-w-0 flex-1 basis-40" required />
      <input name="target_date" type="date" className="input w-40" aria-label="Ngày dự kiến" />
      <button className="btn-primary" disabled={pending}>+ Thêm giai đoạn</button>
      {state?.error && <p className="w-full text-sm text-danger">{state.error}</p>}
    </form>
  );
}

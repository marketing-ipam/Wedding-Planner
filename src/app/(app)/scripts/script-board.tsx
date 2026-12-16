"use client";

import { useActionState, useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  DndContext,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  closestCenter,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  addItem,
  addSection,
  createEvent,
  deleteEvent,
  deleteItem,
  deleteSection,
  moveSection,
  renameSection,
  reorderItems,
  setItemTimes,
  updateEvent,
  updateItem,
  type ItemInput,
} from "./actions";
import { DragHandle, PencilIcon } from "@/components/subtask-list";
import type { Phase, ScriptEvent, ScriptItem, ScriptSection } from "@/lib/types";
import { SCRIPT_TEMPLATES } from "@/lib/script-templates";
import { addMinutes, chainTimes, durationMin, formatDuration, isTime } from "@/lib/script-time";
import { formatDate } from "@/lib/format";

const WEEKDAYS = ["Chủ nhật", "Thứ hai", "Thứ ba", "Thứ tư", "Thứ năm", "Thứ sáu", "Thứ bảy"];
function longDate(d: string | null) {
  if (!d) return null;
  const [y, m, day] = d.split("-").map(Number);
  return `${WEEKDAYS[new Date(y, m - 1, day).getDay()]}, ${formatDate(d)}`;
}

export function ScriptBoard({
  phases,
  events,
  sections,
  items,
  selectedId,
}: {
  phases: Phase[];
  events: ScriptEvent[];
  sections: ScriptSection[];
  items: ScriptItem[];
  selectedId: string | null;
}) {
  const router = useRouter();
  const [showNew, setShowNew] = useState(events.length === 0);
  const [editingEvent, setEditingEvent] = useState(false);
  const current = events.find((e) => e.id === selectedId) ?? events[0] ?? null;

  const select = (id: string) => router.replace(`/scripts?event=${id}`, { scroll: false });

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3 print:hidden">
        <div>
          <h1 className="heading">Kịch bản</h1>
          <p className="text-sm text-muted">Timeline, kịch bản chương trình cho từng dịp</p>
        </div>
        <button className="btn-primary" onClick={() => setShowNew(true)}>+ Dịp mới</button>
      </div>

      {events.length > 0 && (
        <div className="-mx-4 mb-5 overflow-x-auto px-4 print:hidden">
          <div className="flex w-max gap-2" role="tablist" aria-label="Các dịp">
            {events.map((e) => {
              const active = e.id === current?.id;
              return (
                <button
                  key={e.id}
                  role="tab"
                  aria-selected={active}
                  onClick={() => select(e.id)}
                  className={`rounded-xl border px-3 py-2 text-left transition ${
                    active ? "border-rose bg-rose-soft text-rose" : "border-line bg-surface text-ink hover:border-rose/40"
                  }`}
                >
                  <div className="text-sm font-semibold">{e.name}</div>
                  <div className={`text-[11px] ${active ? "text-rose/80" : "text-muted"}`}>{e.event_date ? formatDate(e.event_date) : "Chưa đặt ngày"}</div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {current ? (
        <EventView
          key={current.id}
          event={current}
          phases={phases}
          sections={sections.filter((s) => s.event_id === current.id)}
          items={items.filter((i) => i.event_id === current.id)}
          onEdit={() => setEditingEvent(true)}
        />
      ) : (
        !showNew && (
          <div className="card text-center text-sm text-muted">
            Chưa có kịch bản nào. Bấm <b>+ Dịp mới</b> để tạo kịch bản cho Dạm ngõ, Ăn hỏi, Tiệc cưới…
          </div>
        )
      )}

      {showNew && (
        <NewEventDialog
          phases={phases}
          onClose={() => setShowNew(false)}
          onCreated={(id) => {
            setShowNew(false);
            select(id);
          }}
        />
      )}
      {editingEvent && current && (
        <EditEventDialog
          event={current}
          phases={phases}
          onClose={() => setEditingEvent(false)}
          onDeleted={() => {
            setEditingEvent(false);
            const next = events.find((e) => e.id !== current.id);
            router.replace(next ? `/scripts?event=${next.id}` : "/scripts", { scroll: false });
          }}
        />
      )}
    </div>
  );
}

// ---------------- Một dịp: các phần và bước ----------------

type Order = Record<string, string[]>;

function EventView({
  event,
  phases,
  sections,
  items,
  onEdit,
}: {
  event: ScriptEvent;
  phases: Phase[];
  sections: ScriptSection[];
  items: ScriptItem[];
  onEdit: () => void;
}) {
  const [pending, start] = useTransition();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [addingTo, setAddingTo] = useState<string | null>(null);
  const [newSection, setNewSection] = useState("");

  // Thứ tự bước theo phần (ghi đè tạm khi vừa kéo thả)
  const base = useMemo<Order>(() => {
    const o: Order = {};
    for (const s of sections) o[s.id] = [];
    for (const i of items) (o[i.section_id] ??= []).push(i.id);
    return o;
  }, [sections, items]);
  const [override, setOverride] = useState<Order | null>(null);
  useEffect(() => setOverride(null), [base]);
  const order = override ?? base;
  const itemById = useMemo(() => new Map(items.map((i) => [i.id, i])), [items]);
  const itemsOf = (sectionId: string) => (order[sectionId] ?? []).map((id) => itemById.get(id)).filter((i): i is ScriptItem => !!i);
  const allOrdered = sections.flatMap((s) => itemsOf(s.id));

  // Khung giờ cả chương trình: giờ bắt đầu sớm nhất → giờ kết thúc muộn nhất
  const starts = allOrdered.map((i) => i.start_time).filter(isTime).sort();
  const ends = allOrdered.map((i) => i.end_time).filter(isTime).sort();
  const first = starts[0] ?? null;
  const lastEnd = ends[ends.length - 1] ?? null;
  const total = durationMin(first, lastEnd);
  // Giờ không còn tăng dần theo thứ tự (VD vừa kéo thả) → nhắc bấm "Nối giờ"
  const outOfOrder = allOrdered
    .map((i) => i.start_time)
    .filter(isTime)
    .some((t, k, arr) => k > 0 && t < arr[k - 1]);
  const phase = phases.find((p) => p.id === event.phase_id);

  const run = (fn: () => Promise<{ error?: string } | undefined>, after?: () => void) =>
    start(async () => {
      const r = await fn();
      if (r?.error) alert(r.error);
      else after?.();
    });

  const chainAll = () => {
    const updates = chainTimes(allOrdered, first);
    if (!updates.length) return alert("Hãy đặt giờ bắt đầu cho bước đầu tiên trước.");
    if (!confirm("Tính lại giờ: mỗi bước giữ thời lượng hiện có và bắt đầu ngay khi bước trước kết thúc. Tiếp tục?")) return;
    run(() => setItemTimes(updates));
  };

  // ---- Kéo thả bước ----
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const onDragEnd = (e: DragEndEvent) => {
    const { active, over } = e;
    if (!over || active.id === over.id) return;
    const id = String(active.id);
    const oid = String(over.id);
    const from = Object.keys(order).find((s) => order[s].includes(id));
    const to = oid.startsWith("sec:") ? oid.slice(4) : Object.keys(order).find((s) => order[s].includes(oid));
    if (!from || !to) return;
    const next: Order = { ...order };
    if (from === to) {
      next[to] = arrayMove(order[to], order[to].indexOf(id), order[to].indexOf(oid));
    } else {
      next[from] = order[from].filter((x) => x !== id);
      next[to] = [...order[to]];
      const idx = oid.startsWith("sec:") ? next[to].length : next[to].indexOf(oid);
      next[to].splice(idx, 0, id);
    }
    setOverride(next);
    start(async () => {
      const r = await reorderItems(to, next[to]);
      const r2 = from !== to ? await reorderItems(from, next[from]) : undefined;
      if (r?.error || r2?.error) {
        alert(r?.error ?? r2?.error);
        setOverride(null);
      }
    });
  };

  return (
    <div className="space-y-5">
      {/* Đầu kịch bản */}
      <section className="card bg-gradient-to-br from-rose-soft/60 to-surface print:border-0 print:bg-none print:shadow-none">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="font-display text-2xl font-semibold sm:text-3xl">{event.name}</h2>
            <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-sm text-muted">
              {event.event_date && <span>📅 {longDate(event.event_date)}</span>}
              {first && lastEnd && (
                <span className="tabular-nums">
                  🕘 {first} – {lastEnd}
                  {total ? ` · ${formatDuration(total)}` : ""}
                </span>
              )}
              {event.location && <span>📍 {event.location}</span>}
              {phase && <span className="chip bg-surface text-muted ring-1 ring-line">Giai đoạn: {phase.name}</span>}
            </div>
            {event.notes && <p className="mt-2 whitespace-pre-line text-sm">{event.notes}</p>}
            {outOfOrder && (
              <p className="mt-2 rounded-lg bg-amber-50 px-2 py-1 text-xs text-amber-800 ring-1 ring-inset ring-amber-200 print:hidden">
                ⚠ Giờ các bước chưa theo thứ tự — bấm <b>Nối giờ</b> để tính lại.
              </p>
            )}
          </div>
          <div className="flex shrink-0 flex-wrap gap-2 print:hidden">
            <button className="btn-ghost !px-3" onClick={chainAll} disabled={pending} title="Tính lại giờ để các bước nối liền nhau">
              ⏱ Nối giờ
            </button>
            <button className="btn-ghost !px-3" onClick={() => window.print()}>🖨 In</button>
            <button className="btn-ghost !px-3" onClick={onEdit} aria-label="Sửa thông tin dịp">
              <PencilIcon /> Sửa
            </button>
          </div>
        </div>
      </section>

      <DndContext id={`script-${event.id}`} sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        {sections.map((sec, si) => {
          const list = itemsOf(sec.id);
          // Bước mới bắt đầu khi bước cuối của phần này (hoặc của các phần trước) kết thúc
          const prevEnd =
            [...sections.slice(0, si).flatMap((s) => itemsOf(s.id))].reverse().find((i) => isTime(i.end_time))?.end_time ?? null;
          const sectionStartDefault = list.length
            ? [...list].reverse().find((i) => isTime(i.end_time))?.end_time ?? null
            : prevEnd ?? first;
          return (
            <section key={sec.id} className="card print:break-inside-avoid print:border-0 print:shadow-none">
              <SectionHeader
                index={si + 1}
                section={sec}
                count={list.length}
                canUp={si > 0}
                canDown={si < sections.length - 1}
                onRename={(t) => run(() => renameSection(sec.id, t))}
                onDelete={() => {
                  if (confirm(`Xoá phần "${sec.title}"${list.length ? ` cùng ${list.length} bước` : ""}?`)) run(() => deleteSection(sec.id));
                }}
                onMove={(d) => {
                  const ids = sections.map((s) => s.id);
                  const j = si + d;
                  [ids[si], ids[j]] = [ids[j], ids[si]];
                  run(() => moveSection(event.id, ids));
                }}
              />
              <SortableContext id={`sec:${sec.id}`} items={list.map((i) => i.id)} strategy={verticalListSortingStrategy}>
                <SectionDrop id={`sec:${sec.id}`}>
                  {list.length === 0 && <p className="py-2 text-sm text-muted">Chưa có bước nào trong phần này.</p>}
                  <ol className="space-y-1">
                    {list.map((it, idx) => {
                      return editingId === it.id ? (
                        <li key={it.id}>
                          <ItemForm
                            initial={it}
                            pending={pending}
                            onCancel={() => setEditingId(null)}
                            onSave={(v) => run(() => updateItem(it.id, v), () => setEditingId(null))}
                            onDelete={() => {
                              if (confirm(`Xoá bước "${it.title}"?`)) run(() => deleteItem(it.id), () => setEditingId(null));
                            }}
                          />
                        </li>
                      ) : (
                        <StepRow key={it.id} item={it} number={idx + 1} onEdit={() => setEditingId(it.id)} />
                      );
                    })}
                  </ol>
                </SectionDrop>
              </SortableContext>
              <div className="mt-2 print:hidden">
                {addingTo === sec.id ? (
                  <ItemForm
                    initial={{
                      title: "",
                      start_time: sectionStartDefault,
                      end_time: sectionStartDefault ? addMinutes(sectionStartDefault, 10) : null,
                      description: null,
                      person: null,
                    }}
                    pending={pending}
                    isNew
                    onCancel={() => setAddingTo(null)}
                    onSave={(v) => run(() => addItem(sec.id, v), () => setAddingTo(null))}
                  />
                ) : (
                  <button className="text-sm font-medium text-rose hover:underline" onClick={() => setAddingTo(sec.id)}>
                    + Thêm bước
                  </button>
                )}
              </div>
            </section>
          );
        })}
      </DndContext>

      <div className="card flex flex-wrap items-center gap-2 !p-3 print:hidden">
        <input
          className="input min-w-0 flex-1 basis-48"
          placeholder="Tên phần mới, VD: Đón dâu, Lễ gia tiên…"
          aria-label="Tên phần mới"
          value={newSection}
          onChange={(e) => setNewSection(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && newSection.trim()) run(() => addSection(event.id, newSection), () => setNewSection(""));
          }}
        />
        <button className="btn-ghost" disabled={pending || !newSection.trim()} onClick={() => run(() => addSection(event.id, newSection), () => setNewSection(""))}>
          + Thêm phần
        </button>
      </div>
    </div>
  );
}

function SectionDrop({ id, children }: { id: string; children: React.ReactNode }) {
  // Phần trống vẫn nhận được bước kéo từ phần khác
  const { setNodeRef, isOver } = useDroppable({ id, data: { type: "section" } });
  return <div ref={setNodeRef} className={`min-h-6 rounded-xl ${isOver ? "bg-rose-soft/40" : ""}`}>{children}</div>;
}

function SectionHeader({
  index,
  section,
  count,
  canUp,
  canDown,
  onRename,
  onDelete,
  onMove,
}: {
  index: number;
  section: ScriptSection;
  count: number;
  canUp: boolean;
  canDown: boolean;
  onRename: (t: string) => void;
  onDelete: () => void;
  onMove: (d: -1 | 1) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(section.title);
  if (editing) {
    return (
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <input className="input min-w-0 flex-1 basis-48" value={title} autoFocus aria-label="Tên phần"
          onChange={(e) => setTitle(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              onRename(title);
              setEditing(false);
            }
            if (e.key === "Escape") setEditing(false);
          }} />
        <button className="btn-primary !px-3 !py-1.5" onClick={() => { onRename(title); setEditing(false); }}>Lưu</button>
        <button className="btn-ghost !px-3 !py-1.5" onClick={() => setEditing(false)}>Huỷ</button>
        <button className="btn-danger !px-3 !py-1.5" onClick={onDelete}>Xoá phần</button>
      </div>
    );
  }
  return (
    <div className="mb-3 flex items-start justify-between gap-2">
      <h3 className="font-display text-xl font-semibold">
        {index}. {section.title}
        <span className="ml-2 align-middle font-sans text-xs font-normal text-muted">{count} bước</span>
      </h3>
      <div className="flex shrink-0 items-center gap-0.5 print:hidden">
        <button className="rounded-md px-1.5 py-1 text-xs text-muted hover:bg-paper disabled:opacity-30" disabled={!canUp} onClick={() => onMove(-1)} aria-label={`Chuyển phần "${section.title}" lên`}>▲</button>
        <button className="rounded-md px-1.5 py-1 text-xs text-muted hover:bg-paper disabled:opacity-30" disabled={!canDown} onClick={() => onMove(1)} aria-label={`Chuyển phần "${section.title}" xuống`}>▼</button>
        <button className="rounded-md p-1.5 text-muted hover:bg-paper hover:text-ink" onClick={() => setEditing(true)} aria-label={`Đổi tên phần "${section.title}"`}>
          <PencilIcon size={15} />
        </button>
      </div>
    </div>
  );
}

function StepRow({ item, number, onEdit }: { item: ScriptItem; number: number; onEdit: () => void }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: item.id, data: { type: "item" } });
  const dur = durationMin(item.start_time, item.end_time);
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={`group relative flex gap-2 rounded-xl py-2 pr-1 hover:bg-paper/70 print:break-inside-avoid ${isDragging ? "z-10 opacity-40" : ""}`}
    >
      <div className="print:hidden">
        <DragHandle ref={setActivatorNodeRef} label={`Kéo để sắp xếp: ${item.title}`} small {...attributes} {...listeners} />
      </div>
      <div className="flex w-7 shrink-0 flex-col items-center">
        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-rose-soft text-xs font-bold text-rose tabular-nums">{number}</span>
        <span className="mt-1 w-px flex-1 bg-line" aria-hidden />
      </div>
      <button className="min-w-0 flex-1 text-left" onClick={onEdit}>
        <div className="text-xs font-medium text-muted tabular-nums">
          {item.start_time ?? "--:--"}
          {item.end_time && ` – ${item.end_time}`}
          {dur != null && dur > 0 && ` · ${formatDuration(dur)}`}
          {item.person && <span className="ml-2 chip bg-gold-soft text-gold">👤 {item.person}</span>}
        </div>
        <div className="mt-0.5 font-semibold">{item.title}</div>
        {item.description && <p className="mt-0.5 whitespace-pre-line text-sm text-ink/80">{item.description}</p>}
      </button>
      <button className="shrink-0 self-start rounded-md p-1.5 text-muted hover:bg-surface hover:text-ink print:hidden" onClick={onEdit} aria-label={`Sửa bước "${item.title}"`}>
        <PencilIcon size={15} />
      </button>
    </li>
  );
}

function ItemForm({
  initial,
  pending,
  isNew = false,
  onSave,
  onCancel,
  onDelete,
}: {
  initial: ItemInput;
  pending: boolean;
  isNew?: boolean;
  onSave: (v: ItemInput) => void;
  onCancel: () => void;
  onDelete?: () => void;
}) {
  const [v, setV] = useState<ItemInput>({ ...initial });
  const dur = durationMin(v.start_time, v.end_time);
  const setDuration = (min: number) => v.start_time && setV({ ...v, end_time: addMinutes(v.start_time, min) });
  return (
    <form
      className="space-y-2 rounded-xl border border-rose/30 bg-surface p-3"
      onSubmit={(e) => {
        e.preventDefault();
        onSave(v);
      }}
    >
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-[auto_auto_1fr]">
        <div>
          <label className="label" htmlFor="it-start">Bắt đầu</label>
          <input id="it-start" type="time" className="input" value={v.start_time ?? ""}
            onChange={(e) => {
              const start = e.target.value || null;
              // giữ nguyên thời lượng khi đổi giờ bắt đầu
              const end = start && dur != null ? addMinutes(start, dur) : v.end_time;
              setV({ ...v, start_time: start, end_time: end });
            }} />
        </div>
        <div>
          <label className="label" htmlFor="it-end">Kết thúc</label>
          <input id="it-end" type="time" className="input" value={v.end_time ?? ""} onChange={(e) => setV({ ...v, end_time: e.target.value || null })} />
        </div>
        <div className="col-span-2 sm:col-span-1">
          <span className="label">Thời lượng {dur != null && <b className="text-ink">· {formatDuration(dur)}</b>}</span>
          <div className="flex flex-wrap gap-1">
            {[5, 10, 15, 30, 60, 90].map((m) => (
              <button key={m} type="button" disabled={!v.start_time}
                className={`rounded-lg border px-2 py-1 text-xs ${dur === m ? "border-rose bg-rose-soft text-rose" : "border-line text-muted hover:border-rose/40"} disabled:opacity-40`}
                onClick={() => setDuration(m)}>
                {m < 60 ? `${m}′` : `${m / 60 === 1 ? "1" : m / 60}h`}
              </button>
            ))}
          </div>
        </div>
      </div>
      <div>
        <label className="label" htmlFor="it-title">Tiêu đề</label>
        <input id="it-title" className="input" required autoFocus={isNew} value={v.title} onChange={(e) => setV({ ...v, title: e.target.value })} placeholder="VD: Đón tiếp đoàn nhà trai" />
      </div>
      <div>
        <label className="label" htmlFor="it-desc">Mô tả chi tiết</label>
        <textarea id="it-desc" className="input" rows={3} value={v.description ?? ""} onChange={(e) => setV({ ...v, description: e.target.value })} placeholder="Ai làm gì, chuẩn bị gì… (mỗi ý một dòng)" />
      </div>
      <div>
        <label className="label" htmlFor="it-person">Người phụ trách / phát biểu</label>
        <input id="it-person" className="input" value={v.person ?? ""} onChange={(e) => setV({ ...v, person: e.target.value })} placeholder="VD: Bác cả nhà trai, MC…" />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        {onDelete ? <button type="button" className="btn-danger !px-3 !py-1.5" onClick={onDelete}>Xoá bước</button> : <span />}
        <div className="flex gap-2">
          <button type="button" className="btn-ghost !px-3 !py-1.5" onClick={onCancel}>Huỷ</button>
          <button className="btn-primary !px-3 !py-1.5" disabled={pending || !v.title.trim()}>{pending ? "Đang lưu…" : isNew ? "Thêm bước" : "Lưu"}</button>
        </div>
      </div>
    </form>
  );
}

// ---------------- Dialog dịp ----------------

function Shell({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-ink/40 sm:items-center sm:p-4 print:hidden" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={title}
        className="max-h-[94dvh] w-full overflow-y-auto rounded-t-2xl bg-surface p-5 shadow-xl sm:max-w-lg sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-display text-xl font-semibold">{title}</h2>
          <button onClick={onClose} className="-mr-2 rounded-lg p-2 text-2xl leading-none text-muted hover:bg-paper" aria-label="Đóng">×</button>
        </div>
        {children}
      </div>
    </div>
  );
}

function EventFields({ phases, event }: { phases: Phase[]; event?: ScriptEvent }) {
  return (
    <>
      <div className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2">
        <div>
          <label className="label" htmlFor="ev-date">Ngày</label>
          <input id="ev-date" name="event_date" type="date" className="input" defaultValue={event?.event_date ?? ""} />
        </div>
        <div>
          <label className="label" htmlFor="ev-phase">Thuộc giai đoạn</label>
          <select id="ev-phase" name="phase_id" className="input" defaultValue={event?.phase_id ?? ""}>
            <option value="">— Không —</option>
            {phases.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </div>
      </div>
      <div>
        <label className="label" htmlFor="ev-loc">Địa điểm</label>
        <input id="ev-loc" name="location" className="input" defaultValue={event?.location ?? ""} placeholder="VD: Nhà gái, Nhà hàng…" />
      </div>
    </>
  );
}

function NewEventDialog({ phases, onClose, onCreated }: { phases: Phase[]; onClose: () => void; onCreated: (id: string) => void }) {
  const [state, action, pending] = useActionState(createEvent, undefined);
  const [tpl, setTpl] = useState(SCRIPT_TEMPLATES[0].key);
  const [name, setName] = useState(SCRIPT_TEMPLATES[0].name);
  useEffect(() => {
    if (state?.ok && state.createdId) onCreated(state.createdId);
  }, [state, onCreated]);
  const template = SCRIPT_TEMPLATES.find((t) => t.key === tpl);
  return (
    <Shell title="Tạo kịch bản cho dịp mới" onClose={onClose}>
      <form action={action} className="space-y-3">
        <div>
          <span className="label">Bắt đầu từ</span>
          <div className="grid grid-cols-2 gap-2">
            {[...SCRIPT_TEMPLATES.map((t) => [t.key, `Mẫu ${t.name}`] as const), ["", "Trống"] as const].map(([k, label]) => (
              <label key={k || "blank"} className="flex cursor-pointer items-center gap-2 rounded-xl border border-line px-3 py-2 text-sm has-[:checked]:border-rose has-[:checked]:bg-rose-soft">
                <input type="radio" name="template" value={k} checked={tpl === k} className="accent-rose"
                  onChange={() => {
                    setTpl(k);
                    const t = SCRIPT_TEMPLATES.find((x) => x.key === k);
                    if (t && (!name || SCRIPT_TEMPLATES.some((x) => x.name === name))) setName(t.name);
                  }} />
                {label}
              </label>
            ))}
          </div>
          {template && (
            <p className="mt-1 text-xs text-muted">
              {template.sections.length} phần, {template.sections.reduce((s, x) => s + x.steps.length, 0)} bước gợi ý — sửa thoải mái sau khi tạo.
            </p>
          )}
        </div>
        <div className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-[1fr_auto]">
          <div>
            <label className="label" htmlFor="ev-name">Tên dịp</label>
            <input id="ev-name" name="name" required className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="VD: Dạm ngõ, Lễ vu quy…" />
          </div>
          <div>
            <label className="label" htmlFor="ev-start">Giờ bắt đầu</label>
            <input id="ev-start" name="start_time" type="time" className="input" key={tpl} defaultValue={template?.start ?? "09:00"} />
          </div>
        </div>
        <EventFields phases={phases} />
        {state?.error && <p className="text-sm text-danger">{state.error}</p>}
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" className="btn-ghost" onClick={onClose}>Huỷ</button>
          <button className="btn-primary" disabled={pending}>{pending ? "Đang tạo…" : "Tạo kịch bản"}</button>
        </div>
      </form>
    </Shell>
  );
}

function EditEventDialog({ event, phases, onClose, onDeleted }: { event: ScriptEvent; phases: Phase[]; onClose: () => void; onDeleted: () => void }) {
  const [state, action, pending] = useActionState(updateEvent, undefined);
  const [deleting, startDelete] = useTransition();
  useEffect(() => {
    if (state?.ok) onClose();
  }, [state, onClose]);
  return (
    <Shell title="Sửa thông tin dịp" onClose={onClose}>
      <form action={action} className="space-y-3">
        <input type="hidden" name="id" value={event.id} />
        <div>
          <label className="label" htmlFor="ev-name2">Tên dịp</label>
          <input id="ev-name2" name="name" required className="input" defaultValue={event.name} />
        </div>
        <EventFields phases={phases} event={event} />
        <div>
          <label className="label" htmlFor="ev-notes">Ghi chú chung</label>
          <textarea id="ev-notes" name="notes" rows={3} className="input" defaultValue={event.notes ?? ""} placeholder="Trang phục, người cần có mặt, đồ cần mang…" />
        </div>
        {state?.error && <p className="text-sm text-danger">{state.error}</p>}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <button type="button" className="btn-danger" disabled={deleting}
            onClick={() => {
              if (!confirm(`Xoá toàn bộ kịch bản "${event.name}"? Không khôi phục được.`)) return;
              startDelete(async () => {
                const r = await deleteEvent(event.id);
                if (r?.error) alert(r.error);
                else onDeleted();
              });
            }}>
            Xoá dịp
          </button>
          <div className="flex gap-2">
            <button type="button" className="btn-ghost" onClick={onClose}>Huỷ</button>
            <button className="btn-primary" disabled={pending}>{pending ? "Đang lưu…" : "Lưu"}</button>
          </div>
        </div>
      </form>
    </Shell>
  );
}

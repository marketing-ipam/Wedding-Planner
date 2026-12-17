"use server";

import { revalidatePath } from "next/cache";
import { getContext } from "@/lib/data";
import { explainDbError } from "@/lib/seed";
import { SCRIPT_TEMPLATES } from "@/lib/script-templates";
import { addMinutes, isTime } from "@/lib/script-time";

export type ScriptResult = { error?: string; ok?: boolean; createdId?: string } | undefined;

const str = (v: FormDataEntryValue | null | undefined) => {
  const s = String(v ?? "").trim();
  return s || null;
};
const time = (v: FormDataEntryValue | string | null | undefined) => {
  const s = String(v ?? "").trim();
  return isTime(s) ? s : null;
};

function done(extra?: Partial<NonNullable<ScriptResult>>): ScriptResult {
  revalidatePath("/scripts");
  return { ok: true, ...extra };
}

// ---------- Dịp ----------

/** Tạo dịp mới, có thể từ mẫu (Dạm ngõ, Ăn hỏi, Lễ vu quy, Lễ thành hôn, Tiệc cưới) hoặc trống. */
export async function createEvent(_: ScriptResult, fd: FormData): Promise<ScriptResult> {
  const { supabase, wedding } = await getContext();
  const name = str(fd.get("name"));
  if (!name) return { error: "Vui lòng nhập tên dịp." };
  const tpl = SCRIPT_TEMPLATES.find((t) => t.key === fd.get("template"));
  const start = time(fd.get("start_time")) ?? tpl?.start ?? "09:00";

  const { data: last } = await supabase
    .from("events")
    .select("sort_order")
    .eq("wedding_id", wedding.id)
    .order("sort_order", { ascending: false })
    .limit(1)
    .maybeSingle();
  const { data: ev, error } = await supabase
    .from("events")
    .insert({
      wedding_id: wedding.id,
      name,
      phase_id: str(fd.get("phase_id")),
      event_date: str(fd.get("event_date")),
      location: str(fd.get("location")),
      sort_order: ((last?.sort_order as number | undefined) ?? -1) + 1,
    })
    .select("id")
    .single();
  if (error || !ev) return { error: explainDbError(error?.message ?? "Không tạo được dịp.") };
  const eventId = ev.id as string;

  const sections = tpl?.sections ?? [{ title: "Chương trình", steps: [] as [number, string, string][] }];
  let cursor = start;
  for (const [si, sec] of sections.entries()) {
    const { data: s, error: e2 } = await supabase
      .from("event_sections")
      .insert({ wedding_id: wedding.id, event_id: eventId, title: sec.title, sort_order: si })
      .select("id")
      .single();
    if (e2 || !s) return { error: explainDbError(e2?.message ?? "Không tạo được phần.") };
    if (sec.steps.length) {
      const rows = sec.steps.map(([min, title, description], i) => {
        const row = {
          wedding_id: wedding.id,
          event_id: eventId,
          section_id: s.id as string,
          start_time: cursor,
          end_time: addMinutes(cursor, min),
          title,
          description: description || null,
          sort_order: i,
        };
        cursor = row.end_time;
        return row;
      });
      const { error: e3 } = await supabase.from("event_items").insert(rows);
      if (e3) return { error: explainDbError(e3.message) };
    }
  }
  return done({ createdId: eventId });
}

export async function updateEvent(_: ScriptResult, fd: FormData): Promise<ScriptResult> {
  const { supabase } = await getContext();
  const id = str(fd.get("id"));
  const name = str(fd.get("name"));
  if (!id) return { error: "Thiếu dịp." };
  if (!name) return { error: "Vui lòng nhập tên dịp." };
  const { error } = await supabase
    .from("events")
    .update({
      name,
      phase_id: str(fd.get("phase_id")),
      event_date: str(fd.get("event_date")),
      location: str(fd.get("location")),
      notes: str(fd.get("notes")),
    })
    .eq("id", id);
  if (error) return { error: explainDbError(error.message) };
  return done();
}

export async function deleteEvent(id: string): Promise<ScriptResult> {
  const { supabase } = await getContext();
  const { error } = await supabase.from("events").delete().eq("id", id);
  if (error) return { error: explainDbError(error.message) };
  return done();
}

// ---------- Phần ----------

export async function addSection(eventId: string, title: string): Promise<ScriptResult> {
  const { supabase, wedding } = await getContext();
  const t = title.trim();
  if (!t) return { error: "Nhập tên phần." };
  const { data: last } = await supabase
    .from("event_sections")
    .select("sort_order")
    .eq("event_id", eventId)
    .order("sort_order", { ascending: false })
    .limit(1)
    .maybeSingle();
  const { error } = await supabase
    .from("event_sections")
    .insert({ wedding_id: wedding.id, event_id: eventId, title: t, sort_order: ((last?.sort_order as number | undefined) ?? -1) + 1 });
  if (error) return { error: explainDbError(error.message) };
  return done();
}

export async function renameSection(id: string, title: string): Promise<ScriptResult> {
  const { supabase } = await getContext();
  if (!title.trim()) return { error: "Tên phần không được để trống." };
  const { error } = await supabase.from("event_sections").update({ title: title.trim() }).eq("id", id);
  if (error) return { error: explainDbError(error.message) };
  return done();
}

export async function deleteSection(id: string): Promise<ScriptResult> {
  const { supabase } = await getContext();
  const { error } = await supabase.from("event_sections").delete().eq("id", id);
  if (error) return { error: explainDbError(error.message) };
  return done();
}

export async function moveSection(eventId: string, orderedIds: string[]): Promise<ScriptResult> {
  const { supabase } = await getContext();
  const rs = await Promise.all(orderedIds.map((id, i) => supabase.from("event_sections").update({ sort_order: i }).eq("id", id).eq("event_id", eventId)));
  const err = rs.find((r) => r.error)?.error;
  if (err) return { error: explainDbError(err.message) };
  return done();
}

// ---------- Bước ----------

export interface ItemInput {
  title: string;
  start_time: string | null;
  end_time: string | null;
  description: string | null;
  person: string | null;
}

function cleanItem(v: ItemInput) {
  return {
    title: v.title.trim(),
    start_time: time(v.start_time),
    end_time: time(v.end_time),
    description: v.description?.trim() || null,
    person: v.person?.trim() || null,
  };
}

export async function addItem(sectionId: string, input: ItemInput): Promise<ScriptResult> {
  const { supabase, wedding } = await getContext();
  const row = cleanItem(input);
  if (!row.title) return { error: "Nhập tiêu đề bước." };
  const [{ data: sec }, { data: last }] = await Promise.all([
    supabase.from("event_sections").select("event_id").eq("id", sectionId).maybeSingle(),
    supabase.from("event_items").select("sort_order").eq("section_id", sectionId).order("sort_order", { ascending: false }).limit(1).maybeSingle(),
  ]);
  if (!sec) return { error: "Không tìm thấy phần." };
  const { error } = await supabase.from("event_items").insert({
    ...row,
    wedding_id: wedding.id,
    event_id: sec.event_id,
    section_id: sectionId,
    sort_order: ((last?.sort_order as number | undefined) ?? -1) + 1,
  });
  if (error) return { error: explainDbError(error.message) };
  return done();
}

export async function updateItem(id: string, input: ItemInput): Promise<ScriptResult> {
  const { supabase } = await getContext();
  const row = cleanItem(input);
  if (!row.title) return { error: "Tiêu đề không được để trống." };
  const { error } = await supabase.from("event_items").update(row).eq("id", id);
  if (error) return { error: explainDbError(error.message) };
  return done();
}

export async function deleteItem(id: string): Promise<ScriptResult> {
  const { supabase } = await getContext();
  const { error } = await supabase.from("event_items").delete().eq("id", id);
  if (error) return { error: explainDbError(error.message) };
  return done();
}

/** Kéo thả: thứ tự mới của các bước trong một phần (có thể vừa chuyển từ phần khác của cùng dịp). */
export async function reorderItems(sectionId: string, orderedIds: string[]): Promise<ScriptResult> {
  const { supabase } = await getContext();
  const rs = await Promise.all(
    orderedIds.map((id, i) => supabase.from("event_items").update({ section_id: sectionId, sort_order: i }).eq("id", id)),
  );
  const err = rs.find((r) => r.error)?.error;
  if (err) return { error: explainDbError(err.message) };
  return done();
}

/** Ghi giờ mới cho nhiều bước (dùng khi "Nối giờ" tự tính). */
export async function setItemTimes(updates: { id: string; start_time: string; end_time: string }[]): Promise<ScriptResult> {
  const { supabase } = await getContext();
  const rs = await Promise.all(
    updates
      .filter((u) => isTime(u.start_time) && isTime(u.end_time))
      .map((u) => supabase.from("event_items").update({ start_time: u.start_time, end_time: u.end_time }).eq("id", u.id)),
  );
  const err = rs.find((r) => r.error)?.error;
  if (err) return { error: explainDbError(err.message) };
  return done();
}

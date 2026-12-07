"use server";

import { revalidatePath } from "next/cache";
import { getContext } from "@/lib/data";
import { parseMoney } from "@/lib/format";
import { explainDbError, seedTemplate } from "@/lib/seed";
import { ASSIGNEE_LABELS, CATEGORY_LABELS, PAID_BY_ORDER, PAYER_LABELS, STATUS_LABELS } from "@/lib/types";
import type { Status } from "@/lib/types";

export type ActionResult = { error?: string; ok?: boolean; createdId?: string } | undefined;

const pick = <T extends string>(v: FormDataEntryValue | null, allowed: Record<T, string>, fallback: T): T =>
  v && String(v) in allowed ? (String(v) as T) : fallback;

const str = (v: FormDataEntryValue | null) => {
  const s = String(v ?? "").trim();
  return s || null;
};

function done() {
  revalidatePath("/", "layout");
  return { ok: true };
}

// ---------- Tasks ----------

export async function saveTask(_: ActionResult, fd: FormData): Promise<ActionResult> {
  const { supabase, wedding } = await getContext();
  const title = str(fd.get("title"));
  const phaseId = str(fd.get("phase_id"));
  if (!title) return { error: "Vui lòng nhập tên công việc." };
  if (!phaseId) return { error: "Vui lòng chọn giai đoạn." };

  const row = {
    wedding_id: wedding.id,
    phase_id: phaseId,
    title,
    notes: str(fd.get("notes")),
    vendor: str(fd.get("vendor")),
    due_date: str(fd.get("due_date")),
    category: pick(fd.get("category"), CATEGORY_LABELS, "other"),
    assignee: pick(fd.get("assignee"), ASSIGNEE_LABELS, "both"),
    status: pick(fd.get("status"), STATUS_LABELS, "todo"),
    payer: pick(fd.get("payer"), PAYER_LABELS, "chung"),
    estimated_cost: parseMoney(fd.get("estimated_cost")),
    actual_cost: parseMoney(fd.get("actual_cost")),
    // paid_amount được tính tự động từ bảng payments
  };

  const id = str(fd.get("id"));
  if (id) {
    const { error } = await supabase.from("tasks").update(row).eq("id", id);
    if (error) return { error: error.message };
    return done();
  }
  // Việc mới nằm cuối giai đoạn
  const { data: last } = await supabase
    .from("tasks")
    .select("sort_order")
    .eq("phase_id", phaseId)
    .order("sort_order", { ascending: false })
    .limit(1)
    .maybeSingle();
  const { data, error } = await supabase
    .from("tasks")
    .insert({ ...row, sort_order: ((last?.sort_order as number | undefined) ?? -1) + 1 })
    .select("id")
    .single();
  if (error || !data) return { error: error?.message ?? "Không lưu được công việc." };
  return { ...done(), createdId: data.id as string };
}

export async function setTaskStatus(id: string, status: Status): Promise<ActionResult> {
  if (!(status in STATUS_LABELS)) return { error: "Trạng thái không hợp lệ." };
  const { supabase } = await getContext();
  const { error } = await supabase.from("tasks").update({ status }).eq("id", id);
  if (error) return { error: explainDbError(error.message) };
  return done();
}

export async function deleteTask(id: string): Promise<ActionResult> {
  const { supabase } = await getContext();
  // Xoá file ảnh trước (bản ghi attachments sẽ tự xoá theo task)
  const { data: files } = await supabase.from("attachments").select("storage_path").eq("task_id", id);
  if (files?.length) await supabase.storage.from(BUCKET).remove(files.map((f) => f.storage_path as string));
  const { error } = await supabase.from("tasks").delete().eq("id", id);
  if (error) return { error: error.message };
  return done();
}

// ---------- Subtasks (hạng mục con) ----------

export async function addSubtask(taskId: string, title: string, dueDate: string | null): Promise<ActionResult> {
  const { supabase, wedding } = await getContext();
  const t = title.trim();
  if (!t) return { error: "Nhập tên hạng mục con." };
  const { data: last } = await supabase
    .from("subtasks")
    .select("sort_order")
    .eq("task_id", taskId)
    .order("sort_order", { ascending: false })
    .limit(1)
    .maybeSingle();
  const { error } = await supabase.from("subtasks").insert({
    wedding_id: wedding.id,
    task_id: taskId,
    title: t,
    due_date: dueDate || null,
    sort_order: ((last?.sort_order as number | undefined) ?? -1) + 1,
  });
  if (error) return { error: explainDbError(error.message) };
  return done();
}

export async function updateSubtask(
  id: string,
  patch: { title?: string; due_date?: string | null; status?: Status },
): Promise<ActionResult> {
  const { supabase } = await getContext();
  const row: Record<string, unknown> = {};
  if (patch.title !== undefined) {
    if (!patch.title.trim()) return { error: "Tên hạng mục con không được để trống." };
    row.title = patch.title.trim();
  }
  if (patch.due_date !== undefined) row.due_date = patch.due_date || null;
  if (patch.status !== undefined) {
    if (!(patch.status in STATUS_LABELS)) return { error: "Trạng thái không hợp lệ." };
    row.status = patch.status;
  }
  const { error } = await supabase.from("subtasks").update(row).eq("id", id);
  if (error) return { error: explainDbError(error.message) };
  return done();
}

export async function deleteSubtask(id: string): Promise<ActionResult> {
  const { supabase } = await getContext();
  const { error } = await supabase.from("subtasks").delete().eq("id", id);
  if (error) return { error: explainDbError(error.message) };
  return done();
}

// ---------- Payments ----------

export async function addPayment(_: ActionResult, fd: FormData): Promise<ActionResult> {
  const { supabase, wedding } = await getContext();
  const taskId = str(fd.get("task_id"));
  const amount = parseMoney(fd.get("amount"));
  const paidBy = str(fd.get("paid_by"));
  if (!taskId) return { error: "Thiếu công việc." };
  if (amount <= 0) return { error: "Nhập số tiền đã trả." };
  if (!paidBy || !(PAID_BY_ORDER as string[]).includes(paidBy)) return { error: "Chọn người thanh toán." };
  const { error } = await supabase.from("payments").insert({
    wedding_id: wedding.id,
    task_id: taskId,
    amount,
    paid_by: paidBy,
    paid_at: str(fd.get("paid_at")) ?? new Date().toISOString().slice(0, 10),
    note: str(fd.get("note")),
  });
  if (error) return { error: error.message };
  return done();
}

export async function deletePayment(id: string): Promise<ActionResult> {
  const { supabase } = await getContext();
  const { error } = await supabase.from("payments").delete().eq("id", id);
  if (error) return { error: error.message };
  return done();
}

// ---------- Attachments ----------

const BUCKET = "attachments";
const MAX_BYTES = 10 * 1024 * 1024;
const EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

export async function uploadAttachment(fd: FormData): Promise<ActionResult> {
  const { supabase, wedding } = await getContext();
  const taskId = str(fd.get("task_id"));
  const kind = fd.get("kind") === "invoice" ? "invoice" : "result";
  const file = fd.get("file");
  if (!taskId || !(file instanceof File)) return { error: "Thiếu file ảnh." };
  const ext = EXT[file.type];
  if (!ext) return { error: "Chỉ hỗ trợ ảnh JPG, PNG hoặc WebP." };
  if (file.size > MAX_BYTES) return { error: "Ảnh lớn hơn 10MB." };

  const { data: task } = await supabase.from("tasks").select("id").eq("id", taskId).maybeSingle();
  if (!task) return { error: "Không tìm thấy công việc." };

  const path = `${wedding.id}/${taskId}/${crypto.randomUUID()}.${ext}`;
  const { error: upErr } = await supabase.storage.from(BUCKET).upload(path, file, { contentType: file.type });
  if (upErr) return { error: upErr.message };

  const { error } = await supabase.from("attachments").insert({
    wedding_id: wedding.id,
    task_id: taskId,
    kind,
    storage_path: path,
    file_name: str(fd.get("file_name")) ?? file.name,
    size_bytes: file.size,
  });
  if (error) {
    await supabase.storage.from(BUCKET).remove([path]);
    return { error: error.message };
  }
  return done();
}

export async function deleteAttachment(id: string): Promise<ActionResult> {
  const { supabase } = await getContext();
  const { data: a } = await supabase.from("attachments").select("storage_path").eq("id", id).maybeSingle();
  if (!a) return { error: "Ảnh không còn tồn tại." };
  await supabase.storage.from(BUCKET).remove([a.storage_path as string]);
  const { error } = await supabase.from("attachments").delete().eq("id", id);
  if (error) return { error: error.message };
  return done();
}

/** URL xem ảnh (hết hạn sau 1 giờ) cho các ảnh của một công việc. */
export async function getAttachmentUrls(taskId: string): Promise<Record<string, string>> {
  const { supabase } = await getContext();
  const { data: rows } = await supabase.from("attachments").select("id, storage_path").eq("task_id", taskId);
  if (!rows?.length) return {};
  const { data } = await supabase.storage.from(BUCKET).createSignedUrls(
    rows.map((r) => r.storage_path as string),
    3600,
  );
  const byPath = new Map((data ?? []).map((d) => [d.path, d.signedUrl]));
  return Object.fromEntries(rows.map((r) => [r.id as string, byPath.get(r.storage_path as string) ?? ""]));
}

// ---------- Phases ----------

export async function savePhase(_: ActionResult, fd: FormData): Promise<ActionResult> {
  const { supabase, wedding } = await getContext();
  const name = str(fd.get("name"));
  if (!name) return { error: "Vui lòng nhập tên giai đoạn." };
  const id = str(fd.get("id"));
  const target_date = str(fd.get("target_date"));

  if (id) {
    const { error } = await supabase.from("phases").update({ name, target_date }).eq("id", id);
    if (error) return { error: error.message };
  } else {
    const { data: last } = await supabase
      .from("phases")
      .select("sort_order")
      .eq("wedding_id", wedding.id)
      .order("sort_order", { ascending: false })
      .limit(1)
      .maybeSingle();
    const { error } = await supabase
      .from("phases")
      .insert({ wedding_id: wedding.id, name, target_date, sort_order: (last?.sort_order ?? -1) + 1 });
    if (error) return { error: error.message };
  }
  return done();
}

/** Tạo giai đoạn + việc mẫu cho sổ chưa có giai đoạn nào. */
export async function seedPhases(): Promise<ActionResult> {
  const { supabase, wedding } = await getContext();
  const { count } = await supabase.from("phases").select("id", { count: "exact", head: true }).eq("wedding_id", wedding.id);
  if (count) return { error: "Sổ cưới đã có giai đoạn." };
  const err = await seedTemplate(supabase, wedding.id);
  if (err) return { error: explainDbError(err) };
  return done();
}

export async function movePhase(id: string, direction: -1 | 1): Promise<ActionResult> {
  const { supabase, wedding } = await getContext();
  const { data: phases } = await supabase
    .from("phases")
    .select("id, sort_order")
    .eq("wedding_id", wedding.id)
    .order("sort_order");
  if (!phases) return { error: "Không tải được giai đoạn." };
  const i = phases.findIndex((p) => p.id === id);
  const j = i + direction;
  if (i < 0 || j < 0 || j >= phases.length) return { ok: true };
  [phases[i], phases[j]] = [phases[j], phases[i]];
  await Promise.all(phases.map((p, idx) => supabase.from("phases").update({ sort_order: idx }).eq("id", p.id)));
  return done();
}

export async function deletePhase(id: string): Promise<ActionResult> {
  const { supabase } = await getContext();
  const { count } = await supabase.from("tasks").select("id", { count: "exact", head: true }).eq("phase_id", id);
  if (count) return { error: `Giai đoạn còn ${count} công việc. Hãy chuyển hoặc xoá các việc trước.` };
  const { error } = await supabase.from("phases").delete().eq("id", id);
  if (error) return { error: error.message };
  return done();
}

// ---------- Wedding & profile ----------

export async function updateWedding(_: ActionResult, fd: FormData): Promise<ActionResult> {
  const { supabase, wedding, me } = await getContext();
  const { error } = await supabase
    .from("weddings")
    .update({
      name: str(fd.get("name")) ?? wedding.name,
      wedding_date: str(fd.get("wedding_date")),
      total_budget: parseMoney(fd.get("total_budget")),
    })
    .eq("id", wedding.id);
  if (error) return { error: error.message };

  const displayName = str(fd.get("display_name"));
  if (displayName && displayName !== me.display_name) {
    const { error: e2 } = await supabase
      .from("members")
      .update({ display_name: displayName })
      .eq("wedding_id", wedding.id)
      .eq("user_id", me.user_id);
    if (e2) return { error: e2.message };
  }
  return done();
}

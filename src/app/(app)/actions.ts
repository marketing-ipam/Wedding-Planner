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

// ---------- Tasks (công việc lớn: tên, người thực hiện, hạn chót) ----------

export async function saveTask(_: ActionResult, fd: FormData): Promise<ActionResult> {
  const { supabase, wedding } = await getContext();
  const title = str(fd.get("title"));
  if (!title) return { error: "Vui lòng nhập tên công việc." };
  const row = {
    title,
    assignee: pick(fd.get("assignee"), ASSIGNEE_LABELS, "both"),
    due_date: str(fd.get("due_date")),
  };

  const id = str(fd.get("id"));
  if (id) {
    const { error } = await supabase.from("tasks").update(row).eq("id", id);
    if (error) return { error: explainDbError(error.message) };
    return done();
  }
  const phaseId = str(fd.get("phase_id"));
  if (!phaseId) return { error: "Vui lòng chọn giai đoạn." };
  const { data: last } = await supabase
    .from("tasks")
    .select("sort_order")
    .eq("phase_id", phaseId)
    .order("sort_order", { ascending: false })
    .limit(1)
    .maybeSingle();
  const { data, error } = await supabase
    .from("tasks")
    .insert({ ...row, wedding_id: wedding.id, phase_id: phaseId, sort_order: ((last?.sort_order as number | undefined) ?? -1) + 1 })
    .select("id")
    .single();
  if (error || !data) return { error: explainDbError(error?.message ?? "Không lưu được công việc.") };
  return { ...done(), createdId: data.id as string };
}

/** Chỉ dùng cho công việc chưa có việc con (có việc con thì trạng thái tự tính). */
export async function setTaskStatus(id: string, status: Status): Promise<ActionResult> {
  if (!(status in STATUS_LABELS)) return { error: "Trạng thái không hợp lệ." };
  const { supabase } = await getContext();
  const { error } = await supabase.from("tasks").update({ status }).eq("id", id);
  if (error) return { error: explainDbError(error.message) };
  return done();
}

export async function deleteTask(id: string): Promise<ActionResult> {
  const { supabase } = await getContext();
  // Xoá file ảnh trước (bản ghi attachments / subtasks / payments tự xoá theo task)
  const { data: files } = await supabase.from("attachments").select("storage_path").eq("task_id", id);
  if (files?.length) await supabase.storage.from(BUCKET).remove(files.map((f) => f.storage_path as string));
  const { error } = await supabase.from("tasks").delete().eq("id", id);
  if (error) return { error: explainDbError(error.message) };
  return done();
}

/** Kéo thả: thứ tự mới của các công việc trong một giai đoạn (có thể vừa chuyển từ giai đoạn khác sang). */
export async function reorderTasks(phaseId: string, orderedIds: string[]): Promise<ActionResult> {
  const { supabase } = await getContext();
  const results = await Promise.all(
    orderedIds.map((id, i) => supabase.from("tasks").update({ phase_id: phaseId, sort_order: i }).eq("id", id)),
  );
  const err = results.find((r) => r.error)?.error;
  if (err) return { error: explainDbError(err.message) };
  return done();
}

// ---------- Subtasks (việc con: toàn bộ thông tin chi tiết) ----------

export async function addSubtask(taskId: string, title: string, dueDate: string | null): Promise<ActionResult> {
  const { supabase, wedding } = await getContext();
  const t = title.trim();
  if (!t) return { error: "Nhập tên việc con." };
  const [{ data: last }, { data: parent }] = await Promise.all([
    supabase.from("subtasks").select("sort_order").eq("task_id", taskId).order("sort_order", { ascending: false }).limit(1).maybeSingle(),
    supabase.from("tasks").select("category, assignee, payer").eq("id", taskId).maybeSingle(),
  ]);
  const { data, error } = await supabase
    .from("subtasks")
    .insert({
      wedding_id: wedding.id,
      task_id: taskId,
      title: t,
      due_date: dueDate || null,
      sort_order: ((last?.sort_order as number | undefined) ?? -1) + 1,
      // thừa hưởng từ công việc lớn, sửa được sau
      category: (parent?.category as string | undefined) ?? "other",
      assignee: (parent?.assignee as string | undefined) ?? "both",
      payer: (parent?.payer as string | undefined) ?? "chung",
    })
    .select("id")
    .single();
  if (error || !data) return { error: explainDbError(error?.message ?? "Không thêm được việc con.") };
  return { ...done(), createdId: data.id as string };
}

/** Lưu toàn bộ thông tin chi tiết của việc con (form trong dialog). */
export async function saveSubtask(_: ActionResult, fd: FormData): Promise<ActionResult> {
  const { supabase } = await getContext();
  const id = str(fd.get("id"));
  const title = str(fd.get("title"));
  if (!id) return { error: "Thiếu việc con." };
  if (!title) return { error: "Vui lòng nhập tên việc con." };
  const { error } = await supabase
    .from("subtasks")
    .update({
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
    })
    .eq("id", id);
  if (error) return { error: explainDbError(error.message) };
  return done();
}

/** Sửa nhanh ngay trên danh sách: tên, hạn chót, trạng thái. */
export async function updateSubtask(
  id: string,
  patch: { title?: string; due_date?: string | null; status?: Status },
): Promise<ActionResult> {
  const { supabase } = await getContext();
  const row: Record<string, unknown> = {};
  if (patch.title !== undefined) {
    if (!patch.title.trim()) return { error: "Tên việc con không được để trống." };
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
  const { data: files } = await supabase.from("attachments").select("storage_path").eq("subtask_id", id);
  if (files?.length) await supabase.storage.from(BUCKET).remove(files.map((f) => f.storage_path as string));
  const { error } = await supabase.from("subtasks").delete().eq("id", id);
  if (error) return { error: explainDbError(error.message) };
  return done();
}

/**
 * Kéo thả: thứ tự mới của các việc con trong một công việc lớn. Việc con vừa được kéo từ công việc
 * khác sang thì chuyển luôn các thanh toán và ảnh của nó.
 */
export async function reorderSubtasks(taskId: string, orderedIds: string[]): Promise<ActionResult> {
  const { supabase } = await getContext();
  const { data: current } = await supabase.from("subtasks").select("id, task_id").in("id", orderedIds);
  const moved = (current ?? []).filter((s) => s.task_id !== taskId).map((s) => s.id as string);
  const results = await Promise.all(
    orderedIds.map((id, i) => supabase.from("subtasks").update({ task_id: taskId, sort_order: i }).eq("id", id)),
  );
  let err = results.find((r) => r.error)?.error;
  if (!err && moved.length) {
    const r2 = await Promise.all([
      supabase.from("payments").update({ task_id: taskId }).in("subtask_id", moved),
      supabase.from("attachments").update({ task_id: taskId }).in("subtask_id", moved),
    ]);
    err = r2.find((r) => r.error)?.error;
  }
  if (err) return { error: explainDbError(err.message) };
  return done();
}

// ---------- Payments (gắn với việc con) ----------

export async function addPayment(_: ActionResult, fd: FormData): Promise<ActionResult> {
  const { supabase, wedding } = await getContext();
  const subtaskId = str(fd.get("subtask_id"));
  const amount = parseMoney(fd.get("amount"));
  const paidBy = str(fd.get("paid_by"));
  if (!subtaskId) return { error: "Thiếu việc con." };
  if (amount <= 0) return { error: "Nhập số tiền đã trả." };
  if (!paidBy || !(PAID_BY_ORDER as string[]).includes(paidBy)) return { error: "Chọn người thanh toán." };
  const { data: sub } = await supabase.from("subtasks").select("task_id").eq("id", subtaskId).maybeSingle();
  if (!sub) return { error: "Không tìm thấy việc con." };
  const { error } = await supabase.from("payments").insert({
    wedding_id: wedding.id,
    task_id: sub.task_id,
    subtask_id: subtaskId,
    amount,
    paid_by: paidBy,
    paid_at: str(fd.get("paid_at")) ?? new Date().toISOString().slice(0, 10),
    note: str(fd.get("note")),
  });
  if (error) return { error: explainDbError(error.message) };
  return done();
}

export async function deletePayment(id: string): Promise<ActionResult> {
  const { supabase } = await getContext();
  const { error } = await supabase.from("payments").delete().eq("id", id);
  if (error) return { error: explainDbError(error.message) };
  return done();
}

// ---------- Attachments (gắn với việc con) ----------

const BUCKET = "attachments";
const MAX_BYTES = 10 * 1024 * 1024;
const EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

export async function uploadAttachment(fd: FormData): Promise<ActionResult> {
  const { supabase, wedding } = await getContext();
  const subtaskId = str(fd.get("subtask_id"));
  const kind = fd.get("kind") === "invoice" ? "invoice" : "result";
  const file = fd.get("file");
  if (!subtaskId || !(file instanceof File)) return { error: "Thiếu file ảnh." };
  const ext = EXT[file.type];
  if (!ext) return { error: "Chỉ hỗ trợ ảnh JPG, PNG hoặc WebP." };
  if (file.size > MAX_BYTES) return { error: "Ảnh lớn hơn 10MB." };

  const { data: sub } = await supabase.from("subtasks").select("task_id").eq("id", subtaskId).maybeSingle();
  if (!sub) return { error: "Không tìm thấy việc con." };
  const taskId = sub.task_id as string;

  const path = `${wedding.id}/${taskId}/${crypto.randomUUID()}.${ext}`;
  const { error: upErr } = await supabase.storage.from(BUCKET).upload(path, file, { contentType: file.type });
  if (upErr) return { error: upErr.message };

  const { error } = await supabase.from("attachments").insert({
    wedding_id: wedding.id,
    task_id: taskId,
    subtask_id: subtaskId,
    kind,
    storage_path: path,
    file_name: str(fd.get("file_name")) ?? file.name,
    size_bytes: file.size,
  });
  if (error) {
    await supabase.storage.from(BUCKET).remove([path]);
    return { error: explainDbError(error.message) };
  }
  return done();
}

export async function deleteAttachment(id: string): Promise<ActionResult> {
  const { supabase } = await getContext();
  const { data: a } = await supabase.from("attachments").select("storage_path").eq("id", id).maybeSingle();
  if (!a) return { error: "Ảnh không còn tồn tại." };
  await supabase.storage.from(BUCKET).remove([a.storage_path as string]);
  const { error } = await supabase.from("attachments").delete().eq("id", id);
  if (error) return { error: explainDbError(error.message) };
  return done();
}

/** URL xem ảnh (hết hạn sau 1 giờ) cho các ảnh của một việc con. */
export async function getAttachmentUrls(subtaskId: string): Promise<Record<string, string>> {
  const { supabase } = await getContext();
  const { data: rows } = await supabase.from("attachments").select("id, storage_path").eq("subtask_id", subtaskId);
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

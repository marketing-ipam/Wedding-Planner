import { redirect } from "next/navigation";
import { cache } from "react";
import { createClient, DEMO_MODE } from "./supabase/server";
import { explainDbError } from "./seed";
import { applyDerivedStatus } from "./status";
import type { Attachment, Member, Payment, Phase, ScriptEvent, ScriptItem, ScriptSection, Subtask, Task, Wedding } from "./types";

type Client = Awaited<ReturnType<typeof createClient>>;

interface Bundle {
  me: Member;
  wedding: Wedding;
  members: Member[];
  phases: Phase[];
  tasks: Task[];
  payments: Payment[];
  attachments: Attachment[];
  subtasks: Subtask[];
}

/**
 * ID người dùng đang đăng nhập.
 * getClaims() kiểm tra chữ ký JWT ngay trên server (project dùng khoá bất đối xứng),
 * không phải gọi sang Supabase như getUser() — tiết kiệm một lượt mạng mỗi trang.
 */
async function currentUserId(supabase: Client): Promise<string | null> {
  if (DEMO_MODE) {
    const { data } = await supabase.auth.getUser();
    return data.user?.id ?? null;
  }
  const { data, error } = await supabase.auth.getClaims();
  if (error || !data?.claims?.sub) return null;
  return data.claims.sub;
}

const byOrder = <T extends { sort_order: number; created_at?: string }>(a: T, b: T) =>
  a.sort_order - b.sort_order || (a.created_at ?? "").localeCompare(b.created_at ?? "");

/** Toàn bộ dữ liệu của đám cưới trong MỘT truy vấn (PostgREST nhúng bảng liên quan). RLS vẫn áp dụng cho từng bảng. */
const loadBundle = cache(async (): Promise<{ supabase: Client; uid: string; bundle: Bundle }> => {
  const supabase = await createClient();
  const uid = await currentUserId(supabase);
  if (!uid) redirect("/login");

  if (DEMO_MODE) return { supabase, uid, bundle: await loadBundleDemo(supabase, uid) };

  const { data, error } = await supabase
    .from("members")
    .select("*, wedding:weddings(*, members(*), phases(*), tasks(*), payments(*), attachments(*), subtasks(*))")
    .eq("user_id", uid)
    .maybeSingle();
  if (error) throw new Error(explainDbError(error.message));
  if (!data) redirect("/onboarding");

  const { wedding: w, ...me } = data as Member & {
    wedding: (Wedding & { members: Member[]; phases: Phase[]; tasks: Task[]; payments: Payment[]; attachments: Attachment[]; subtasks: Subtask[] }) | null;
  };
  if (!w) throw new Error(explainDbError("Không tải được thông tin đám cưới."));
  const { members, phases, tasks, payments, attachments, subtasks, ...wedding } = w;

  return {
    supabase,
    uid,
    bundle: {
      me,
      wedding,
      members: members ?? [],
      phases: (phases ?? []).sort(byOrder),
      tasks: applyDerivedStatus((tasks ?? []).sort(byOrder), subtasks ?? []),
      payments: (payments ?? []).sort((a, b) => a.paid_at.localeCompare(b.paid_at) || a.created_at.localeCompare(b.created_at)),
      attachments: (attachments ?? []).sort((a, b) => a.created_at.localeCompare(b.created_at)),
      subtasks: (subtasks ?? []).sort(byOrder),
    },
  };
});

/** Chế độ demo: backend giả không hỗ trợ nhúng bảng nên tải từng bảng. */
async function loadBundleDemo(supabase: Client, uid: string): Promise<Bundle> {
  const { data: me } = await supabase.from("members").select("*").eq("user_id", uid).maybeSingle<Member>();
  if (!me) redirect("/onboarding");
  const w = me.wedding_id;
  const [{ data: wedding }, { data: members }, { data: phases }, { data: tasks }, { data: payments }, { data: attachments }, { data: subtasks }] =
    await Promise.all([
      supabase.from("weddings").select("*").eq("id", w).single<Wedding>(),
      supabase.from("members").select("*").eq("wedding_id", w).returns<Member[]>(),
      supabase.from("phases").select("*").eq("wedding_id", w).order("sort_order").returns<Phase[]>(),
      supabase.from("tasks").select("*").eq("wedding_id", w).order("sort_order").order("created_at").returns<Task[]>(),
      supabase.from("payments").select("*").eq("wedding_id", w).order("paid_at").order("created_at").returns<Payment[]>(),
      supabase.from("attachments").select("*").eq("wedding_id", w).order("created_at").returns<Attachment[]>(),
      supabase.from("subtasks").select("*").eq("wedding_id", w).order("sort_order").order("created_at").returns<Subtask[]>(),
    ]);
  if (!wedding) throw new Error("Không tải được thông tin đám cưới.");
  return {
    me,
    wedding,
    members: members ?? [],
    phases: phases ?? [],
    tasks: applyDerivedStatus(tasks ?? [], subtasks ?? []),
    payments: payments ?? [],
    attachments: attachments ?? [],
    subtasks: subtasks ?? [],
  };
}

/** Người dùng hiện tại + đám cưới của họ. Chuyển hướng nếu chưa đăng nhập / chưa có đám cưới. */
export const getContext = cache(async () => {
  const { supabase, uid, bundle } = await loadBundle();
  return { supabase, user: { id: uid }, me: bundle.me, wedding: bundle.wedding, members: bundle.members };
});

/** Giai đoạn, công việc, thanh toán và danh sách ảnh (không kèm URL) của đám cưới. */
export const getPhasesAndTasks = cache(async (weddingId: string) => {
  void weddingId; // dữ liệu đã được tải cùng getContext
  const { bundle } = await loadBundle();
  return { phases: bundle.phases, tasks: bundle.tasks, payments: bundle.payments, attachments: bundle.attachments, subtasks: bundle.subtasks };
});

/** Kịch bản chương trình: các dịp, phần và bước (chỉ tải ở trang Kịch bản). */
export const getScripts = cache(async () => {
  const { supabase, wedding } = await getContext();
  const sortBy = <T extends { sort_order: number; created_at: string }>(a: T, b: T) =>
    a.sort_order - b.sort_order || a.created_at.localeCompare(b.created_at);
  if (DEMO_MODE) {
    const [{ data: events }, { data: sections }, { data: items }] = await Promise.all([
      supabase.from("events").select("*").eq("wedding_id", wedding.id).returns<ScriptEvent[]>(),
      supabase.from("event_sections").select("*").eq("wedding_id", wedding.id).returns<ScriptSection[]>(),
      supabase.from("event_items").select("*").eq("wedding_id", wedding.id).returns<ScriptItem[]>(),
    ]);
    return { events: (events ?? []).sort(sortBy), sections: (sections ?? []).sort(sortBy), items: (items ?? []).sort(sortBy) };
  }
  const { data, error } = await supabase
    .from("events")
    .select("*, event_sections(*), event_items(*)")
    .eq("wedding_id", wedding.id);
  if (error) throw new Error(explainDbError(error.message));
  const rows = (data ?? []) as (ScriptEvent & { event_sections: ScriptSection[]; event_items: ScriptItem[] })[];
  return {
    events: rows
      .map((r) => {
        const e: Partial<typeof r> = { ...r };
        delete e.event_sections;
        delete e.event_items;
        return e as ScriptEvent;
      })
      .sort(sortBy),
    sections: rows.flatMap((r) => r.event_sections ?? []).sort(sortBy),
    items: rows.flatMap((r) => r.event_items ?? []).sort(sortBy),
  };
});

import { redirect } from "next/navigation";
import { cache } from "react";
import { createClient } from "./supabase/server";
import { explainDbError } from "./seed";
import type { Attachment, Member, Payment, Phase, Task, Wedding } from "./types";

/** Người dùng hiện tại + đám cưới của họ. Chuyển hướng nếu chưa đăng nhập / chưa có đám cưới. */
export const getContext = cache(async () => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: me, error: meErr } = await supabase.from("members").select("*").eq("user_id", user.id).maybeSingle<Member>();
  if (meErr) throw new Error(explainDbError(meErr.message));
  if (!me) redirect("/onboarding");

  const [{ data: wedding, error: wErr }, { data: members }] = await Promise.all([
    supabase.from("weddings").select("*").eq("id", me.wedding_id).single<Wedding>(),
    supabase.from("members").select("*").eq("wedding_id", me.wedding_id).returns<Member[]>(),
  ]);
  if (wErr || !wedding) throw new Error(explainDbError(wErr?.message ?? "Không tải được thông tin đám cưới."));

  return { supabase, user, me, wedding, members: members ?? [] };
});

/** Giai đoạn, công việc, thanh toán và danh sách ảnh (không kèm URL) của đám cưới. */
export const getPhasesAndTasks = cache(async (weddingId: string) => {
  const { supabase } = await getContext();
  const [{ data: phases }, { data: tasks }, { data: payments }, { data: attachments }] = await Promise.all([
    supabase.from("phases").select("*").eq("wedding_id", weddingId).order("sort_order").returns<Phase[]>(),
    supabase
      .from("tasks")
      .select("*")
      .eq("wedding_id", weddingId)
      .order("sort_order")
      .order("created_at")
      .returns<Task[]>(),
    supabase.from("payments").select("*").eq("wedding_id", weddingId).order("paid_at").order("created_at").returns<Payment[]>(),
    supabase.from("attachments").select("*").eq("wedding_id", weddingId).order("created_at").returns<Attachment[]>(),
  ]);
  return { phases: phases ?? [], tasks: tasks ?? [], payments: payments ?? [], attachments: attachments ?? [] };
});

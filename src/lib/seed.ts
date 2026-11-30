import type { createClient } from "./supabase/server";
import { WEDDING_TEMPLATE } from "./templates";

type Client = Awaited<ReturnType<typeof createClient>>;

/** Tạo các giai đoạn + việc mẫu theo nghi lễ Việt Nam. Trả về thông báo lỗi, hoặc null nếu thành công. */
export async function seedTemplate(supabase: Client, weddingId: string): Promise<string | null> {
  const { data: phases, error: pErr } = await supabase
    .from("phases")
    .insert(WEDDING_TEMPLATE.map((p, i) => ({ wedding_id: weddingId, name: p.name, sort_order: i })))
    .select("id, sort_order");
  if (pErr || !phases) return pErr?.message ?? "Không tạo được giai đoạn mẫu.";

  const byOrder = new Map(phases.map((p) => [p.sort_order as number, p.id as string]));
  const tasks = WEDDING_TEMPLATE.flatMap((p, i) =>
    p.tasks.map((t, j) => ({
      wedding_id: weddingId,
      phase_id: byOrder.get(i)!,
      title: t.title,
      category: t.category,
      assignee: t.assignee ?? "both",
      payer: t.payer ?? "chung",
      sort_order: j,
    })),
  );
  const { error: tErr } = await supabase.from("tasks").insert(tasks);
  return tErr?.message ?? null;
}

/** Lỗi thiếu quyền bảng → gợi ý chạy migration 0003. */
export function explainDbError(message: string): string {
  if (/permission denied/i.test(message)) {
    return `${message}. Database chưa được cấp quyền: hãy chạy file supabase/migrations/0003_grants.sql trong Supabase SQL Editor.`;
  }
  return message;
}

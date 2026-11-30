"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { WEDDING_TEMPLATE } from "@/lib/templates";
import { parseMoney } from "@/lib/format";

export type OnboardState = { error?: string } | undefined;

export async function createWedding(_: OnboardState, fd: FormData): Promise<OnboardState> {
  const supabase = await createClient();
  const displayName = String(fd.get("display_name") ?? "").trim();
  const role = String(fd.get("role") ?? "");
  const name = String(fd.get("name") ?? "").trim() || "Đám cưới của chúng mình";
  const weddingDate = String(fd.get("wedding_date") ?? "") || null;
  const useTemplate = fd.get("use_template") === "on";

  if (!displayName) return { error: "Vui lòng nhập tên hiển thị." };

  const { data: weddingId, error } = await supabase.rpc("create_wedding", {
    p_name: name,
    p_wedding_date: weddingDate,
    p_total_budget: parseMoney(fd.get("total_budget")),
    p_role: role,
    p_display_name: displayName,
  });
  if (error || !weddingId) return { error: error?.message ?? "Không tạo được đám cưới." };

  if (useTemplate) {
    const { data: phases, error: pErr } = await supabase
      .from("phases")
      .insert(WEDDING_TEMPLATE.map((p, i) => ({ wedding_id: weddingId, name: p.name, sort_order: i })))
      .select("id, sort_order");
    if (pErr || !phases) return { error: pErr?.message ?? "Không tạo được giai đoạn mẫu." };

    const byOrder = new Map(phases.map((p) => [p.sort_order, p.id]));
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
    if (tErr) return { error: tErr.message };
  } else {
    await supabase.from("phases").insert({ wedding_id: weddingId, name: "Chuẩn bị chung", sort_order: 0 });
  }

  redirect("/settings?welcome=1");
}

export async function joinWedding(_: OnboardState, fd: FormData): Promise<OnboardState> {
  const supabase = await createClient();
  const displayName = String(fd.get("display_name") ?? "").trim();
  const code = String(fd.get("invite_code") ?? "").trim();
  if (!displayName || !code) return { error: "Vui lòng nhập tên và mã mời." };

  const { error } = await supabase.rpc("join_wedding", { p_invite_code: code, p_display_name: displayName });
  if (error) return { error: error.message };
  redirect("/");
}

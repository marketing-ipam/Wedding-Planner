"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { createClient } from "@/lib/supabase/client";

/** Khi người kia thay đổi công việc/giai đoạn, tải lại dữ liệu trang hiện tại. */
export function RealtimeRefresh({ weddingId }: { weddingId: string }) {
  const router = useRouter();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (process.env.NEXT_PUBLIC_DEMO_MODE === "1") {
      // Chế độ demo không có realtime: tải lại mỗi 5 giây để thấy thay đổi của người kia.
      const id = setInterval(() => {
        if (document.visibilityState === "visible" && !document.querySelector('[role="dialog"]')) router.refresh();
      }, 5000);
      return () => clearInterval(id);
    }
    const supabase = createClient();
    const refresh = () => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => router.refresh(), 400);
    };
    const filter = `wedding_id=eq.${weddingId}`;
    const channel = supabase
      .channel(`wedding-${weddingId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "tasks", filter }, refresh)
      .on("postgres_changes", { event: "*", schema: "public", table: "phases", filter }, refresh)
      .on("postgres_changes", { event: "*", schema: "public", table: "payments", filter }, refresh)
      .on("postgres_changes", { event: "*", schema: "public", table: "attachments", filter }, refresh)
      .on("postgres_changes", { event: "*", schema: "public", table: "subtasks", filter }, refresh)
      .on("postgres_changes", { event: "*", schema: "public", table: "events", filter }, refresh)
      .on("postgres_changes", { event: "*", schema: "public", table: "event_sections", filter }, refresh)
      .on("postgres_changes", { event: "*", schema: "public", table: "event_items", filter }, refresh)
      .subscribe();
    return () => {
      if (timer.current) clearTimeout(timer.current);
      supabase.removeChannel(channel);
    };
  }, [router, weddingId]);

  return null;
}

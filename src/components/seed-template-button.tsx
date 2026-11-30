"use client";

import { useState, useTransition } from "react";
import { seedPhases } from "@/app/(app)/actions";

/** Hiện khi sổ cưới chưa có giai đoạn nào: tạo nhanh giai đoạn + việc mẫu. */
export function SeedTemplateButton() {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="rounded-xl border border-dashed border-rose/40 bg-rose-soft/30 p-4 text-sm">
      <p className="font-medium">Sổ cưới chưa có giai đoạn nào.</p>
      <p className="mt-1 text-muted">
        Tạo sẵn 7 giai đoạn theo nghi lễ Việt Nam (Chuẩn bị chung, Dạm ngõ, Ăn hỏi, Vu quy, Thành hôn, Tiệc cưới, Sau cưới) kèm
        danh sách việc mẫu, hoặc tự thêm giai đoạn ở trang Cài đặt.
      </p>
      <button
        className="btn-primary mt-3"
        disabled={pending}
        onClick={() =>
          start(async () => {
            setError(null);
            const r = await seedPhases();
            if (r?.error) setError(r.error);
          })
        }
      >
        {pending ? "Đang tạo…" : "Tạo giai đoạn & việc mẫu"}
      </button>
      {error && <p className="mt-2 text-danger">{error}</p>}
    </div>
  );
}

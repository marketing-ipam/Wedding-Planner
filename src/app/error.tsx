"use client";

import { useEffect } from "react";

/** Hiển thị lỗi tải dữ liệu thay cho màn hình trắng. */
export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <div className="card mx-auto mt-6 max-w-xl">
      <h1 className="font-display text-xl font-semibold">Không tải được dữ liệu</h1>
      <p className="mt-2 text-sm text-muted break-words">
        {process.env.NODE_ENV === "development" ? error.message : "Đã có lỗi xảy ra. Vui lòng thử lại."}
      </p>
      <button className="btn-primary mt-4" onClick={reset}>Thử lại</button>
    </div>
  );
}

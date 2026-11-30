"use client";

import { useState } from "react";

const fmt = new Intl.NumberFormat("vi-VN");

/** Ô nhập tiền, tự thêm dấu chấm phân cách hàng nghìn. Gửi lên dạng "15.000.000" — server dùng parseMoney. */
export function MoneyInput({
  name,
  id,
  defaultValue = 0,
}: {
  name: string;
  id?: string;
  defaultValue?: number;
}) {
  const [value, setValue] = useState(defaultValue ? fmt.format(defaultValue) : "");
  return (
    <div className="relative">
      <input
        id={id}
        name={name}
        inputMode="numeric"
        className="input pr-8 text-right tabular-nums"
        placeholder="0"
        value={value}
        onChange={(e) => {
          const digits = e.target.value.replace(/[^\d]/g, "").slice(0, 13);
          setValue(digits ? fmt.format(Number(digits)) : "");
        }}
      />
      <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted">₫</span>
    </div>
  );
}

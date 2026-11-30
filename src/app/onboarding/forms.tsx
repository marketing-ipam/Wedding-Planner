"use client";

import { useActionState, useState } from "react";
import { createWedding, joinWedding } from "./actions";
import { MoneyInput } from "@/components/money-input";

export function OnboardingForms() {
  const [tab, setTab] = useState<"create" | "join">("create");
  const [createState, createAction, creating] = useActionState(createWedding, undefined);
  const [joinState, joinAction, joining] = useActionState(joinWedding, undefined);

  return (
    <div className="mt-6">
      <div className="mb-4 grid grid-cols-2 rounded-xl border border-line bg-surface p-1 text-sm">
        {(["create", "join"] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={`rounded-lg py-2 font-medium transition ${tab === t ? "bg-rose text-white" : "text-muted"}`}
          >
            {t === "create" ? "Tạo sổ tay mới" : "Tham gia bằng mã mời"}
          </button>
        ))}
      </div>

      {tab === "create" ? (
        <form action={createAction} className="card space-y-4">
          <div>
            <span className="label">Bạn là</span>
            <div className="grid grid-cols-2 gap-2">
              {[
                ["bride", "Cô dâu"],
                ["groom", "Chú rể"],
              ].map(([v, l], i) => (
                <label
                  key={v}
                  className="flex cursor-pointer items-center gap-2 rounded-xl border border-line px-3 py-2 text-sm has-[:checked]:border-rose has-[:checked]:bg-rose-soft"
                >
                  <input type="radio" name="role" value={v} defaultChecked={i === 0} className="accent-rose" />
                  {l}
                </label>
              ))}
            </div>
          </div>
          <div>
            <label className="label" htmlFor="display_name">Tên hiển thị của bạn</label>
            <input id="display_name" name="display_name" required className="input" placeholder="VD: Lan" />
          </div>
          <div>
            <label className="label" htmlFor="name">Tên sổ tay</label>
            <input id="name" name="name" className="input" placeholder="VD: Lan & Minh" />
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="wedding_date">Ngày cưới</label>
              <input id="wedding_date" name="wedding_date" type="date" className="input" />
            </div>
            <div>
              <label className="label" htmlFor="total_budget">Tổng ngân sách (VND)</label>
              <MoneyInput id="total_budget" name="total_budget" />
            </div>
          </div>
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" name="use_template" defaultChecked className="mt-0.5 accent-rose" />
            <span>
              Tạo sẵn các giai đoạn theo nghi lễ Việt Nam (Dạm ngõ, Ăn hỏi, Vu quy, Thành hôn, Tiệc cưới, Sau cưới) kèm
              danh sách việc mẫu
            </span>
          </label>
          {createState?.error && <p className="text-sm text-danger">{createState.error}</p>}
          <button className="btn-primary w-full" disabled={creating}>
            {creating ? "Đang tạo…" : "Tạo sổ tay cưới"}
          </button>
        </form>
      ) : (
        <form action={joinAction} className="card space-y-4">
          <div>
            <label className="label" htmlFor="invite_code">Mã mời (người kia gửi cho bạn)</label>
            <input
              id="invite_code"
              name="invite_code"
              required
              className="input font-mono uppercase tracking-[0.3em]"
              maxLength={6}
              placeholder="ABC123"
            />
          </div>
          <div>
            <label className="label" htmlFor="display_name_join">Tên hiển thị của bạn</label>
            <input id="display_name_join" name="display_name" required className="input" placeholder="VD: Minh" />
          </div>
          <p className="text-xs text-muted">Vai trò của bạn sẽ là người còn lại (cô dâu hoặc chú rể).</p>
          {joinState?.error && <p className="text-sm text-danger">{joinState.error}</p>}
          <button className="btn-primary w-full" disabled={joining}>
            {joining ? "Đang tham gia…" : "Tham gia"}
          </button>
        </form>
      )}
    </div>
  );
}

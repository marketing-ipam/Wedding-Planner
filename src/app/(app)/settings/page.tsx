import { getContext, getPhasesAndTasks } from "@/lib/data";
import { ROLE_LABELS } from "@/lib/types";
import { InviteCode, PhaseManager, WeddingForm } from "./forms";
import { DEMO_MODE } from "@/lib/supabase/server";
import { SeedTemplateButton } from "@/components/seed-template-button";
import { resetDemo } from "../../(auth)/actions";

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ welcome?: string }> }) {
  const { wedding, me, members } = await getContext();
  const { phases, tasks } = await getPhasesAndTasks(wedding.id);
  const { welcome } = await searchParams;
  const counts = Object.fromEntries(phases.map((p) => [p.id, tasks.filter((t) => t.phase_id === p.id).length]));

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <h1 className="heading">Cài đặt</h1>

      {members.length < 2 && (
        <section className={`card ${welcome ? "border-rose/40 bg-rose-soft/40" : ""}`}>
          <h2 className="font-display text-xl font-semibold">Mời {me.role === "bride" ? "chú rể" : "cô dâu"}</h2>
          <p className="mt-1 text-sm text-muted">
            Gửi mã này cho người kia. Họ đăng ký tài khoản riêng, chọn “Tham gia bằng mã mời” và nhập mã.
          </p>
          <InviteCode code={wedding.invite_code} />
        </section>
      )}

      <section className="card">
        <h2 className="mb-4 font-display text-xl font-semibold">Thông tin đám cưới</h2>
        <WeddingForm wedding={wedding} me={me} />
        <div className="mt-4 border-t border-line pt-4 text-sm text-muted">
          Thành viên:{" "}
          {members.map((m) => `${m.display_name} (${ROLE_LABELS[m.role]})`).join(" · ")}
        </div>
      </section>

      <section className="card">
        <h2 className="mb-1 font-display text-xl font-semibold">Giai đoạn</h2>
        <p className="mb-4 text-sm text-muted">Đổi tên, sắp xếp thứ tự hoặc đặt ngày diễn ra cho từng giai đoạn. Ngày này là mốc sự kiện được đếm ngược ở trang Tổng quan.</p>
        {phases.length === 0 && <div className="mb-3"><SeedTemplateButton /></div>}
        <PhaseManager phases={phases} counts={counts} />
      </section>

      {DEMO_MODE && (
        <section className="card border-dashed border-gold/50 bg-gold-soft/40">
          <h2 className="font-display text-xl font-semibold">Chế độ demo</h2>
          <p className="mt-1 text-sm text-muted">
            Dữ liệu đang lưu trong file <code>.demo-data.json</code> trên máy. Bấm để xoá mọi thay đổi và quay về dữ liệu mẫu.
          </p>
          <form action={resetDemo} className="mt-3">
            <button className="btn-ghost">Khôi phục dữ liệu mẫu</button>
          </form>
        </section>
      )}
    </div>
  );
}

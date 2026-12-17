import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { WEDDING_TEMPLATE } from "../templates";
import type { PaidBy } from "../types";
import { SCRIPT_TEMPLATES } from "../script-templates";
import { addMinutes } from "../script-time";

/**
 * CHẾ ĐỘ DEMO — chỉ dùng khi NEXT_PUBLIC_DEMO_MODE=1 để thử giao diện mà không cần Supabase.
 * Dữ liệu lưu ở file .demo-data.json, ảnh ở thư mục .demo-uploads/ (đều đã gitignore).
 */

export type Row = Record<string, unknown> & { id?: string };

export interface DemoUser {
  id: string;
  email: string;
  password: string;
}

export interface DemoDB {
  version: number;
  users: DemoUser[];
  weddings: Row[];
  members: Row[];
  phases: Row[];
  tasks: Row[];
  payments: Row[];
  attachments: Row[];
  subtasks: Row[];
  events: Row[];
  event_sections: Row[];
  event_items: Row[];
}

const VERSION = 6;
// DEMO_DATA_DIR: thư mục chứa dữ liệu demo (mặc định thư mục gốc dự án). Test E2E dùng thư mục riêng.
const DATA_DIR = process.env.DEMO_DATA_DIR ? path.resolve(process.env.DEMO_DATA_DIR) : process.cwd();
const FILE = path.join(DATA_DIR, ".demo-data.json");
export const UPLOAD_DIR = path.join(DATA_DIR, ".demo-uploads");

/** Tài khoản test của chế độ demo (chỉ tồn tại trong file dữ liệu local). */
export const DEMO_ACCOUNTS = {
  bride: { email: "co-dau@demo.test", password: "demo-cuoi-2026", name: "Lan" },
  groom: { email: "chu-re@demo.test", password: "demo-cuoi-2026", name: "Minh" },
} as const;

export function loadDB(): DemoDB {
  if (fs.existsSync(FILE)) {
    const db = JSON.parse(fs.readFileSync(FILE, "utf8")) as DemoDB;
    if (db.version === VERSION) return db;
  }
  const db = seedDB();
  saveDB(db);
  return db;
}

export function saveDB(db: DemoDB) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(FILE, JSON.stringify(db, null, 2), "utf8");
}

export function resetDB() {
  fs.rmSync(UPLOAD_DIR, { recursive: true, force: true });
  saveDB(seedDB());
}

const now = () => new Date().toISOString();

export function newTask(partial: Row, uid: string | null): Row {
  const t = now();
  return {
    id: randomUUID(),
    notes: null,
    category: "other",
    assignee: "both",
    due_date: null,
    status: "todo",
    completed_by: null,
    completed_at: null,
    estimated_cost: 0,
    actual_cost: 0,
    paid_amount: 0,
    payer: "chung",
    vendor: null,
    sort_order: 0,
    created_by: uid,
    updated_by: uid,
    created_at: t,
    updated_at: t,
    ...partial,
  };
}

/** Ngày yyyy-mm-dd cách hôm nay n ngày — để dữ liệu mẫu luôn có việc gần hạn / xa hạn. */
function inDays(n: number): string {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

type Sample = Row & { doneBy?: "bride" | "groom"; pays?: [number, PaidBy, number][]; subs?: [string, boolean, number | null][] };

function seedDB(): DemoDB {
  const bride: DemoUser = { id: randomUUID(), email: DEMO_ACCOUNTS.bride.email, password: DEMO_ACCOUNTS.bride.password };
  const groom: DemoUser = { id: randomUUID(), email: DEMO_ACCOUNTS.groom.email, password: DEMO_ACCOUNTS.groom.password };
  const weddingId = randomUUID();
  const t = now();

  const db: DemoDB = {
    version: VERSION,
    users: [bride, groom],
    weddings: [
      { id: weddingId, name: "Lan & Minh", wedding_date: inDays(113), total_budget: 400_000_000, invite_code: "DEMO26", created_at: t },
    ],
    members: [
      { wedding_id: weddingId, user_id: bride.id, role: "bride", display_name: DEMO_ACCOUNTS.bride.name, created_at: t },
      { wedding_id: weddingId, user_id: groom.id, role: "groom", display_name: DEMO_ACCOUNTS.groom.name, created_at: t },
    ],
    phases: [],
    tasks: [],
    payments: [],
    attachments: [],
    subtasks: [],
    events: [],
    event_sections: [],
    event_items: [],
  };

  // Mốc: Chuẩn bị chung, Dạm ngõ (sắp tới), Ăn hỏi, Vu quy, Thành hôn, Tiệc cưới, Sau cưới
  const phaseDates = [inDays(20), inDays(5), inDays(25), inDays(112), inDays(113), inDays(113), inDays(135)];
  const sample = SAMPLE();

  WEDDING_TEMPLATE.forEach((p, i) => {
    const phaseId = randomUUID();
    db.phases.push({ id: phaseId, wedding_id: weddingId, name: p.name, sort_order: i, target_date: phaseDates[i] ?? null, created_at: t });
    p.tasks.forEach((tt, j) => {
      const { doneBy, pays = [], subs = [], ...rest } = sample[tt.title] ?? {};
      const doneUid = rest.status === "done" ? (doneBy === "groom" ? groom.id : bride.id) : null;
      const task = newTask(
        {
          wedding_id: weddingId,
          phase_id: phaseId,
          title: tt.title,
          category: tt.category,
          assignee: tt.assignee ?? "both",
          payer: tt.payer ?? "chung",
          sort_order: j,
          ...rest,
          paid_amount: pays.reduce((s, [a]) => s + a, 0),
          completed_by: doneUid,
          completed_at: doneUid ? new Date(Date.now() - 5 * 86_400_000).toISOString() : null,
        },
        doneUid ?? bride.id,
      );
      db.tasks.push(task);
      subs.forEach(([title, done, dueIn], k) => {
        db.subtasks.push({
          id: randomUUID(),
          wedding_id: weddingId,
          task_id: task.id,
          title,
          status: done ? "done" : k === 1 ? "in_progress" : "todo",
          done,
          due_date: dueIn == null ? null : inDays(dueIn),
          sort_order: k,
          completed_by: done ? bride.id : null,
          completed_at: done ? t : null,
          created_by: bride.id,
          created_at: t,
          updated_at: t,
        });
      });
      for (const [amount, by, daysAgo] of pays) {
        db.payments.push({
          id: randomUUID(),
          wedding_id: weddingId,
          task_id: task.id,
          amount,
          paid_by: by,
          paid_at: inDays(-daysAgo),
          note: null,
          created_by: by === "groom" ? groom.id : bride.id,
          created_at: t,
        });
      }
    });
  });
  moveDetailsToSubtasks(db);
  seedScript(db, weddingId, db.phases[1]?.id as string | undefined, phaseDates[1]);
  return db;
}

/** Một ít số liệu mẫu để trang Tổng quan / Chi phí có nội dung. pays: [số tiền, người trả, cách đây n ngày] */
const SAMPLE = (): Record<string, Sample> => ({
  "Chốt ngày cưới, xem ngày tốt": { status: "done", doneBy: "groom", estimated_cost: 500_000, actual_cost: 500_000, pays: [[500_000, "family_groom", 30]] },
  "Lập danh sách khách mời": {
    status: "in_progress", due_date: inDays(2),
    subs: [["Khách nhà trai", true, null], ["Khách nhà gái", false, 1], ["Bạn bè & đồng nghiệp", false, -1], ["Chốt số bàn với nhà hàng", false, 6]],
  },
  "Chọn và đặt nhẫn cưới": {
    status: "done", doneBy: "bride", estimated_cost: 30_000_000, actual_cost: 32_500_000, vendor: "Tiệm vàng Kim Hoàn",
    pays: [[10_000_000, "bride", 20], [22_500_000, "groom", 10]],
  },
  "Chụp ảnh cưới (pre-wedding)": {
    status: "in_progress", estimated_cost: 25_000_000, actual_cost: 24_000_000, due_date: inDays(10), vendor: "Studio Mây",
    subs: [["Chọn concept & địa điểm", true, null], ["Thử trang phục chụp", false, 5], ["Chụp ngoại cảnh", false, 9], ["Duyệt & chọn ảnh in", false, 25]],
    pays: [[10_000_000, "groom", 15]],
  },
  "Thuê/may váy cưới, áo dài": { estimated_cost: 15_000_000, due_date: inDays(-2) },
  "Thuê/may vest chú rể": { estimated_cost: 6_000_000, due_date: inDays(44) },
  "Đặt in thiệp cưới": { estimated_cost: 4_000_000, due_date: inDays(21) },
  "Đăng ký kết hôn": { due_date: inDays(60) },
  "Thống nhất ngày giờ dạm ngõ giữa hai nhà": { status: "done", doneBy: "bride" },
  "Chuẩn bị lễ vật dạm ngõ (trầu cau, chè, rượu…)": {
    status: "done", doneBy: "groom", estimated_cost: 3_000_000, actual_cost: 2_800_000, pays: [[2_800_000, "family_groom", 3]],
  },
  "Chọn người đại diện phát biểu nhà trai": { due_date: inDays(4) },
  "Đặt tráp ăn hỏi (số tráp, loại tráp)": { estimated_cost: 12_000_000, due_date: inDays(12) },
  "Chuẩn bị tiền nạp tài / lễ đen": { estimated_cost: 20_000_000, due_date: inDays(24) },
  "Thuê xe đón dâu": { estimated_cost: 5_000_000 },
  "Hoa cưới cầm tay & hoa xe": { estimated_cost: 3_500_000 },
  "Đặt nhà hàng, chốt thực đơn & số bàn": {
    status: "done", doneBy: "groom", estimated_cost: 180_000_000, vendor: "Nhà hàng Hoa Sen",
    pays: [[20_000_000, "groom", 25], [10_000_000, "family_bride", 25]],
  },
  "Đặt cọc nhà hàng": { status: "done", doneBy: "groom", notes: "Đã cọc 30 triệu — ghi ở việc “Đặt nhà hàng”" },
  "MC, ban nhạc / âm thanh ánh sáng": { estimated_cost: 15_000_000 },
  "Trang trí sân khấu, backdrop, bàn gallery": { estimated_cost: 20_000_000 },
  "Chụp ảnh / quay phim phóng sự cưới": { estimated_cost: 18_000_000, status: "in_progress", pays: [[5_000_000, "bride", 7]] },
  "Gửi thiệp mời": { due_date: inDays(80) },
  "Tuần trăng mật": { estimated_cost: 40_000_000 },
});

/** Giống migration 0006: chuyển chi phí, ghi chú, nhà cung cấp, thanh toán, ảnh từ công việc lớn xuống việc con. */
function moveDetailsToSubtasks(db: DemoDB) {
  const taskById = new Map(db.tasks.map((t) => [t.id, t]));
  for (const s of db.subtasks) {
    const t = taskById.get(s.task_id as string);
    Object.assign(s, {
      category: t?.category ?? "other",
      assignee: t?.assignee ?? "both",
      payer: t?.payer ?? "chung",
      notes: null,
      vendor: null,
      estimated_cost: 0,
      actual_cost: 0,
      paid_amount: 0,
      updated_by: s.created_by,
    });
  }
  for (const t of db.tasks) {
    const payments = db.payments.filter((p) => p.task_id === t.id);
    const hasDetails =
      (t.estimated_cost as number) > 0 || (t.actual_cost as number) > 0 || payments.length > 0 || !!t.notes || !!t.vendor;
    if (!hasDetails) continue;
    const sub: Row = {
      id: randomUUID(),
      wedding_id: t.wedding_id,
      task_id: t.id,
      title: t.title,
      status: t.status,
      done: t.status === "done",
      due_date: t.due_date,
      sort_order: -1,
      completed_by: t.completed_by,
      completed_at: t.completed_at,
      created_by: t.created_by,
      updated_by: t.updated_by,
      created_at: t.created_at,
      updated_at: t.updated_at,
      category: t.category,
      assignee: t.assignee,
      notes: t.notes,
      vendor: t.vendor,
      estimated_cost: t.estimated_cost,
      actual_cost: t.actual_cost,
      paid_amount: payments.reduce((s, p) => s + (p.amount as number), 0),
      payer: t.payer,
    };
    db.subtasks.push(sub);
    payments.forEach((p) => (p.subtask_id = sub.id));
    Object.assign(t, { estimated_cost: 0, actual_cost: 0, notes: null, vendor: null });
  }
  for (const p of db.payments) p.subtask_id = p.subtask_id ?? null;
}

/** Kịch bản mẫu cho dịp Dạm ngõ để trang Kịch bản có nội dung. */
function seedScript(db: DemoDB, weddingId: string, phaseId: string | undefined, date: string | undefined) {
  const tpl = SCRIPT_TEMPLATES[0];
  const t = new Date().toISOString();
  const eventId = randomUUID();
  db.events.push({
    id: eventId, wedding_id: weddingId, phase_id: phaseId ?? null, name: tpl.name, event_date: date ?? null,
    location: "Nhà gái", notes: null, sort_order: 0, created_at: t,
  });
  let cursor = tpl.start;
  tpl.sections.forEach((sec, si) => {
    const sectionId = randomUUID();
    db.event_sections.push({ id: sectionId, wedding_id: weddingId, event_id: eventId, title: sec.title, sort_order: si, created_at: t });
    sec.steps.forEach(([min, title, desc], i) => {
      const end = addMinutes(cursor, min);
      db.event_items.push({
        id: randomUUID(), wedding_id: weddingId, event_id: eventId, section_id: sectionId,
        start_time: cursor, end_time: end, title, description: desc || null, person: null, sort_order: i, created_at: t,
      });
      cursor = end;
    });
  });
}

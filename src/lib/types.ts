export type Role = "bride" | "groom";
export type Assignee = Role | "both";
export type Status = "todo" | "in_progress" | "done" | "overdue";
export type Payer = "nha_trai" | "nha_gai" | "chung";
export type Category =
  | "attire"
  | "rings"
  | "photo"
  | "venue"
  | "decor"
  | "offerings"
  | "transport"
  | "invitations"
  | "beauty"
  | "other";

export interface Wedding {
  id: string;
  name: string;
  wedding_date: string | null;
  total_budget: number;
  invite_code: string;
}

export interface Member {
  wedding_id: string;
  user_id: string;
  role: Role;
  display_name: string;
}

export interface Phase {
  id: string;
  wedding_id: string;
  name: string;
  sort_order: number;
  target_date: string | null;
}

export interface Task {
  id: string;
  wedding_id: string;
  phase_id: string;
  title: string;
  notes: string | null;
  category: Category;
  assignee: Assignee;
  due_date: string | null;
  status: Status;
  completed_by: string | null;
  completed_at: string | null;
  estimated_cost: number;
  actual_cost: number;
  paid_amount: number;
  payer: Payer;
  vendor: string | null;
  sort_order: number;
  updated_by: string | null;
  updated_at: string;
}

export type PaidBy = "bride" | "groom" | "family_groom" | "family_bride" | "other";
export type AttachmentKind = "result" | "invoice";

export interface Payment {
  id: string;
  wedding_id: string;
  task_id: string;
  subtask_id: string | null;
  amount: number;
  paid_by: PaidBy;
  paid_at: string;
  note: string | null;
  created_at: string;
}

export interface Subtask {
  id: string;
  wedding_id: string;
  task_id: string;
  title: string;
  status: Status;
  /** = status === "done" (giữ để tương thích) */
  done: boolean;
  due_date: string | null;
  sort_order: number;
  completed_by: string | null;
  completed_at: string | null;
  created_at: string;
  updated_at?: string;
  updated_by?: string | null;
  // Thông tin chi tiết (chuyển từ công việc lớn xuống, migration 0006)
  category: Category;
  assignee: Assignee;
  notes: string | null;
  vendor: string | null;
  estimated_cost: number;
  actual_cost: number;
  paid_amount: number;
  payer: Payer;
}

export interface Attachment {
  id: string;
  wedding_id: string;
  task_id: string;
  subtask_id: string | null;
  kind: AttachmentKind;
  storage_path: string;
  file_name: string | null;
  uploaded_by: string | null;
  created_at: string;
  /** URL tạm để xem ảnh (chỉ có khi tải kèm) */
  url?: string;
}

export const PAID_BY_ORDER: PaidBy[] = ["bride", "groom", "family_groom", "family_bride", "other"];
export const ATTACHMENT_KIND_LABELS: Record<AttachmentKind, string> = { result: "Kết quả", invoice: "Hóa đơn" };

/** Tên người thanh toán; cô dâu/chú rể hiển thị kèm tên thật. */
export function paidByLabel(p: PaidBy, members: { role: Role; display_name: string }[] = []): string {
  if (p === "bride" || p === "groom") {
    const m = members.find((x) => x.role === p);
    return m ? `${m.display_name} (${ROLE_LABELS[p]})` : ROLE_LABELS[p];
  }
  return { family_groom: "Gia đình nhà trai", family_bride: "Gia đình nhà gái", other: "Khác" }[p];
}

export const CATEGORY_LABELS: Record<Category, string> = {
  attire: "Trang phục",
  rings: "Nhẫn & trang sức",
  photo: "Ảnh / Quay phim",
  venue: "Nhà hàng & tiệc",
  decor: "Trang trí & hoa",
  offerings: "Lễ vật",
  transport: "Xe cưới",
  invitations: "Thiệp mời",
  beauty: "Làm đẹp",
  other: "Khác",
};

export const ROLE_LABELS: Record<Role, string> = { bride: "Cô dâu", groom: "Chú rể" };
export const ASSIGNEE_LABELS: Record<Assignee, string> = { bride: "Cô dâu", groom: "Chú rể", both: "Cả hai" };
export const STATUS_LABELS: Record<Status, string> = {
  todo: "Chưa thực hiện",
  in_progress: "Đang thực hiện",
  done: "Hoàn thành",
  overdue: "Quá hạn",
};
export const STATUS_ORDER: Status[] = ["todo", "in_progress", "done", "overdue"];
/** Bên chịu khoản chi (theo phong tục) — khác với người thực tế đã trả tiền (PaidBy). */
export const PAYER_LABELS: Record<Payer, string> = { nha_trai: "Nhà trai", nha_gai: "Nhà gái", chung: "Chung" };

export const CATEGORIES = Object.keys(CATEGORY_LABELS) as Category[];

// ---------- Kịch bản chương trình (migration 0007) ----------

export interface ScriptEvent {
  id: string;
  wedding_id: string;
  phase_id: string | null;
  name: string;
  event_date: string | null;
  location: string | null;
  notes: string | null;
  sort_order: number;
  created_at: string;
}

export interface ScriptSection {
  id: string;
  wedding_id: string;
  event_id: string;
  title: string;
  sort_order: number;
  created_at: string;
}

export interface ScriptItem {
  id: string;
  wedding_id: string;
  event_id: string;
  section_id: string;
  /** 'HH:MM' */
  start_time: string | null;
  end_time: string | null;
  title: string;
  description: string | null;
  person: string | null;
  sort_order: number;
  created_at: string;
}

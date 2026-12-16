import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { loadDB, newTask, saveDB, UPLOAD_DIR, type DemoDB, type Row } from "./store";

/** <wedding_id>/<task_id>/<uuid>.<ext> — chặn path traversal */
export const SAFE_PATH = /^[0-9a-f-]{36}\/[0-9a-f-]{36}\/[0-9a-f-]{36}\.(jpg|jpeg|png|webp)$/;

/**
 * Client giả lập một phần API của supabase-js (chỉ những lệnh app đang dùng),
 * kèm RLS và trigger tương đương migration SQL. Chỉ dùng cho chế độ demo.
 */

export const DEMO_COOKIE = "demo_uid";

type Table = "weddings" | "members" | "phases" | "tasks" | "payments" | "attachments" | "subtasks" | "events" | "event_sections" | "event_items";
type Result = { data: unknown; error: { message: string } | null; count?: number | null };
type CookieJar = { get(name: string): { value: string } | undefined; set(name: string, value: string, opts?: object): void; delete(name: string): void };

const err = (message: string): Result => ({ data: null, error: { message } });

function allowedWeddings(db: DemoDB, uid: string | null): Set<string> {
  return new Set(db.members.filter((m) => m.user_id === uid).map((m) => m.wedding_id as string));
}

function visible(db: DemoDB, table: Table, row: Row, allowed: Set<string>) {
  return allowed.has((table === "weddings" ? row.id : row.wedding_id) as string);
}

function applyTaskTrigger(row: Row, old: Row | null, uid: string | null) {
  row.updated_at = new Date().toISOString();
  row.updated_by = uid;
  if (row.status === "done" && (!old || old.status !== "done")) {
    row.completed_by = uid;
    row.completed_at = new Date().toISOString();
  } else if (row.status === "done" && old) {
    row.completed_by = old.completed_by;
    row.completed_at = old.completed_at;
  } else {
    row.completed_by = null;
    row.completed_at = null;
  }
}

/** Giống trigger subtasks_before_write */
function applySubtaskTrigger(row: Row, old: Row | null, uid: string | null) {
  // Bản cũ chỉ gửi done → suy ra status; luôn giữ done = (status === "done")
  if (old && row.done !== old.done && row.status === old.status) row.status = row.done ? "done" : "todo";
  else if (!old && row.done && (row.status ?? "todo") === "todo") row.status = "done";
  row.status = row.status ?? "todo";
  row.done = row.status === "done";
  row.updated_at = new Date().toISOString();
  if (row.done && (!old || !old.done)) {
    row.completed_by = uid;
    row.completed_at = new Date().toISOString();
  } else if (row.done && old) {
    row.completed_by = old.completed_by;
    row.completed_at = old.completed_at;
  } else {
    row.completed_by = null;
    row.completed_at = null;
  }
}

/** Giống trigger payments_sync_paid: paid_amount = tổng các lần thanh toán (công việc và việc con) */
function syncPaid(db: DemoDB, taskId: unknown, subtaskId?: unknown) {
  const task = db.tasks.find((t) => t.id === taskId);
  if (task) task.paid_amount = db.payments.filter((p) => p.task_id === taskId).reduce((s, p) => s + (p.amount as number), 0);
  if (subtaskId) {
    const sub = db.subtasks.find((x) => x.id === subtaskId);
    if (sub) sub.paid_amount = db.payments.filter((p) => p.subtask_id === subtaskId).reduce((s, p) => s + (p.amount as number), 0);
  }
}

/** Giá trị mặc định của các cột chi tiết ở việc con (migration 0006) */
export const SUBTASK_DEFAULTS = {
  category: "other",
  assignee: "both",
  notes: null,
  vendor: null,
  estimated_cost: 0,
  actual_cost: 0,
  paid_amount: 0,
  payer: "chung",
};

class Query implements PromiseLike<Result> {
  private op: "select" | "insert" | "update" | "delete" = "select";
  private filters: [string, unknown][] = [];
  private inFilters: [string, unknown[]][] = [];
  private orders: [string, boolean][] = [];
  private max: number | null = null;
  private payload: Row | Row[] | null = null;
  private returning = false;
  private mode: "many" | "single" | "maybe" = "many";
  private countOnly = false;

  constructor(private table: Table, private uid: string | null) {}

  select(_cols?: string, opts?: { count?: string; head?: boolean }) {
    if (this.op === "select") {
      if (opts?.head) this.countOnly = true;
    } else this.returning = true;
    return this;
  }
  insert(rows: Row | Row[]) {
    this.op = "insert";
    this.payload = rows;
    return this;
  }
  update(patch: Row) {
    this.op = "update";
    this.payload = patch;
    return this;
  }
  delete() {
    this.op = "delete";
    return this;
  }
  eq(col: string, val: unknown) {
    this.filters.push([col, val]);
    return this;
  }
  in(col: string, vals: unknown[]) {
    this.inFilters.push([col, vals]);
    return this;
  }
  order(col: string, opts?: { ascending?: boolean }) {
    this.orders.push([col, opts?.ascending !== false]);
    return this;
  }
  limit(n: number) {
    this.max = n;
    return this;
  }
  single() {
    this.mode = "single";
    return this;
  }
  maybeSingle() {
    this.mode = "maybe";
    return this;
  }
  returns() {
    return this;
  }

  then<A = Result, B = never>(ok?: ((v: Result) => A | PromiseLike<A>) | null, fail?: ((e: unknown) => B | PromiseLike<B>) | null) {
    return Promise.resolve()
      .then(() => this.run())
      .then(ok, fail);
  }

  private matches(row: Row) {
    return this.filters.every(([c, v]) => row[c] === v) && this.inFilters.every(([c, vs]) => vs.includes(row[c]));
  }

  private run(): Result {
    if (!this.uid) return err("Chưa đăng nhập");
    const db = loadDB();
    const rows = db[this.table];
    const allowed = allowedWeddings(db, this.uid);

    if (this.op === "insert") {
      const list = Array.isArray(this.payload) ? this.payload : [this.payload!];
      if (this.table === "weddings" || this.table === "members") return err("permission denied");
      const created: Row[] = [];
      for (const r of list) {
        if (!allowed.has(r.wedding_id as string)) return err("new row violates row-level security policy");
        let row: Row;
        if (this.table === "tasks") {
          if (!db.phases.some((p) => p.id === r.phase_id && p.wedding_id === r.wedding_id)) return err("Giai đoạn không thuộc đám cưới này");
          row = newTask(r, this.uid);
          applyTaskTrigger(row, null, this.uid);
          row.created_by = this.uid;
        } else if (this.table === "subtasks") {
          if (!db.tasks.some((t) => t.id === r.task_id && t.wedding_id === r.wedding_id)) return err("Công việc không thuộc đám cưới này");
          const now = new Date().toISOString();
          row = { id: randomUUID(), status: "todo", done: false, due_date: null, sort_order: 0, ...SUBTASK_DEFAULTS, created_by: this.uid, updated_by: this.uid, created_at: now, ...r };
          applySubtaskTrigger(row, null, this.uid);
        } else if (this.table === "payments" || this.table === "attachments") {
          if (!db.tasks.some((t) => t.id === r.task_id && t.wedding_id === r.wedding_id)) return err("Công việc không thuộc đám cưới này");
          if (this.table === "payments" && !((r.amount as number) > 0)) return err("Số tiền phải lớn hơn 0");
          if (r.subtask_id && !db.subtasks.some((x) => x.id === r.subtask_id && x.task_id === r.task_id)) return err("Việc con không thuộc công việc này");
          const by = this.table === "payments" ? { created_by: this.uid } : { uploaded_by: this.uid };
          row = { id: randomUUID(), created_at: new Date().toISOString(), ...by, ...r };
        } else if (this.table === "events" || this.table === "event_sections" || this.table === "event_items") {
          if (this.table === "event_sections" && !db.events.some((e) => e.id === r.event_id && e.wedding_id === r.wedding_id)) return err("Dịp không thuộc đám cưới này");
          if (this.table === "event_items" && !db.event_sections.some((x) => x.id === r.section_id && x.event_id === r.event_id)) return err("Phần không thuộc dịp này");
          const extra = this.table === "events" ? { phase_id: null, event_date: null, location: null, notes: null } : this.table === "event_items" ? { start_time: null, end_time: null, description: null, person: null } : {};
          row = { id: randomUUID(), sort_order: 0, created_at: new Date().toISOString(), ...extra, ...r };
        } else {
          row = { id: randomUUID(), target_date: null, sort_order: 0, created_at: new Date().toISOString(), ...r };
        }
        created.push(row);
      }
      rows.push(...created);
      if (this.table === "payments") created.forEach((p) => syncPaid(db, p.task_id, p.subtask_id));
      saveDB(db);
      return this.finish(this.returning ? created : null);
    }

    const target = rows.filter((r) => visible(db, this.table, r, allowed) && this.matches(r));

    if (this.op === "update") {
      for (const r of target) {
        const old = { ...r };
        Object.assign(r, this.payload);
        if (this.table === "tasks") applyTaskTrigger(r, old, this.uid);
        if (this.table === "subtasks") {
          applySubtaskTrigger(r, old, this.uid);
          r.updated_by = this.uid;
        }
        if (this.table === "payments") {
          syncPaid(db, old.task_id, old.subtask_id);
          syncPaid(db, r.task_id, r.subtask_id);
        }
      }
      saveDB(db);
      return this.finish(this.returning ? target : null);
    }

    if (this.op === "delete") {
      if (this.table === "phases" && target.some((p) => db.tasks.some((t) => t.phase_id === p.id))) {
        return err("Giai đoạn còn công việc");
      }
      db[this.table] = rows.filter((r) => !target.includes(r));
      if (this.table === "tasks") {
        // on delete cascade
        const ids = new Set(target.map((t) => t.id));
        db.payments = db.payments.filter((p) => !ids.has(p.task_id as string));
        db.attachments = db.attachments.filter((a) => !ids.has(a.task_id as string));
        db.subtasks = db.subtasks.filter((x) => !ids.has(x.task_id as string));
      }
      if (this.table === "events") {
        const ids = new Set(target.map((x) => x.id));
        db.event_sections = db.event_sections.filter((x) => !ids.has(x.event_id as string));
        db.event_items = db.event_items.filter((x) => !ids.has(x.event_id as string));
      }
      if (this.table === "event_sections") {
        const ids = new Set(target.map((x) => x.id));
        db.event_items = db.event_items.filter((x) => !ids.has(x.section_id as string));
      }
      if (this.table === "subtasks") {
        const ids = new Set(target.map((x) => x.id));
        db.payments = db.payments.filter((p) => !ids.has(p.subtask_id as string));
        db.attachments = db.attachments.filter((a) => !ids.has(a.subtask_id as string));
        target.forEach((x) => syncPaid(db, x.task_id));
      }
      if (this.table === "payments") target.forEach((p) => syncPaid(db, p.task_id, p.subtask_id));
      saveDB(db);
      return this.finish(null);
    }

    // select
    if (this.countOnly) return { data: null, error: null, count: target.length };
    let out = [...target];
    if (this.orders.length) {
      out.sort((a, b) => {
        for (const [c, asc] of this.orders) {
          const x = a[c] as string | number | null;
          const y = b[c] as string | number | null;
          if (x === y) continue;
          if (x == null) return 1;
          if (y == null) return -1;
          return (x < y ? -1 : 1) * (asc ? 1 : -1);
        }
        return 0;
      });
    }
    if (this.max != null) out = out.slice(0, this.max);
    return this.finish(out);
  }

  private finish(data: Row[] | null): Result {
    if (this.mode === "many") return { data, error: null };
    const first = data?.[0] ?? null;
    if (this.mode === "single" && !first) return err("Không tìm thấy dữ liệu");
    return { data: first ? structuredClone(first) : null, error: null };
  }
}

export function createDemoClient(jar: CookieJar) {
  const uid = () => jar.get(DEMO_COOKIE)?.value ?? null;
  const userOf = (id: string | null) => {
    if (!id) return null;
    const u = loadDB().users.find((x) => x.id === id);
    return u ? { id: u.id, email: u.email } : null;
  };
  const cookieOpts = { httpOnly: true, sameSite: "lax" as const, path: "/" };

  return {
    auth: {
      async getUser() {
        return { data: { user: userOf(uid()) }, error: null };
      },
      async signInWithPassword({ email, password }: { email: string; password: string }) {
        const u = loadDB().users.find((x) => x.email.toLowerCase() === email.toLowerCase() && x.password === password);
        if (!u) return { data: { user: null, session: null }, error: { message: "Invalid login credentials" } };
        jar.set(DEMO_COOKIE, u.id, cookieOpts);
        return { data: { user: { id: u.id, email: u.email }, session: {} }, error: null };
      },
      async signUp({ email, password }: { email: string; password: string }) {
        const db = loadDB();
        if (db.users.some((x) => x.email.toLowerCase() === email.toLowerCase())) {
          return { data: { user: null, session: null }, error: { message: "Email đã được đăng ký" } };
        }
        const u = { id: randomUUID(), email, password };
        db.users.push(u);
        saveDB(db);
        jar.set(DEMO_COOKIE, u.id, cookieOpts);
        return { data: { user: { id: u.id, email }, session: {} }, error: null };
      },
      async signOut() {
        jar.delete(DEMO_COOKIE);
        return { error: null };
      },
    },

    from(table: Table) {
      return new Query(table, uid());
    },

    /** Giả lập Supabase Storage: lưu file vào .demo-uploads/, xem qua /api/demo-file */
    storage: {
      from() {
        const canAccess = (p: string) => {
          const me = uid();
          if (!me || !SAFE_PATH.test(p)) return false;
          return allowedWeddings(loadDB(), me).has(p.split("/")[0]);
        };
        return {
          async upload(p: string, file: Blob) {
            if (!canAccess(p)) return { data: null, error: { message: "new row violates row-level security policy" } };
            const full = path.join(UPLOAD_DIR, p);
            fs.mkdirSync(path.dirname(full), { recursive: true });
            fs.writeFileSync(full, Buffer.from(await file.arrayBuffer()));
            return { data: { path: p }, error: null };
          },
          async createSignedUrls(paths: string[]) {
            return {
              data: paths.map((p) => ({
                path: p,
                signedUrl: canAccess(p) ? `/api/demo-file?path=${encodeURIComponent(p)}` : null,
                error: canAccess(p) ? null : "not found",
              })),
              error: null,
            };
          },
          async remove(paths: string[]) {
            for (const p of paths) if (canAccess(p)) fs.rmSync(path.join(UPLOAD_DIR, p), { force: true });
            return { data: [], error: null };
          },
        };
      },
    },

    async rpc(name: string, args: Record<string, unknown>): Promise<Result> {
      const me = uid();
      if (!me) return err("Chưa đăng nhập");
      const db = loadDB();
      if (db.members.some((m) => m.user_id === me)) return err("Tài khoản đã thuộc một đám cưới");
      const t = new Date().toISOString();

      if (name === "create_wedding") {
        if (!["bride", "groom"].includes(args.p_role as string)) return err("Vai trò không hợp lệ");
        const id = randomUUID();
        let code: string;
        do code = randomUUID().replace(/-/g, "").slice(0, 6).toUpperCase();
        while (db.weddings.some((w) => w.invite_code === code));
        db.weddings.push({ id, name: args.p_name, wedding_date: args.p_wedding_date, total_budget: args.p_total_budget ?? 0, invite_code: code, created_at: t });
        db.members.push({ wedding_id: id, user_id: me, role: args.p_role, display_name: args.p_display_name, created_at: t });
        saveDB(db);
        return { data: id, error: null };
      }

      if (name === "join_wedding") {
        const code = String(args.p_invite_code ?? "").trim().toUpperCase();
        const w = db.weddings.find((x) => x.invite_code === code);
        if (!w) return err("Mã mời không đúng");
        const ms = db.members.filter((m) => m.wedding_id === w.id);
        if (ms.length >= 2) return err("Đám cưới này đã đủ 2 người");
        const role = ms[0]?.role === "bride" ? "groom" : "bride";
        db.members.push({ wedding_id: w.id, user_id: me, role, display_name: args.p_display_name, created_at: t });
        saveDB(db);
        return { data: w.id, error: null };
      }

      return err(`Unknown rpc ${name}`);
    },
  };
}

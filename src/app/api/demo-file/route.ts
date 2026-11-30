import fs from "node:fs";
import path from "node:path";
import { cookies } from "next/headers";
import { DEMO_COOKIE, SAFE_PATH } from "@/lib/demo/client";
import { loadDB, UPLOAD_DIR } from "@/lib/demo/store";

const TYPES: Record<string, string> = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp" };

/** Chỉ dùng cho chế độ demo: trả ảnh đính kèm cho thành viên của đám cưới. */
export async function GET(req: Request) {
  if (process.env.NEXT_PUBLIC_DEMO_MODE !== "1") return new Response("Not found", { status: 404 });
  const p = new URL(req.url).searchParams.get("path") ?? "";
  const uid = (await cookies()).get(DEMO_COOKIE)?.value;
  if (!uid || !SAFE_PATH.test(p)) return new Response("Forbidden", { status: 403 });
  const member = loadDB().members.some((m) => m.user_id === uid && m.wedding_id === p.split("/")[0]);
  if (!member) return new Response("Forbidden", { status: 403 });
  const full = path.join(UPLOAD_DIR, p);
  if (!fs.existsSync(full)) return new Response("Not found", { status: 404 });
  return new Response(fs.readFileSync(full), {
    headers: { "Content-Type": TYPES[p.split(".").pop()!] ?? "application/octet-stream", "Cache-Control": "private, max-age=3600" },
  });
}

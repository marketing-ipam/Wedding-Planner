"use server";

import { redirect } from "next/navigation";
import { createClient, DEMO_MODE } from "@/lib/supabase/server";
import { DEMO_ACCOUNTS, resetDB } from "@/lib/demo/store";

export type AuthState = { error?: string; message?: string } | undefined;

export async function login(_: AuthState, formData: FormData): Promise<AuthState> {
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: String(formData.get("email") ?? "").trim(),
    password: String(formData.get("password") ?? ""),
  });
  if (error) return { error: isNetworkError(error) ? NETWORK_MSG : "Email hoặc mật khẩu không đúng." };
  redirect("/");
}

const NETWORK_MSG =
  "Không kết nối được tới máy chủ Supabase. Kiểm tra mạng, NEXT_PUBLIC_SUPABASE_URL trong .env.local, hoặc phần mềm diệt virus/tường lửa đang chặn kết nối.";

function isNetworkError(e: { message?: string; name?: string; status?: number }) {
  return /fetch failed|network|ENOTFOUND|ECONN|certificate/i.test(e.message ?? "") || e.name === "AuthRetryableFetchError";
}

/** Đổi thông báo lỗi Supabase (tiếng Anh) sang tiếng Việt dễ hiểu. */
function authErrorMessage(e: { message?: string; name?: string; status?: number }) {
  if (isNetworkError(e)) return NETWORK_MSG;
  const m = e.message ?? "";
  if (/already registered|already exists/i.test(m)) return "Email này đã được đăng ký. Hãy đăng nhập.";
  if (/invalid.*email|email.*invalid/i.test(m)) return "Email không hợp lệ.";
  if (/password/i.test(m)) return "Mật khẩu chưa đạt yêu cầu: " + m;
  if (/rate limit/i.test(m)) return "Thao tác quá nhiều lần, vui lòng thử lại sau ít phút.";
  return m || "Có lỗi xảy ra, vui lòng thử lại.";
}

export async function signup(_: AuthState, formData: FormData): Promise<AuthState> {
  const password = String(formData.get("password") ?? "");
  if (password.length < 8) return { error: "Mật khẩu cần ít nhất 8 ký tự." };
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email: String(formData.get("email") ?? "").trim(),
    password,
  });
  if (error) return { error: authErrorMessage(error) };
  if (!data.session) {
    return { message: "Đã gửi email xác nhận. Hãy mở email, xác nhận rồi quay lại đăng nhập." };
  }
  redirect("/onboarding");
}

/** Chế độ demo: đăng nhập nhanh bằng tài khoản test cô dâu / chú rể. */
export async function demoLogin(formData: FormData) {
  if (!DEMO_MODE) return;
  const role = formData.get("role") === "groom" ? "groom" : "bride";
  const supabase = await createClient();
  await supabase.auth.signInWithPassword(DEMO_ACCOUNTS[role]);
  redirect("/");
}

/** Chế độ demo: xoá mọi thay đổi, quay về dữ liệu mẫu ban đầu. */
export async function resetDemo() {
  if (!DEMO_MODE) return;
  resetDB();
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}

export async function logout() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}

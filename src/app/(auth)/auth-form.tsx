"use client";

import Link from "next/link";
import { useActionState } from "react";
import { demoLogin, type AuthState } from "./actions";

export function AuthForm({
  mode,
  action,
  demo = false,
}: {
  mode: "login" | "signup";
  action: (state: AuthState, fd: FormData) => Promise<AuthState>;
  demo?: boolean;
}) {
  const [state, formAction, pending] = useActionState(action, undefined);
  const isLogin = mode === "login";

  return (
    <main className="flex min-h-dvh items-center justify-center px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-rose-soft text-rose">
            <RingsIcon />
          </div>
          <h1 className="heading">Sổ tay cưới</h1>
          <p className="mt-1 text-sm text-muted">
            {isLogin ? "Đăng nhập để tiếp tục chuẩn bị cùng nhau" : "Tạo tài khoản riêng cho bạn"}
          </p>
        </div>
        <form action={formAction} className="card space-y-4">
          <div>
            <label className="label" htmlFor="email">Email</label>
            <input id="email" name="email" type="email" required autoComplete="email" className="input" />
          </div>
          <div>
            <label className="label" htmlFor="password">Mật khẩu</label>
            <input
              id="password"
              name="password"
              type="password"
              required
              minLength={isLogin ? undefined : 8}
              autoComplete={isLogin ? "current-password" : "new-password"}
              className="input"
            />
          </div>
          {state?.error && <p className="text-sm text-danger">{state.error}</p>}
          {state?.message && <p className="text-sm text-sage">{state.message}</p>}
          <button className="btn-primary w-full" disabled={pending}>
            {pending ? "Đang xử lý…" : isLogin ? "Đăng nhập" : "Đăng ký"}
          </button>
        </form>
        {demo && (
          <form action={demoLogin} className="card mt-4 border-dashed border-gold/50 bg-gold-soft/40 !p-4">
            <p className="mb-3 text-center text-xs font-medium text-gold">Chế độ demo — đăng nhập nhanh bằng tài khoản test</p>
            <div className="grid grid-cols-2 gap-2">
              <button name="role" value="bride" className="btn-ghost">Cô dâu (Lan)</button>
              <button name="role" value="groom" className="btn-ghost">Chú rể (Minh)</button>
            </div>
          </form>
        )}
        <p className="mt-4 text-center text-sm text-muted">
          {isLogin ? (
            <>Chưa có tài khoản? <Link className="font-medium text-rose" href="/signup">Đăng ký</Link></>
          ) : (
            <>Đã có tài khoản? <Link className="font-medium text-rose" href="/login">Đăng nhập</Link></>
          )}
        </p>
      </div>
    </main>
  );
}

function RingsIcon() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
      <circle cx="9" cy="14" r="5.5" />
      <circle cx="15" cy="14" r="5.5" />
      <path d="M10 4.5 12 2l2 2.5" />
    </svg>
  );
}

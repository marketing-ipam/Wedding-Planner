import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

const PUBLIC_PATHS = ["/login", "/signup"];

function guard(request: NextRequest, loggedIn: boolean, response: NextResponse) {
  const path = request.nextUrl.pathname;
  const isPublic = PUBLIC_PATHS.some((p) => path.startsWith(p));
  if (!loggedIn && !isPublic) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    return NextResponse.redirect(url);
  }
  if (loggedIn && isPublic) {
    const url = request.nextUrl.clone();
    url.pathname = "/";
    return NextResponse.redirect(url);
  }
  return response;
}

export async function middleware(request: NextRequest) {
  if (process.env.NEXT_PUBLIC_DEMO_MODE === "1") {
    // Middleware không đọc được file demo để kiểm tra cookie còn hợp lệ, nên không đẩy người dùng
    // ra khỏi /login (tránh vòng lặp khi cookie cũ trỏ tới tài khoản đã bị khôi phục dữ liệu).
    const loggedIn = !!request.cookies.get("demo_uid")?.value;
    if (loggedIn && PUBLIC_PATHS.some((p) => request.nextUrl.pathname.startsWith(p))) return NextResponse.next({ request });
    return guard(request, loggedIn, NextResponse.next({ request }));
  }

  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        },
      },
    },
  );

  // getClaims() kiểm tra JWT ngay tại server (khoá bất đối xứng) và tự làm mới token sắp hết hạn,
  // nhanh hơn getUser() vốn phải gọi sang Supabase ở mỗi request.
  const { data } = await supabase.auth.getClaims();

  return guard(request, !!data?.claims?.sub, response);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};

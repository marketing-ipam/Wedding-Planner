import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { createDemoClient } from "../demo/client";

export const DEMO_MODE = process.env.NEXT_PUBLIC_DEMO_MODE === "1";

function createSupabase(cookieStore: Awaited<ReturnType<typeof cookies>>) {
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
          } catch {
            // Gọi từ Server Component: bỏ qua, middleware sẽ làm mới session.
          }
        },
      },
    },
  );
}

export async function createClient() {
  const cookieStore = await cookies();
  if (DEMO_MODE) {
    // Backend giả lưu file JSON — chỉ để thử giao diện khi chưa có Supabase.
    const jar = {
      get: (n: string) => cookieStore.get(n),
      set: (n: string, v: string, o?: object) => {
        try {
          cookieStore.set(n, v, o);
        } catch {
          /* Server Component không ghi được cookie */
        }
      },
      delete: (n: string) => {
        try {
          cookieStore.delete(n);
        } catch {
          /* như trên */
        }
      },
    };
    return createDemoClient(jar) as unknown as ReturnType<typeof createSupabase>;
  }
  return createSupabase(cookieStore);
}

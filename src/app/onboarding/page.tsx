import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { OnboardingForms } from "./forms";
import { logout } from "../(auth)/actions";

export default async function OnboardingPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: me } = await supabase.from("members").select("wedding_id").eq("user_id", user.id).maybeSingle();
  if (me) redirect("/");

  return (
    <main className="mx-auto max-w-lg px-4 py-10">
      <h1 className="heading text-center">Chào mừng!</h1>
      <p className="mt-2 text-center text-sm text-muted">
        Một người tạo sổ tay cưới, người còn lại tham gia bằng mã mời.
      </p>
      <OnboardingForms />
      <form action={logout} className="mt-6 text-center">
        <button className="text-sm text-muted underline">Đăng xuất ({user.email})</button>
      </form>
    </main>
  );
}

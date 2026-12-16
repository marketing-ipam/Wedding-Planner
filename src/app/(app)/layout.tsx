import Link from "next/link";
import { getContext, getPhasesAndTasks } from "@/lib/data";
import { DeadlineBanner } from "@/components/deadline-banner";
import { ROLE_LABELS } from "@/lib/types";
import { BottomNav, TopNav } from "@/components/nav";
import { RealtimeRefresh } from "@/components/realtime-refresh";
import { logout } from "../(auth)/actions";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { wedding, me } = await getContext();
  const { tasks, subtasks } = await getPhasesAndTasks(wedding.id);

  return (
    <div className="min-h-dvh pb-20 sm:pb-8">
      <div className="print:hidden"><DeadlineBanner tasks={tasks} subtasks={subtasks} /></div>
      <header className="sticky top-0 z-20 border-b border-line bg-paper/90 backdrop-blur print:hidden">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3">
          <Link href="/" className="min-w-0">
            <div className="truncate font-display text-lg font-semibold">{wedding.name}</div>
          </Link>
          <TopNav />
          <div className="flex shrink-0 items-center gap-3 text-sm">
            <span className="hidden text-muted md:inline">
              {me.display_name} · {ROLE_LABELS[me.role]}
            </span>
            <form action={logout}>
              <button className="text-muted underline-offset-2 hover:text-ink hover:underline">Thoát</button>
            </form>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-6">{children}</main>
      <BottomNav />
      <RealtimeRefresh weddingId={wedding.id} />
    </div>
  );
}

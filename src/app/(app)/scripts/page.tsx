import { getContext, getPhasesAndTasks, getScripts } from "@/lib/data";
import { ScriptBoard } from "./script-board";

export default async function ScriptsPage({ searchParams }: { searchParams: Promise<{ event?: string }> }) {
  const { wedding } = await getContext();
  const [{ phases }, scripts, { event }] = await Promise.all([getPhasesAndTasks(wedding.id), getScripts(), searchParams]);
  return (
    <ScriptBoard
      phases={phases}
      events={scripts.events}
      sections={scripts.sections}
      items={scripts.items}
      selectedId={event ?? null}
    />
  );
}

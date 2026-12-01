import { getContext, getPhasesAndTasks } from "@/lib/data";
import { TaskBoard } from "./task-board";

const DUE = ["all", "urgent", "overdue", "soon"] as const;

export default async function TasksPage({ searchParams }: { searchParams: Promise<{ due?: string }> }) {
  const { wedding, members, me } = await getContext();
  const { phases, tasks, payments, attachments, subtasks } = await getPhasesAndTasks(wedding.id);
  const { due } = await searchParams;
  const initialDue = (DUE as readonly string[]).includes(due ?? "") ? (due as (typeof DUE)[number]) : "all";
  return (
    <TaskBoard
      key={initialDue}
      phases={phases}
      tasks={tasks}
      payments={payments}
      attachments={attachments}
      subtasks={subtasks}
      members={members}
      me={me}
      initialDue={initialDue}
    />
  );
}

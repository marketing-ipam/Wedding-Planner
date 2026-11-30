import type { PaidBy } from "@/lib/types";

const MAP: Record<PaidBy, [string, string]> = {
  bride: ["CD", "bg-rose-soft text-rose"],
  groom: ["CR", "bg-sky-50 text-sky-700"],
  family_groom: ["NT", "bg-indigo-50 text-indigo-700"],
  family_bride: ["NG", "bg-pink-50 text-pink-700"],
  other: ["?", "bg-paper text-muted"],
};

/** Ký hiệu người thanh toán: CD cô dâu, CR chú rể, NT nhà trai, NG nhà gái. Luôn đi kèm tên đầy đủ bên cạnh. */
export function PersonBadge({ paidBy }: { paidBy: PaidBy }) {
  const [text, cls] = MAP[paidBy];
  return (
    <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${cls}`} aria-hidden>
      {text}
    </span>
  );
}

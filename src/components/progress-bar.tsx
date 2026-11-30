export function ProgressBar({ value, className = "", tone = "rose" }: { value: number; className?: string; tone?: "rose" | "sage" | "gold" }) {
  const color = tone === "sage" ? "bg-sage" : tone === "gold" ? "bg-gold" : "bg-rose";
  const v = Math.max(0, Math.min(100, value));
  return (
    <div className={`h-2 overflow-hidden rounded-full bg-line ${className}`} role="progressbar" aria-valuenow={v} aria-valuemin={0} aria-valuemax={100}>
      <div className={`h-full rounded-full ${color} transition-all`} style={{ width: `${v}%` }} />
    </div>
  );
}

/** Khung tạm hiển thị ngay khi chuyển tab, trong lúc server tải dữ liệu. */
export default function Loading() {
  return (
    <div className="animate-pulse space-y-5" aria-busy="true" aria-label="Đang tải">
      <div className="h-8 w-48 rounded-lg bg-line" />
      <div className="card space-y-3">
        <div className="h-4 w-1/3 rounded bg-line" />
        <div className="h-3 w-2/3 rounded bg-line/70" />
        <div className="h-3 w-1/2 rounded bg-line/70" />
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="card h-20" />
        ))}
      </div>
      <div className="card space-y-3">
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i} className="flex items-center gap-3">
            <div className="h-5 w-5 rounded-md bg-line" />
            <div className="h-3 flex-1 rounded bg-line/70" />
          </div>
        ))}
      </div>
    </div>
  );
}

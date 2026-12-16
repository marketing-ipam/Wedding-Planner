/** Tiện ích giờ 'HH:MM' cho kịch bản chương trình. */

const RE = /^([01]\d|2[0-3]):([0-5]\d)$/;

export function isTime(v: string | null | undefined): v is string {
  return !!v && RE.test(v);
}

export function toMinutes(t: string): number {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
}

export function fromMinutes(min: number): string {
  const m = ((Math.round(min) % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

export function addMinutes(t: string, min: number): string {
  return fromMinutes(toMinutes(t) + min);
}

/** Số phút giữa hai mốc (qua nửa đêm thì cộng 24h). null nếu thiếu giờ. */
export function durationMin(start: string | null, end: string | null): number | null {
  if (!isTime(start) || !isTime(end)) return null;
  const d = toMinutes(end) - toMinutes(start);
  return d >= 0 ? d : d + 1440;
}

/** "1 giờ 30 phút", "45 phút" */
export function formatDuration(min: number | null): string {
  if (min == null) return "";
  if (min < 60) return `${min} phút`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h} giờ ${m} phút` : `${h} giờ`;
}

/**
 * Nối giờ các bước liền nhau: bước đầu giữ giờ bắt đầu (hoặc `from`), mỗi bước giữ thời lượng của nó
 * (mặc định 10 phút nếu chưa có) và bắt đầu đúng lúc bước trước kết thúc.
 */
export function chainTimes<T extends { id: string; start_time: string | null; end_time: string | null }>(
  items: T[],
  from?: string | null,
  defaultMin = 10,
): { id: string; start_time: string; end_time: string }[] {
  let cursor = isTime(from) ? from : items.find((i) => isTime(i.start_time))?.start_time ?? null;
  if (!cursor) return [];
  return items.map((i) => {
    const dur = durationMin(i.start_time, i.end_time) ?? defaultMin;
    const start = cursor!;
    const end = addMinutes(start, dur);
    cursor = end;
    return { id: i.id, start_time: start, end_time: end };
  });
}

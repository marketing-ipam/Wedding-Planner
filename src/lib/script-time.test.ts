import { describe, expect, it } from "vitest";
import { addMinutes, chainTimes, durationMin, formatDuration, isTime } from "./script-time";

describe("giờ kịch bản", () => {
  it("cộng phút, qua nửa đêm", () => {
    expect(addMinutes("09:30", 10)).toBe("09:40");
    expect(addMinutes("23:50", 20)).toBe("00:10");
  });
  it("thời lượng", () => {
    expect(durationMin("09:30", "11:00")).toBe(90);
    expect(durationMin("23:30", "00:15")).toBe(45);
    expect(durationMin(null, "10:00")).toBeNull();
    expect(formatDuration(90)).toBe("1 giờ 30 phút");
    expect(formatDuration(10)).toBe("10 phút");
    expect(formatDuration(120)).toBe("2 giờ");
  });
  it("kiểm tra định dạng", () => {
    expect(isTime("09:05")).toBe(true);
    expect(isTime("9:05")).toBe(false);
    expect(isTime("24:00")).toBe(false);
  });
  it("nối giờ: giữ thời lượng, bước sau bắt đầu khi bước trước kết thúc", () => {
    const r = chainTimes([
      { id: "a", start_time: "09:30", end_time: "09:40" },
      { id: "b", start_time: "10:00", end_time: "10:05" },
      { id: "c", start_time: null, end_time: null },
    ]);
    expect(r).toEqual([
      { id: "a", start_time: "09:30", end_time: "09:40" },
      { id: "b", start_time: "09:40", end_time: "09:45" },
      { id: "c", start_time: "09:45", end_time: "09:55" },
    ]);
    expect(chainTimes([{ id: "x", start_time: null, end_time: null }])).toEqual([]);
  });
});

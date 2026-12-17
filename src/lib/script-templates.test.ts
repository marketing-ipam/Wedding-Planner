import { describe, expect, it } from "vitest";
import { SCRIPT_TEMPLATES } from "./script-templates";
import { isTime } from "./script-time";

describe("mẫu kịch bản", () => {
  it("có đủ các dịp theo thứ tự nghi lễ", () => {
    expect(SCRIPT_TEMPLATES.map((t) => t.key)).toEqual(["dam-ngo", "an-hoi", "vu-quy", "thanh-hon", "tiec-cuoi"]);
  });
  it("mỗi mẫu hợp lệ: khóa và tên không trùng, giờ đúng định dạng, bước có tiêu đề và thời lượng dương", () => {
    expect(new Set(SCRIPT_TEMPLATES.map((t) => t.key)).size).toBe(SCRIPT_TEMPLATES.length);
    expect(new Set(SCRIPT_TEMPLATES.map((t) => t.name)).size).toBe(SCRIPT_TEMPLATES.length);
    for (const t of SCRIPT_TEMPLATES) {
      expect(isTime(t.start)).toBe(true);
      expect(t.sections.length).toBeGreaterThan(0);
      for (const s of t.sections) {
        expect(s.title.trim()).not.toBe("");
        expect(s.steps.length).toBeGreaterThan(0);
        for (const [min, title] of s.steps) {
          expect(min).toBeGreaterThan(0);
          expect(title.trim()).not.toBe("");
        }
      }
    }
  });
});

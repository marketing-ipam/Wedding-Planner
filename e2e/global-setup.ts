import fs from "node:fs";
import path from "node:path";

/** Xoá dữ liệu demo của lần chạy trước để mỗi lần chạy bắt đầu từ dữ liệu mẫu sạch. */
export default function globalSetup() {
  fs.rmSync(path.join(__dirname, ".data"), { recursive: true, force: true });
}

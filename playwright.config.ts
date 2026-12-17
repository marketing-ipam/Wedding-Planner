import { defineConfig, devices } from "@playwright/test";

/**
 * Test E2E chạy app ở chế độ demo (NEXT_PUBLIC_DEMO_MODE=1): không cần Supabase,
 * dữ liệu lưu ở e2e/.data/ (xoá trước mỗi lần chạy, không đụng tới .demo-data.json của bạn).
 * Chạy: npm run test:e2e
 */
const PORT = Number(process.env.E2E_PORT ?? 3100);
const baseURL = `http://localhost:${PORT}`;

export default defineConfig({
  testDir: "./e2e",
  testMatch: "**/*.e2e.ts",
  globalSetup: "./e2e/global-setup.ts",
  // Backend demo là một file JSON dùng chung: chạy tuần tự cho chắc chắn.
  workers: 1,
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  // Lần đầu next dev phải biên dịch từng trang nên cho thời gian rộng rãi.
  timeout: 90_000,
  expect: { timeout: 15_000 },
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL,
    locale: "vi-VN",
    timezoneId: "Asia/Ho_Chi_Minh",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: `npx next dev -p ${PORT}`,
    url: `${baseURL}/login`,
    timeout: 180_000,
    // Không dùng lại server đang chạy: nó có thể đang nối với Supabase thật.
    reuseExistingServer: false,
    env: {
      NEXT_PUBLIC_DEMO_MODE: "1",
      DEMO_DATA_DIR: "e2e/.data",
      NEXT_TELEMETRY_DISABLED: "1",
    },
  },
});

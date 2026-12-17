import { expect, test } from "@playwright/test";
import { createWedding, PASSWORD, signUp, uniqueEmail } from "./helpers";

test.describe("Đăng ký", () => {
  test("đăng ký tài khoản mới, tạo sổ tay cưới có giai đoạn mẫu", async ({ page }) => {
    await signUp(page, uniqueEmail("signup"));
    await createWedding(page, { role: "Chú rể", displayName: "Minh", name: "Minh & Lan" });

    // Trang Cài đặt: lời mời cô dâu với mã 6 ký tự, tên sổ và thành viên đúng
    await expect(page.getByRole("heading", { name: "Mời cô dâu" })).toBeVisible();
    await expect(page.locator(".font-mono").filter({ hasText: /^[A-Z0-9]{6}$/ })).toBeVisible();
    await expect(page.getByLabel("Tên sổ tay")).toHaveValue("Minh & Lan");
    await expect(page.getByText("Thành viên: Minh (Chú rể)")).toBeVisible();

    // Có sẵn các giai đoạn và việc mẫu theo nghi lễ Việt Nam
    await page.goto("/tasks");
    for (const phase of ["Dạm ngõ", "Ăn hỏi", "Tiệc cưới"]) {
      await expect(page.getByRole("heading", { name: phase, exact: true })).toBeVisible();
    }
  });

  test("không cho đăng ký trùng email hoặc mật khẩu quá ngắn", async ({ page }) => {
    await page.goto("/signup");
    await page.getByLabel("Email").fill(uniqueEmail("short"));
    // Bỏ qua kiểm tra minLength của trình duyệt để thử kiểm tra phía server
    await page.locator("form").first().evaluate((f) => f.setAttribute("novalidate", ""));
    await page.getByLabel("Mật khẩu").fill("1234");
    await page.getByRole("button", { name: "Đăng ký" }).click();
    await expect(page.getByText("Mật khẩu cần ít nhất 8 ký tự.")).toBeVisible();

    const email = uniqueEmail("dup");
    await signUp(page, email);
    await page.context().clearCookies();
    await page.goto("/signup");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Mật khẩu").fill(PASSWORD);
    await page.getByRole("button", { name: "Đăng ký" }).click();
    await expect(page.getByText(/đã được đăng ký/)).toBeVisible();
    await expect(page).toHaveURL(/\/signup/);
  });
});

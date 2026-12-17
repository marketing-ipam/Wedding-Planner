import { expect, test } from "@playwright/test";
import { addTask, newWeddingOwner } from "./helpers";

test.describe("Thêm công việc", () => {
  test.beforeEach(async ({ page }) => {
    await newWeddingOwner(page);
  });

  test("tạo công việc có người thực hiện và hạn chót, thêm việc con", async ({ page }) => {
    await page.goto("/tasks");
    await page.getByRole("button", { name: "+ Thêm việc" }).click();
    const dialog = page.getByRole("dialog", { name: "Thêm công việc" });
    await dialog.getByLabel("Tên công việc").fill("Đặt bánh cưới");
    await dialog.getByLabel("Giai đoạn").selectOption({ label: "Chuẩn bị chung" });
    await dialog.getByLabel("Người thực hiện").selectOption({ label: "Chú rể" });
    await dialog.getByLabel("Hạn chót").fill("2027-04-01");
    await dialog.getByRole("button", { name: "Tạo công việc" }).click();
    await expect(dialog).toBeHidden();

    // Công việc mới nằm trong giai đoạn, đã mở sẵn ô thêm việc con
    const row = page.getByRole("listitem").filter({ hasText: "Đặt bánh cưới" });
    await expect(row).toBeVisible();
    await expect(row.getByText("Chú rể")).toBeVisible();
    await page.getByLabel("Tên việc con mới").fill("Chọn mẫu bánh");
    await page.getByRole("button", { name: "Thêm", exact: true }).click();
    await expect(page.getByRole("button", { name: 'Sửa chi tiết việc con "Chọn mẫu bánh"' })).toBeVisible();

    // Dữ liệu còn sau khi tải lại trang
    await page.reload();
    await expect(page.getByText("Đặt bánh cưới")).toBeVisible();
  });

  test("sửa tên và xoá công việc", async ({ page }) => {
    await addTask(page, "Thuê áo dài");
    await page.getByRole("button", { name: "Sửa công việc: Thuê áo dài" }).click();
    const dialog = page.getByRole("dialog", { name: "Sửa công việc" });
    await dialog.getByLabel("Tên công việc").fill("Thuê áo dài bê tráp");
    await dialog.getByRole("button", { name: "Lưu" }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByText("Thuê áo dài bê tráp")).toBeVisible();

    await page.getByRole("button", { name: "Sửa công việc: Thuê áo dài bê tráp" }).click();
    page.once("dialog", (d) => d.accept());
    await page.getByRole("button", { name: "Xoá công việc" }).click();
    await expect(page.getByText("Thuê áo dài bê tráp")).toHaveCount(0);
  });
});

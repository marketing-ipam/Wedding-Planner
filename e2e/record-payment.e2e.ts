import { expect, test } from "@playwright/test";
import { addTask, newWeddingOwner } from "./helpers";

test("ghi nhận thanh toán cho việc con, tổng đã trả tự cộng và hiện ở trang Chi phí", async ({ page }) => {
  await newWeddingOwner(page, "Lan");
  await addTask(page, "Đặt nhà hàng");

  // Thêm việc con rồi mở chi tiết
  await page.getByLabel("Tên việc con mới").fill("Đặt cọc nhà hàng");
  await page.getByRole("button", { name: "Thêm", exact: true }).click();
  await page.getByRole("button", { name: 'Sửa chi tiết việc con "Đặt cọc nhà hàng"' }).click();
  const dialog = page.getByRole("dialog", { name: "Sửa việc con" });

  // Đặt chi phí dự kiến 10 triệu
  await dialog.getByLabel("Dự kiến").fill("10000000");
  await dialog.getByRole("button", { name: "Lưu thay đổi" }).click();
  await expect(dialog).toBeHidden();
  await page.getByRole("button", { name: 'Sửa chi tiết việc con "Đặt cọc nhà hàng"' }).click();

  // Thiếu người trả → báo lỗi
  await dialog.getByLabel("Số tiền").fill("3000000");
  await dialog.getByRole("button", { name: "Thêm", exact: true }).click();
  await expect(dialog.getByText("Chọn người thanh toán.")).toBeVisible();

  // Lần 1: cô dâu trả 3 triệu
  await dialog.getByLabel("Người trả").selectOption({ label: "Lan (Cô dâu)" });
  await dialog.getByLabel("Ngày", { exact: true }).fill("2026-12-01");
  await dialog.getByLabel("Ghi chú thanh toán").fill("Đặt cọc lần 1");
  await dialog.getByRole("button", { name: "Thêm", exact: true }).click();
  const payments = dialog.getByRole("listitem");
  await expect(payments).toHaveCount(1);
  await expect(payments.first()).toContainText("Lan (Cô dâu)");
  await expect(payments.first()).toContainText("Đặt cọc lần 1");
  await expect(payments.first()).toContainText(/3\.000\.000/);
  await expect(dialog.getByText(/Đã trả\s*3\.000\.000/)).toBeVisible();
  await expect(dialog.getByText(/còn\s*7\.000\.000/)).toBeVisible();

  // Lần 2: gia đình nhà trai trả nốt 7 triệu → đã trả đủ
  await dialog.getByLabel("Số tiền").fill("7000000");
  await dialog.getByLabel("Người trả").selectOption({ label: "Gia đình nhà trai" });
  await dialog.getByRole("button", { name: "Thêm", exact: true }).click();
  await expect(payments).toHaveCount(2);
  await expect(dialog.getByText(/Đã trả\s*10\.000\.000/)).toBeVisible();
  await expect(dialog.getByText("đã trả đủ")).toBeVisible();

  // Xoá một lần thanh toán → tổng giảm lại
  page.once("dialog", (d) => d.accept());
  await payments.filter({ hasText: "Gia đình nhà trai" }).getByRole("button", { name: "Xoá lần thanh toán" }).click();
  await expect(payments).toHaveCount(1);
  await expect(dialog.getByText(/Đã trả\s*3\.000\.000/)).toBeVisible();
  await dialog.getByRole("button", { name: "Đóng", exact: true }).first().click();

  // Trang Chi phí thấy khoản đã trả trong nhật ký thanh toán
  await page.goto("/budget");
  await expect(page.getByText("Đặt cọc lần 1").first()).toBeVisible();
  await expect(page.getByText(/3\.000\.000/).first()).toBeVisible();
});

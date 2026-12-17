import { expect, test } from "@playwright/test";
import { newWeddingOwner, signUp, uniqueEmail } from "./helpers";

test("mời người kia tham gia bằng mã mời, hai người dùng chung dữ liệu", async ({ page, browser }) => {
  // Cô dâu tạo sổ và lấy mã mời
  await newWeddingOwner(page, "Lan");
  await expect(page.getByRole("heading", { name: "Mời chú rể" })).toBeVisible();
  const code = (await page.locator(".font-mono").filter({ hasText: /^[A-Z0-9]{6}$/ }).textContent())!.trim();

  // Chú rể dùng trình duyệt riêng (cookie riêng)
  const groomCtx = await browser.newContext();
  const groom = await groomCtx.newPage();
  await signUp(groom, uniqueEmail("partner"));
  await groom.getByRole("button", { name: "Tham gia bằng mã mời" }).click();

  // Mã sai bị từ chối
  await groom.getByLabel("Mã mời").fill("ZZZZZZ");
  await groom.getByLabel("Tên hiển thị của bạn").fill("Minh");
  await groom.getByRole("button", { name: "Tham gia", exact: true }).click();
  await expect(groom.getByText("Mã mời không đúng")).toBeVisible();

  // Mã đúng (nhập chữ thường vẫn được). React reset form sau khi gửi nên phải nhập lại tên.
  await groom.getByLabel("Mã mời").fill(code.toLowerCase());
  await groom.getByLabel("Tên hiển thị của bạn").fill("Minh");
  await groom.getByRole("button", { name: "Tham gia", exact: true }).click();
  await expect(groom).toHaveURL(/\/$/);
  await expect(groom.getByText("Lan & E2E").first()).toBeVisible();

  await groom.goto("/settings");
  await expect(groom.getByText("Thành viên: Lan (Cô dâu) · Minh (Chú rể)")).toBeVisible();
  // Đủ 2 người: không còn ô mời
  await expect(groom.getByRole("heading", { name: /^Mời / })).toHaveCount(0);

  // Việc chú rể tạo hiện ở phía cô dâu
  await groom.goto("/tasks");
  await groom.getByRole("button", { name: "+ Thêm việc" }).click();
  await groom.getByRole("dialog").getByLabel("Tên công việc").fill("Việc của chú rể");
  await groom.getByRole("dialog").getByRole("button", { name: "Tạo công việc" }).click();
  await expect(groom.getByRole("dialog")).toBeHidden();

  await page.goto("/settings");
  await expect(page.getByText("Thành viên: Lan (Cô dâu) · Minh (Chú rể)")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Mời chú rể" })).toHaveCount(0);
  await page.goto("/tasks");
  await expect(page.getByText("Việc của chú rể")).toBeVisible();

  // Sổ đã đủ 2 người: người thứ ba không vào được
  const thirdCtx = await browser.newContext();
  const third = await thirdCtx.newPage();
  await signUp(third, uniqueEmail("third"));
  await third.getByRole("button", { name: "Tham gia bằng mã mời" }).click();
  await third.getByLabel("Mã mời").fill(code);
  await third.getByLabel("Tên hiển thị của bạn").fill("Người lạ");
  await third.getByRole("button", { name: "Tham gia", exact: true }).click();
  await expect(third.getByText("Đám cưới này đã đủ 2 người")).toBeVisible();

  await groomCtx.close();
  await thirdCtx.close();
});

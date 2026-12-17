import { expect, type Page } from "@playwright/test";

export const PASSWORD = "mat-khau-e2e";

/** Email chưa dùng để mỗi test có tài khoản và sổ cưới riêng. */
export function uniqueEmail(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@e2e.test`;
}

/** Đăng ký tài khoản mới; kết thúc ở trang /onboarding. */
export async function signUp(page: Page, email: string, password = PASSWORD) {
  await page.goto("/signup");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Mật khẩu").fill(password);
  await page.getByRole("button", { name: "Đăng ký" }).click();
  await expect(page).toHaveURL(/\/onboarding/);
}

/** Tạo sổ tay cưới ở trang onboarding; kết thúc ở /settings?welcome=1. */
export async function createWedding(
  page: Page,
  opts: { role?: "Cô dâu" | "Chú rể"; displayName: string; name: string; template?: boolean },
) {
  await page.getByLabel(opts.role ?? "Cô dâu").check();
  await page.getByLabel("Tên hiển thị của bạn").fill(opts.displayName);
  await page.getByLabel("Tên sổ tay").fill(opts.name);
  await page.getByLabel("Ngày cưới").fill("2027-05-20");
  await page.getByLabel("Tổng ngân sách (VND)").fill("300000000");
  const template = page.getByLabel(/Tạo sẵn các giai đoạn/);
  if (opts.template === false) await template.uncheck();
  await page.getByRole("button", { name: "Tạo sổ tay cưới" }).click();
  await expect(page).toHaveURL(/\/settings\?welcome=1/);
}

/** Đăng ký + tạo sổ cưới trống (chỉ một giai đoạn "Chuẩn bị chung"). */
export async function newWeddingOwner(page: Page, displayName = "Lan") {
  const email = uniqueEmail("owner");
  await signUp(page, email);
  await createWedding(page, { displayName, name: `${displayName} & E2E`, template: false });
  return email;
}

/** Tạo công việc mới ở trang Công việc. */
export async function addTask(page: Page, title: string) {
  await page.goto("/tasks");
  await page.getByRole("button", { name: "+ Thêm việc" }).click();
  const dialog = page.getByRole("dialog", { name: "Thêm công việc" });
  await dialog.getByLabel("Tên công việc").fill(title);
  await dialog.getByRole("button", { name: "Tạo công việc" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("button", { name: new RegExp(title) }).first()).toBeVisible();
}

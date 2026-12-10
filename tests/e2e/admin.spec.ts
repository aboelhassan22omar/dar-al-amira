import { test, expect } from "@playwright/test";
test.use({ baseURL: "http://127.0.0.1:3001" });
test("owner can start click-first product flow", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: /صباح الخير/ })).toBeVisible();
  await page
    .getByRole("link", { name: /منتج جديد/ })
    .first()
    .click();
  await page.getByLabel("اسم المنتج بالعربية").fill("خمار تجريبي");
  await page.getByRole("button", { name: /التالي/ }).click();
  await expect(
    page.getByRole("heading", { name: "اختاري القسم" }),
  ).toBeVisible();
});

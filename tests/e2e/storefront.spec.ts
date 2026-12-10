import { test, expect } from "@playwright/test";
test("customer can browse, add, checkout COD", async ({ page }) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: /سكونٌ في التفاصيل/ }),
  ).toBeVisible();
  await page.getByRole("link", { name: /تسوّقي المجموعة/ }).click();
  await page.getByRole("link", { name: "نقاب ملكي حبري" }).first().click();
  await page.getByRole("button", { name: /أضيفي إلى السلة/ }).click();
  await page.goto("/cart");
  await expect(page.getByText("نقاب ملكي حبري")).toBeVisible();
  await page.getByRole("link", { name: "متابعة الدفع" }).click();
  await page.getByLabel("الاسم الكامل").fill("عميلة تجريبية");
  await page.getByLabel("رقم الهاتف").fill("01012345678");
  await page.getByLabel("المحافظة").selectOption({ label: "القاهرة" });
  await page.getByLabel("المنطقة").fill("مدينة نصر");
  await page
    .getByLabel("العنوان بالتفصيل")
    .fill("١٢ شارع تجريبي، الدور الثاني");
  await page.getByRole("button", { name: "تأكيد الطلب" }).click();
  await expect(page.getByRole("heading", { name: /شكرًا/ })).toBeVisible();
});
test("mobile page has no horizontal overflow", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/");
  expect(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth <=
        document.documentElement.clientWidth,
    ),
  ).toBeTruthy();
});

test("theme and language preferences are interactive and persisted", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "تبديل المظهر" }).click({ force: true });
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.getByRole("button", { name: "Switch to English" }).click({ force: true });
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(page.getByRole("heading", { name: /Quiet in every detail/ })).toBeVisible();
});

test("filters, search, and guest wishlist work", async ({ page }) => {
  await page.goto("/products?category=niqab");
  await expect(page.locator(".product-card")).toHaveCount(4);
  await page.locator(".product-card .heart").first().click({ force: true });
  await page.goto("/wishlist");
  await expect(page.locator(".product-card")).toHaveCount(1);
  await page.goto("/search");
  await page.getByLabel("البحث").fill("زيتوني");
  await expect(page.locator(".product-card")).toHaveCount(2);
});

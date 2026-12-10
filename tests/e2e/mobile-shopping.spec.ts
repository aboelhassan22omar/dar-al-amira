import { test, expect, type Page, type APIRequestContext, type TestInfo } from "@playwright/test";

/**
 * Phone QA for the storefront, run as a real customer would on a 390 / 360 px phone.
 * Measurements and anything that looks wrong are written to the console with a [FINDING] /
 * [MEASURE] prefix and attached to the test as annotations, so one run gives the whole picture.
 *
 *   npx playwright test -c tests/e2e/playwright.mobile.config.ts
 */

const API = "http://localhost:4100";
const PRODUCTS = [
  { slug: "khimar-french-mudarraj", colours: 20, options: ["بدون نقاب", "بالنقاب"], prices: [430, 550] },
  { slug: "khimar-triangular-set", colours: 13, options: [] as string[], prices: [470] },
  { slug: "khimar-malaysian-set", colours: 29, options: [] as string[], prices: [350] },
];
const PRIMARY = "phone-390x844";

// ---------------------------------------------------------------- helpers

/** Arabic-Indic digits to Latin, separators dropped, so "٤٣٠ ج.م.‏" reads as 430. */
const latin = (text: string) =>
  text
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .replace(/[٬,]/g, "")
    .replace(/٫/g, ".");
const amount = (text: string | null | undefined) => {
  const match = latin(text ?? "").match(/\d+(?:\.\d+)?/);
  return match ? Number(match[0]) : NaN;
};

function note(info: TestInfo, kind: "FINDING" | "MEASURE", text: string) {
  const line = `[${kind}] [${info.project.name}] ${text}`;
  console.log(line);
  info.annotations.push({ type: kind.toLowerCase(), description: text });
}

const DEV_NOISE = [
  /Download the React DevTools/i,
  /\[HMR\]/,
  /\[Fast Refresh\]/,
  /webpack-hmr/,
  /_next\/webpack-hmr/,
  /next-devtools/i,
  /__nextjs_original-stack-frame/,
];

function watchConsole(page: Page) {
  const errors: string[] = [];
  page.on("console", (message) => {
    if (message.type() !== "error" && message.type() !== "warning") return;
    const text = message.text();
    if (DEV_NOISE.some((pattern) => pattern.test(text))) return;
    errors.push(`${message.type()}: ${text.slice(0, 400)}`);
  });
  page.on("pageerror", (error) => errors.push(`pageerror: ${error.message.slice(0, 400)}`));
  page.on("requestfailed", (request) => {
    const url = request.url();
    if (/webpack-hmr|_next\/static\/webpack|hot-update/.test(url)) return;
    const failure = request.failure()?.errorText ?? "";
    if (/ERR_ABORTED/.test(failure)) return; // navigations / aborted fetches
    errors.push(`requestfailed: ${url} ${failure}`);
  });
  page.on("response", (response) => {
    const url = response.url();
    if (response.status() >= 400 && !/webpack-hmr|hot-update|favicon/.test(url) && !url.includes("/this-page-does-not-exist"))
      errors.push(`http ${response.status()}: ${url}`);
  });
  return errors;
}

async function settle(page: Page) {
  await page.waitForLoadState("load");
  await page.waitForLoadState("networkidle", { timeout: 15_000 }).catch(() => undefined);
  await page.waitForTimeout(400);
}

async function open(page: Page, url: string) {
  const response = await page.goto(url, { waitUntil: "domcontentloaded" });
  await settle(page);
  return response;
}

/** Horizontal overflow, with the elements that stick out (ignoring those inside a scroller). */
async function overflow(page: Page) {
  return page.evaluate(() => {
    const vw = window.innerWidth;
    const result = {
      scrollWidth: document.documentElement.scrollWidth,
      bodyScrollWidth: document.body.scrollWidth,
      innerWidth: vw,
      offenders: [] as string[],
    };
    const clipped = (element: Element) => {
      for (let node = element.parentElement; node && node !== document.body; node = node.parentElement) {
        const style = getComputedStyle(node);
        if (["hidden", "auto", "scroll", "clip"].includes(style.overflowX)) return true;
      }
      return false;
    };
    for (const element of Array.from(document.body.querySelectorAll("*"))) {
      const rect = element.getBoundingClientRect();
      if (!rect.width || !rect.height) continue;
      const style = getComputedStyle(element);
      if (style.visibility === "hidden" || style.display === "none") continue;
      if (element.closest(".sr-only, .skip")) continue;
      if ((rect.right > vw + 1 || rect.left < -1) && !clipped(element)) {
        const id = `${element.tagName.toLowerCase()}${element.id ? `#${element.id}` : ""}${
          typeof element.className === "string" && element.className ? `.${element.className.trim().split(/\s+/).join(".")}` : ""
        }`;
        result.offenders.push(`${id} [left=${Math.round(rect.left)}, right=${Math.round(rect.right)}]`);
        if (result.offenders.length >= 6) break;
      }
    }
    return result;
  });
}

/** Which fixed bottom bar is showing, and whether the end of the page clears it. */
async function bottomState(page: Page) {
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await page.waitForTimeout(500);
  return page.evaluate(() => {
    const visible = (selector: string) => {
      const element = document.querySelector(selector);
      if (!element) return null;
      const style = getComputedStyle(element);
      const rect = element.getBoundingClientRect();
      if (style.display === "none" || style.visibility === "hidden" || !rect.height) return null;
      return { top: rect.top, bottom: rect.bottom, height: rect.height };
    };
    const nav = visible(".bottom-nav");
    const buy = visible(".buy-bar");
    const confirm = visible(".confirm-bar");
    const bar = nav ?? buy ?? confirm;
    // The last thing a reader can reach: the last line of the footer (the copyright row).
    const footerItems = Array.from(document.querySelectorAll(".site-footer *")).filter((element) => {
      const rect = element.getBoundingClientRect();
      return rect.height > 0 && element.children.length === 0;
    });
    const lowest = footerItems.reduce<{ bottom: number; text: string }>(
      (acc, element) => {
        const rect = element.getBoundingClientRect();
        return rect.bottom > acc.bottom ? { bottom: rect.bottom, text: (element.textContent ?? "").trim().slice(0, 40) } : acc;
      },
      { bottom: -Infinity, text: "" },
    );
    return {
      innerHeight: window.innerHeight,
      nav,
      buy,
      confirm,
      barTop: bar?.top ?? null,
      lastContentBottom: lowest.bottom,
      lastContentText: lowest.text,
      bodyPaddingBottom: getComputedStyle(document.body).paddingBottom,
    };
  });
}

async function productData(request: APIRequestContext, slug: string) {
  const response = await request.get(`${API}/v1/products/${slug}`);
  expect(response.ok()).toBeTruthy();
  return (await response.json()) as {
    product: {
      nameAr: string;
      colors: { id: string; nameAr: string; internalName: string; hex: string }[];
      sizes: string[];
      images: { url: string; variantId: string | null }[];
      variants: { id: string; colorId: string; size: string | null; price: number }[];
    };
    related: { slug: string }[];
  };
}

async function cartCount(page: Page) {
  const header = await page.locator(".site-header a[href='/cart']").getAttribute("aria-label");
  const headerBadge = (await page.locator(".site-header .cart-count").count())
    ? await page.locator(".site-header .cart-count").innerText()
    : "";
  const nav = page.locator(".bottom-nav a[href='/cart'] .bottom-nav-badge");
  const navBadge = (await nav.count()) ? await nav.innerText() : "";
  return { header, headerBadge: amount(headerBadge) || 0, navBadge: amount(navBadge) || 0 };
}

/** Adds one piece from the product page's buy bar, in the given colour and option. */
async function addFromBuyBar(page: Page, slug: string, colourAr?: string, option?: string) {
  await open(page, `/products/${slug}`);
  if (colourAr) await page.getByRole("button", { name: `اختيار لون ${colourAr}`, exact: true }).click();
  if (option) await page.locator(".size-options button", { hasText: option }).click();
  const before = await page.locator(".site-header .cart-count").innerText().catch(() => "0");
  await page.locator(".buy-bar button").click();
  await expect
    .poll(async () => amount(await page.locator(".site-header .cart-count").innerText().catch(() => "0")))
    .toBeGreaterThan(amount(before) || 0);
}

// A transfer screenshot: a valid 8x8 PNG made on the spot.
const TINY_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAEklEQVR4nGP4z8CAFWEXHbQSACj/P8Fu7N9hAAAAAElFTkSuQmCC",
  "base64",
);

// ---------------------------------------------------------------- 1 + 12: every page

const PAGES = [
  { url: "/", nav: true },
  { url: "/products", nav: true },
  ...PRODUCTS.map((product) => ({ url: `/products/${product.slug}`, nav: false })),
  { url: "/cart", nav: true },
  { url: "/checkout", nav: false },
  { url: "/search", nav: true },
  { url: "/wishlist", nav: true },
  { url: "/contact", nav: true },
  { url: "/shipping", nav: true },
  { url: "/this-page-does-not-exist", nav: true },
];

test.describe("every page", () => {
  for (const entry of PAGES) {
    test(`no overflow, no console errors, bottom bar right: ${entry.url}`, async ({ page }, info) => {
      const errors = watchConsole(page);
      const response = await open(page, entry.url);
      if (entry.url === "/this-page-does-not-exist") {
        note(info, "MEASURE", `404 page status ${response?.status()}`);
        expect.soft(response?.status(), "unknown URL answers 404").toBe(404);
      }

      const o = await overflow(page);
      note(info, "MEASURE", `${entry.url} scrollWidth=${o.scrollWidth} innerWidth=${o.innerWidth} body=${o.bodyScrollWidth}`);
      if (o.scrollWidth > o.innerWidth || o.offenders.length)
        note(info, "FINDING", `${entry.url} horizontal overflow: scrollWidth ${o.scrollWidth} > ${o.innerWidth}; offenders: ${o.offenders.join(" | ")}`);
      expect.soft(o.scrollWidth, `${entry.url} scrollWidth <= innerWidth`).toBeLessThanOrEqual(o.innerWidth);

      // 12: bottom navigation shown or hidden, and never over the last content.
      const navVisible = await page.locator(".bottom-nav").isVisible();
      if (navVisible !== entry.nav) note(info, "FINDING", `${entry.url} bottom-nav visible=${navVisible}, expected ${entry.nav}`);
      expect.soft(navVisible, `${entry.url} bottom nav visibility`).toBe(entry.nav);

      const state = await bottomState(page);
      note(
        info,
        "MEASURE",
        `${entry.url} fixed bar top=${state.barTop?.toFixed(1)} (nav=${!!state.nav} buy=${!!state.buy} confirm=${!!state.confirm}), last footer line "${state.lastContentText}" bottom=${state.lastContentBottom.toFixed(1)}, innerHeight=${state.innerHeight}, body padding-bottom=${state.bodyPaddingBottom}`,
      );
      if (state.barTop !== null && state.lastContentBottom > state.barTop + 0.5)
        note(
          info,
          "FINDING",
          `${entry.url} the fixed bottom bar covers the end of the page: last footer line "${state.lastContentText}" ends at ${state.lastContentBottom.toFixed(1)}px but the bar starts at ${state.barTop.toFixed(1)}px (${(state.lastContentBottom - state.barTop).toFixed(1)}px hidden) when scrolled to the very bottom`,
        );
      if (state.barTop !== null)
        expect.soft(state.lastContentBottom, `${entry.url} last content above the fixed bar`).toBeLessThanOrEqual(state.barTop + 0.5);

      await page.waitForTimeout(300);
      if (errors.length) note(info, "FINDING", `${entry.url} console/network errors:\n  ${errors.join("\n  ")}`);
      expect.soft(errors, `${entry.url} console errors`).toEqual([]);
    });
  }
});

// ---------------------------------------------------------------- 2: footer on short pages

test.describe("footer sits at the bottom on short pages", () => {
  for (const url of ["/cart", "/wishlist", "/search?q=xyz"]) {
    test(`footer at bottom: ${url}`, async ({ page }, info) => {
      await open(page, url);
      if (url === "/cart") await expect(page.getByText("سلتكِ تنتظر اختياراتكِ")).toBeVisible();
      const m = await page.evaluate(() => {
        window.scrollTo(0, 0);
        const footer = document.querySelector(".site-footer")!.getBoundingClientRect();
        const nav = document.querySelector(".bottom-nav");
        const navRect = nav && getComputedStyle(nav).display !== "none" ? nav.getBoundingClientRect() : null;
        const doc = document.documentElement.scrollHeight;
        return {
          innerHeight: window.innerHeight,
          docHeight: doc,
          footerTop: footer.top + window.scrollY,
          footerBottom: footer.bottom + window.scrollY,
          navHeight: navRect?.height ?? 0,
          navTop: navRect?.top ?? null,
          bodyPaddingBottom: parseFloat(getComputedStyle(document.body).paddingBottom),
        };
      });
      const pageEnd = Math.max(m.innerHeight, m.docHeight);
      const gap = pageEnd - m.footerBottom; // space under the footer at the very end of the page
      const visibleGap = gap - m.navHeight; // part of it not hidden by the bottom nav
      note(
        info,
        "MEASURE",
        `${url} footerBottom=${m.footerBottom.toFixed(1)} docHeight=${m.docHeight} innerHeight=${m.innerHeight} gap under footer=${gap.toFixed(1)}px (bottom nav ${m.navHeight.toFixed(1)}px, body padding-bottom ${m.bodyPaddingBottom}px) -> visible strip ${visibleGap.toFixed(1)}px`,
      );
      if (m.docHeight > m.innerHeight + 1)
        note(info, "FINDING", `${url} short page still scrolls: document ${m.docHeight}px tall in a ${m.innerHeight}px viewport (${m.docHeight - m.innerHeight}px of scroll on an empty page)`);
      if (visibleGap > 1)
        note(info, "FINDING", `${url} a ${visibleGap.toFixed(1)}px band of page background shows between the footer and the bottom nav`);
      expect.soft(visibleGap, `${url} no visible gap under footer`).toBeLessThanOrEqual(1);
    });
  }
});

// ---------------------------------------------------------------- 3: product cards

test("product cards: no add-to-cart, front+back photos, colour count, tap opens product", async ({ page }, info) => {
  await open(page, "/products");
  const cards = page.locator(".product-card");
  await expect(cards.first()).toBeVisible();
  const count = await cards.count();
  note(info, "MEASURE", `/products shows ${count} product cards`);
  expect.soft(count).toBe(3);

  for (let i = 0; i < count; i++) {
    const card = cards.nth(i);
    const name = (await card.locator(".product-name").innerText()).trim();
    const buttons = await card.locator("button").evaluateAll((list) =>
      list.map((button) => (button.getAttribute("aria-label") ?? button.textContent ?? "").trim()),
    );
    const cartish = buttons.filter((label) => /سلة|السلة|أضيفي|add to/i.test(label) && !/المفضلة/.test(label));
    expect.soft(cartish, `${name}: no add-to-cart button`).toEqual([]);
    const imgs = await card.locator(".product-media img").evaluateAll((list) =>
      list.map((img) => ({ src: (img as HTMLImageElement).getAttribute("src"), ok: (img as HTMLImageElement).naturalWidth > 0 })),
    );
    const hint = (await card.locator(".color-hint").innerText().catch(() => "")).trim();
    const dots = await card.locator(".color-hint-dots i").count();
    const swatches = await card.locator(".swatch, .color-option, .swatches button").count();
    note(info, "MEASURE", `card "${name}": buttons=[${buttons.join(" ; ")}] imgs=${JSON.stringify(imgs)} hint="${hint}" dots=${dots} swatchButtons=${swatches}`);
    expect.soft(imgs.length, `${name}: two photos (front+back)`).toBe(2);
    if (imgs.length === 2) {
      expect.soft(imgs[1]!.src, `${name}: second photo is the back`).toMatch(/-back\./);
      expect.soft(imgs[0]!.src?.replace(/\.\w+$/, "") + "-back", `${name}: front and back of the same colour`).toBe(
        imgs[1]!.src?.replace(/\.\w+$/, ""),
      );
    }
    for (const img of imgs) if (!img.ok) note(info, "FINDING", `/products card "${name}" photo did not load: ${img.src}`);
    expect.soft(latin(hint), `${name}: colour count`).toMatch(/\d+ لون/);
    expect.soft(dots, `${name}: at most 5 colour dots, not all colours`).toBeLessThanOrEqual(5);
    expect.soft(swatches, `${name}: no colour picker buttons on the card`).toBe(0);
  }

  // Tap the photo of the second card.
  const target = cards.nth(1);
  const href = await target.locator(".product-media a").getAttribute("href");
  await target.locator(".product-media a").tap();
  await expect(page).toHaveURL(new RegExp(`${href}$`));
  await expect(page.locator("h1")).toBeVisible();

  // And the text part of a card, on the home page.
  await open(page, "/");
  const homeCard = page.locator(".product-card").first();
  if (await homeCard.count()) {
    const homeHref = await homeCard.locator(".product-info").getAttribute("href");
    await homeCard.locator(".product-name").tap();
    await expect(page).toHaveURL(new RegExp(`${homeHref}$`));
  } else note(info, "MEASURE", "home page shows no .product-card");
});

// ---------------------------------------------------------------- 4: product page

for (const spec of PRODUCTS) {
  test(`product page ${spec.slug}: every colour swaps both photos; options; buy bar`, async ({ page, request }, info) => {
    const { product } = await productData(request, spec.slug);
    expect.soft(product.colors.length, "colour count").toBe(spec.colours);
    await open(page, `/products/${spec.slug}`);

    const colourButtons = page.locator(".color-options .color-option");
    expect.soft(await colourButtons.count(), "colour buttons on the page").toBe(spec.colours);

    const colourOf = (variantId: string | null) => product.variants.find((variant) => variant.id === variantId)?.colorId;
    const problems: string[] = [];
    for (const colour of product.colors) {
      const expected = product.images.filter((image) => colourOf(image.variantId) === colour.id).map((image) => image.url);
      await page.getByRole("button", { name: `اختيار لون ${colour.nameAr}`, exact: true }).click();
      await expect(page.getByRole("button", { name: `اختيار لون ${colour.nameAr}`, exact: true })).toHaveAttribute("aria-pressed", "true");
      const shown = await page.locator(".gallery-pair img").evaluateAll((list) => list.map((img) => img.getAttribute("src")));
      const label = (await page.locator(".pdp-details .label").first().innerText()).trim();
      const bar = (await page.locator(".buy-bar-info").innerText()).replace(/\s+/g, " ").trim();
      if (shown.length < 2) problems.push(`${colour.nameAr}: only ${shown.length} photo(s) shown`);
      if (JSON.stringify(shown.slice(0, 2)) !== JSON.stringify(expected.slice(0, 2)))
        problems.push(`${colour.nameAr}: shows ${JSON.stringify(shown)} expected ${JSON.stringify(expected.slice(0, 2))}`);
      if (shown[0] && shown[1] && shown[1] !== shown[0].replace(/(\.\w+)$/, "-back$1"))
        problems.push(`${colour.nameAr}: front/back pair mismatch ${shown[0]} / ${shown[1]}`);
      if (!label.includes(colour.nameAr)) problems.push(`${colour.nameAr}: colour label reads "${label}"`);
      if (!bar.includes(colour.nameAr)) problems.push(`${colour.nameAr}: buy bar reads "${bar}"`);
    }
    // Photos actually load for the last chosen colour (spot check).
    await page.waitForTimeout(800);
    const broken = await page.locator(".gallery-pair img").evaluateAll((list) =>
      list.filter((img) => (img as HTMLImageElement).complete && (img as HTMLImageElement).naturalWidth === 0).map((img) => img.getAttribute("src")),
    );
    if (broken.length) problems.push(`broken photos: ${broken.join(", ")}`);
    if (problems.length) note(info, "FINDING", `/products/${spec.slug} colour/photo problems:\n  ${problems.join("\n  ")}`);
    else note(info, "MEASURE", `/products/${spec.slug}: all ${product.colors.length} colours swap both photos, the label and the buy bar correctly`);
    expect.soft(problems).toEqual([]);

    // Images of every colour load (HTTP 200) — checked through the API host-independent URL.
    const missing: string[] = [];
    for (const image of product.images) {
      const response = await page.request.get(image.url);
      if (!response.ok()) missing.push(`${image.url} -> ${response.status()}`);
    }
    if (missing.length) note(info, "FINDING", `/products/${spec.slug} photo files missing: ${missing.join(", ")}`);
    expect.soft(missing).toEqual([]);

    // Options change the price.
    const price = async () => amount(await page.locator(".pdp-price span").first().innerText());
    const barPrice = async () => amount(await page.locator(".buy-bar-info b").innerText());
    if (spec.options.length) {
      for (let i = 0; i < spec.options.length; i++) {
        await page.locator(".size-options button", { hasText: spec.options[i]! }).click();
        await expect.poll(price, `price for ${spec.options[i]}`).toBe(spec.prices[i]);
        expect.soft(await barPrice(), `buy bar price for ${spec.options[i]}`).toBe(spec.prices[i]);
        const barText = (await page.locator(".buy-bar-info").innerText()).replace(/\s+/g, " ");
        expect.soft(barText, "buy bar shows the option").toContain(spec.options[i]!);
      }
      note(info, "MEASURE", `/products/${spec.slug}: option prices ${spec.options.join(" / ")} -> ${spec.prices.join(" / ")} confirmed on page and buy bar`);
    } else {
      expect.soft(await page.locator(".size-options button").count(), "no option buttons").toBe(0);
      expect.soft(await price(), "price").toBe(spec.prices[0]);
      expect.soft(await barPrice(), "buy bar price").toBe(spec.prices[0]);
    }

    // The buy bar stays glued to the bottom while scrolling.
    const positions: string[] = [];
    for (const fraction of [0, 0.35, 0.7, 1]) {
      await page.evaluate((f) => window.scrollTo(0, (document.documentElement.scrollHeight - innerHeight) * f), fraction);
      await page.waitForTimeout(350);
      const box = await page.locator(".buy-bar").boundingBox();
      const vh = page.viewportSize()!.height;
      positions.push(`${fraction}: top=${box?.y.toFixed(1)} bottom=${box ? (box.y + box.height).toFixed(1) : "-"} (vh ${vh})`);
      expect.soft(box, "buy bar visible").not.toBeNull();
      if (box) expect.soft(Math.abs(box.y + box.height - vh), `buy bar bottom at viewport bottom (scroll ${fraction})`).toBeLessThanOrEqual(1);
    }
    note(info, "MEASURE", `/products/${spec.slug} buy bar while scrolling: ${positions.join(" | ")}`);

    // Buy-bar text fits on one line at this width (no clipped colour name).
    const clip = await page.locator(".buy-bar-info small").evaluate((el) => ({ scroll: el.scrollWidth, client: el.clientWidth, text: el.textContent }));
    if (clip.scroll > clip.client + 1)
      note(info, "FINDING", `/products/${spec.slug} buy bar colour/option text is truncated: "${clip.text}" needs ${clip.scroll}px, has ${clip.client}px`);
  });
}

test("buy bar adds the exact colour and option to the cart", async ({ page, request }, info) => {
  const { product } = await productData(request, "khimar-french-mudarraj");
  const colour = product.colors[5]!; // not the default colour
  await addFromBuyBar(page, "khimar-french-mudarraj", colour.nameAr, "بالنقاب");
  const barText = (await page.locator(".buy-bar-info").innerText()).replace(/\s+/g, " ");
  expect.soft(amount(barText)).toBe(550);

  // A second piece from another product, default colour.
  const triangular = await productData(request, "khimar-triangular-set");
  const triColour = triangular.product.colors[3]!;
  await addFromBuyBar(page, "khimar-triangular-set", triColour.nameAr);

  await open(page, "/cart");
  const lines = page.locator(".cart-line");
  await expect(lines).toHaveCount(2);
  const texts = (await lines.allInnerTexts()).map((text) => text.replace(/\s+/g, " "));
  note(info, "MEASURE", `cart lines: ${texts.join(" || ")}`);
  const french = texts.find((text) => text.includes(product.nameAr)) ?? "";
  expect.soft(french, "french khimar line has the chosen colour").toContain(colour.nameAr);
  expect.soft(french, "french khimar line has the chosen option").toContain("بالنقاب");
  const tri = texts.find((text) => text.includes(triangular.product.nameAr)) ?? "";
  expect.soft(tri, "triangular line has the chosen colour").toContain(triColour.nameAr);
  // Line totals
  const totals = await lines.locator("strong").allInnerTexts();
  note(info, "MEASURE", `cart line totals: ${totals.map(amount).join(", ")}`);
  expect.soft(totals.map(amount).sort()).toEqual([470, 550]);
});

// ---------------------------------------------------------------- 5: cart

test("cart: + / - / remove, counters, empty state", async ({ page }, info) => {
  await addFromBuyBar(page, "khimar-malaysian-set");
  await open(page, "/cart");
  const line = page.locator(".cart-line").first();
  await expect(line).toBeVisible();
  const qty = async () => amount(await line.locator("output").innerText());
  const counts = async () => cartCount(page);

  expect(await qty()).toBe(1);
  let c = await counts();
  note(info, "MEASURE", `after add: header badge=${c.headerBadge} nav badge=${c.navBadge} header label="${c.header}"`);
  expect.soft(c.headerBadge).toBe(1);
  expect.soft(c.navBadge).toBe(1);

  await line.getByRole("button", { name: "زيادة الكمية" }).click();
  await expect.poll(qty).toBe(2);
  await expect.poll(async () => (await counts()).headerBadge).toBe(2);
  c = await counts();
  expect.soft(c.navBadge, "bottom nav badge after +").toBe(2);
  expect.soft(amount(await line.locator("strong").innerText()), "line total after +").toBe(700);
  const heroCount = amount(await page.locator(".page-hero p").innerText());
  expect.soft(heroCount, "page header item count after +").toBe(2);

  await line.getByRole("button", { name: "تقليل الكمية" }).click();
  await expect.poll(qty).toBe(1);
  await expect.poll(async () => (await counts()).headerBadge).toBe(1);
  expect.soft((await counts()).navBadge, "bottom nav badge after -").toBe(1);

  // "-" at 1: what happens? (remove, or stay at 1)
  await line.getByRole("button", { name: "تقليل الكمية" }).click();
  await page.waitForTimeout(1500);
  const afterMinusAtOne = await page.locator(".cart-line").count();
  note(info, "MEASURE", `pressing "-" at quantity 1 leaves ${afterMinusAtOne} line(s) (no confirmation asked)`);
  if (afterMinusAtOne === 0) {
    note(info, "MEASURE", "minus at 1 removed the line; re-adding to test the trash button");
    await addFromBuyBar(page, "khimar-malaysian-set");
    await open(page, "/cart");
  }

  await page.locator(".cart-line").first().getByRole("button", { name: /^حذف / }).click();
  await expect(page.getByText("سلتكِ تنتظر اختياراتكِ")).toBeVisible();
  await expect.poll(async () => (await counts()).headerBadge).toBe(0);
  c = await counts();
  expect.soft(c.navBadge, "nav badge cleared").toBe(0);
  expect.soft(await page.locator(".site-header .cart-count").count(), "header badge removed").toBe(0);
  note(info, "MEASURE", `after remove: header label="${c.header}" nav badge=${c.navBadge}`);
});

// ---------------------------------------------------------------- 6: checkout UI

test("checkout: totals before/after governorate, payment fees, validation, confirm bar", async ({ page }, info) => {
  await addFromBuyBar(page, "khimar-triangular-set");
  await open(page, "/checkout");
  const total = page.locator(".summary .summary-row.total");
  const barTotal = page.locator(".confirm-bar b");
  await expect(total).toContainText("المجموع لحد دلوقتي");
  expect.soft(amount(await total.locator("strong").innerText()), "total before governorate = subtotal").toBe(470);
  expect.soft(amount(await barTotal.innerText()), "confirm bar before governorate").toBe(470);
  const barLabel = (await page.locator(".confirm-bar small").innerText()).trim();
  note(info, "MEASURE", `before governorate: summary total ${amount(await total.locator("strong").innerText())}, bar "${barLabel}" ${amount(await barTotal.innerText())}`);

  // Confirm bar visible at the bottom, without scrolling and after scrolling.
  for (const where of ["top", "bottom"]) {
    if (where === "bottom") await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await page.waitForTimeout(300);
    const box = await page.locator(".confirm-bar").boundingBox();
    const vh = page.viewportSize()!.height;
    note(info, "MEASURE", `confirm bar at ${where}: y=${box?.y.toFixed(1)} h=${box?.height.toFixed(1)} bottom=${box ? (box.y + box.height).toFixed(1) : "-"} vh=${vh}`);
    expect.soft(box).not.toBeNull();
    if (box) expect.soft(Math.abs(box.y + box.height - vh)).toBeLessThanOrEqual(1);
  }
  await page.evaluate(() => window.scrollTo(0, 0));

  // Validation: submit empty from the confirm bar.
  const urlBefore = page.url();
  await page.locator(".confirm-bar button").click();
  await page.waitForTimeout(800);
  expect.soft(page.url(), "stays on checkout").toBe(urlBefore);
  const validity = await page.evaluate(() =>
    ["name", "phone", "governorate", "area", "address"].map((id) => {
      const field = document.getElementById(id) as HTMLInputElement;
      return { id, valid: field.validity.valid, message: field.validationMessage };
    }),
  );
  const focused = await page.evaluate(() => document.activeElement?.id ?? document.activeElement?.tagName);
  const inPageMessages = await page.locator(".form-error, .field-error, [role=alert]").allInnerTexts();
  note(info, "MEASURE", `empty submit: focused=#${focused}; validity=${JSON.stringify(validity)}; in-page error texts=${JSON.stringify(inPageMessages)}`);
  for (const field of validity) expect.soft(field.valid, `#${field.id} invalid when empty`).toBe(false);
  if (!inPageMessages.length)
    note(
      info,
      "FINDING",
      "/checkout empty submit: only the browser's native validation bubble (\"" +
        (validity[0]?.message ?? "") +
        "\") is used; no Arabic in-page message is rendered next to the fields, and the bubble text follows the browser language, not the store's",
    );
  // Is the focused invalid field visible (not under the sticky header or the confirm bar)?
  const focusBox = await page.locator(`#${focused}`).boundingBox().catch(() => null);
  const header = await page.locator(".site-header").boundingBox();
  const bar = await page.locator(".confirm-bar").boundingBox();
  note(info, "MEASURE", `focused field box y=${focusBox?.y.toFixed(1)} h=${focusBox?.height.toFixed(1)}; header bottom=${header ? (header.y + header.height).toFixed(1) : "-"}; bar top=${bar?.y.toFixed(1)}`);

  // Bad phone.
  await page.fill("#phone", "12345");
  const phoneMessage = await page.$eval("#phone", (el) => (el as HTMLInputElement).validationMessage);
  note(info, "MEASURE", `phone "12345" validation message: "${phoneMessage}"`);
  expect.soft(phoneMessage).not.toBe("");

  // Governorate -> shipping added.
  await page.selectOption("#governorate", "القاهرة");
  await expect(total).toContainText("الإجمالي");
  const shippingRow = page.locator(".summary .summary-row").filter({ hasText: "الشحن" });
  await expect.poll(async () => amount(await shippingRow.innerText())).toBe(55);
  await expect.poll(async () => amount(await total.locator("strong").innerText())).toBe(470 + 55);
  expect.soft(amount(await barTotal.innerText()), "confirm bar total with shipping").toBe(525);
  note(info, "MEASURE", `after القاهرة: shipping ${amount(await shippingRow.innerText())}, total ${amount(await total.locator("strong").innerText())}, bar ${amount(await barTotal.innerText())}`);

  // Payment methods and their fees.
  const options = page.locator(".payment-option");
  const optionTexts = (await options.allInnerTexts()).map((text) => text.replace(/\s+/g, " ").trim());
  note(info, "MEASURE", `payment options: ${optionTexts.join(" || ")}`);
  const expectedFees: Record<string, number> = { "الدفع عند الاستلام": 0, "فودافون كاش": 10, "إنستاباي": 5 };
  for (const [title, fee] of Object.entries(expectedFees)) {
    const option = options.filter({ hasText: title });
    if (!(await option.count())) {
      note(info, "MEASURE", `payment option ${title} not offered`);
      continue;
    }
    await option.click();
    await expect(option.locator("input")).toBeChecked();
    await expect.poll(async () => amount(await total.locator("strong").innerText()), `total with ${title}`).toBe(525 + fee);
    expect.soft(amount(await barTotal.innerText()), `bar total with ${title}`).toBe(525 + fee);
    const feeText = (await option.locator("em").innerText()).trim();
    if (fee) expect.soft(amount(feeText), `${title} fee label`).toBe(fee);
    const feeRow = page.locator(".summary .summary-row").filter({ hasText: `رسوم ${title}` });
    if (fee) expect.soft(amount(await feeRow.innerText()), `${title} fee row`).toBe(fee);
    note(info, "MEASURE", `${title}: label "${feeText}", total ${amount(await total.locator("strong").innerText())}`);
  }
  const o = await overflow(page);
  expect.soft(o.scrollWidth).toBeLessThanOrEqual(o.innerWidth);
});

// ---------------------------------------------------------------- 7: test orders (once)

test("place a COD test order, then a Vodafone Cash order with a transfer screenshot", async ({ page }, info) => {
  test.skip(info.project.name !== PRIMARY, "orders are placed once, on the 390px phone");
  const errors = watchConsole(page);
  const fill = async (suffix: string) => {
    await page.fill("#name", `اختبار آلي ${suffix}`);
    await page.fill("#phone", "01000000099");
    await page.selectOption("#governorate", "القاهرة");
    await page.fill("#area", "مدينة نصر");
    await page.fill("#address", "عنوان اختبار آلي فقط");
  };

  await addFromBuyBar(page, "khimar-malaysian-set");
  await open(page, "/checkout");
  await fill("دفع عند الاستلام");
  await page.locator(".payment-option", { hasText: "الدفع عند الاستلام" }).click();
  await page.locator(".confirm-bar button").click();
  await expect(page).toHaveURL(/\/checkout\/success\?order=/, { timeout: 60_000 });
  await expect(page.getByRole("heading", { name: /شكرًا لاختياركِ/ })).toBeVisible();
  const codNumber = (await page.locator("strong[dir=ltr]").first().innerText()).trim();
  await expect(page.getByText("طلبكِ اتسجل بنجاح")).toBeVisible();
  note(info, "MEASURE", `COD order placed: ${codNumber}`);
  const afterOrder = await cartCount(page);
  expect.soft(afterOrder.headerBadge, "cart empty after order").toBe(0);
  const successBottom = await bottomState(page);
  note(info, "MEASURE", `success page: bottom nav visible=${!!successBottom.nav}`);

  // Vodafone Cash.
  await addFromBuyBar(page, "khimar-triangular-set");
  await open(page, "/checkout");
  const vodafone = page.locator(".payment-option", { hasText: "فودافون كاش" });
  if (!(await vodafone.count())) {
    note(info, "MEASURE", "Vodafone Cash not offered; skipped second order");
    return;
  }
  await fill("فودافون كاش");
  await vodafone.click();
  const expectedTotal = amount(await page.locator(".confirm-bar b").innerText());
  await page.locator(".confirm-bar button").click();
  await expect(page).toHaveURL(/\/checkout\/success\?order=/, { timeout: 60_000 });
  const box = page.locator(".transfer-box");
  await expect(box).toBeVisible();
  const vfNumber = (await page.locator("strong[dir=ltr]").first().innerText()).trim();
  const boxText = (await box.innerText()).replace(/\s+/g, " ");
  note(info, "MEASURE", `Vodafone order ${vfNumber}; transfer box: ${boxText}`);
  expect.soft(amount(boxText.split("المبلغ")[1] ?? ""), "transfer amount equals the checkout total").toBe(expectedTotal);
  expect.soft(boxText).toContain("01000000002");
  await page.locator(".transfer-box input[type=file]").setInputFiles({ name: "transfer.png", mimeType: "image/png", buffer: TINY_PNG });
  const done = page.getByText("وصلتنا صورة التحويل");
  const failed = page.locator(".transfer-box .form-error");
  await expect(done.or(failed)).toBeVisible({ timeout: 30_000 });
  if (await failed.isVisible()) note(info, "FINDING", `Vodafone Cash screenshot upload failed: "${await failed.innerText()}"`);
  expect.soft(await done.isVisible(), "upload success message").toBe(true);
  const o = await overflow(page);
  if (o.scrollWidth > o.innerWidth) note(info, "FINDING", `success page overflow ${o.scrollWidth} > ${o.innerWidth}: ${o.offenders.join(" | ")}`);
  if (errors.length) note(info, "FINDING", `order flow console/network errors:\n  ${errors.join("\n  ")}`);
});

// ---------------------------------------------------------------- 8: reviews

test("reviews: open the form, too-short review is blocked, stars tappable (nothing sent)", async ({ page }, info) => {
  let posted = 0;
  await page.route("**/v1/products/*/reviews", async (route) => {
    if (route.request().method() === "POST") {
      posted++;
      await route.abort();
    } else await route.continue();
  });
  await open(page, "/products/khimar-french-mudarraj");
  const toggle = page.getByRole("button", { name: "اكتبي رأيكِ" });
  await toggle.scrollIntoViewIfNeeded();
  await expect(page.locator("#review-form-panel")).toBeHidden();
  await toggle.tap();
  await expect(page.locator("#review-form-panel")).toBeVisible();
  await expect(page.getByRole("button", { name: "مش دلوقتي" })).toBeVisible();

  // Stars
  const stars = page.locator(".rating-field label");
  await expect(stars).toHaveCount(5);
  const sizes = await stars.evaluateAll((list) => list.map((el) => { const r = el.getBoundingClientRect(); return `${Math.round(r.width)}x${Math.round(r.height)}`; }));
  note(info, "MEASURE", `star tap targets: ${sizes.join(", ")}`);
  for (const size of sizes) {
    const [w, h] = size.split("x").map(Number);
    if (w! < 24 || h! < 24) note(info, "FINDING", `review star tap target only ${size}px (< 24px)`);
  }
  await stars.nth(2).tap();
  await expect(page.locator(".rating-field input[value='3']")).toBeChecked();
  expect.soft(await page.locator(".rating-field label.is-on").count(), "3 stars lit").toBe(3);
  await stars.nth(0).tap();
  await expect(page.locator(".rating-field input[value='1']")).toBeChecked();
  expect.soft(await page.locator(".rating-field label.is-on").count(), "1 star lit").toBe(1);

  // Too short
  await page.locator("#review-name").fill("اختبار آلي");
  await page.locator("#review-comment").fill("قصير");
  await page.locator(".review-form button").filter({ hasText: "إرسال المراجعة" }).click();
  await page.waitForTimeout(800);
  const comment = await page.$eval("#review-comment", (el) => {
    const t = el as HTMLTextAreaElement;
    return { valid: t.validity.valid, tooShort: t.validity.tooShort, message: t.validationMessage };
  });
  const sent = await page.locator(".form-success").count();
  note(info, "MEASURE", `too-short review: ${JSON.stringify(comment)}, POSTs attempted=${posted}, success shown=${sent}`);
  expect.soft(comment.valid, "too-short comment invalid").toBe(false);
  expect.soft(posted, "no review POST").toBe(0);
  expect.soft(sent).toBe(0);
  const inPage = await page.locator(".review-form .form-error").count();
  if (!inPage)
    note(info, "FINDING", `review form too-short comment: only the native browser bubble ("${comment.message}") explains it; no in-page Arabic message saying the minimum is 10 characters`);

  // Close again
  await page.getByRole("button", { name: "مش دلوقتي" }).tap();
  await expect(page.locator("#review-form-panel")).toBeHidden();
});

// ---------------------------------------------------------------- 9: related products

test("قد يعجبكِ أيضًا: counts and links on every product page", async ({ page }, info) => {
  for (const spec of PRODUCTS) {
    await open(page, `/products/${spec.slug}`);
    const section = page.locator("section.related");
    const present = await section.count();
    const links = present ? await section.locator("a.related-item").evaluateAll((list) => list.map((a) => a.getAttribute("href"))) : [];
    const titleVisible = present ? await page.getByRole("heading", { name: "قد يعجبكِ أيضًا" }).isVisible() : false;
    note(info, "MEASURE", `/products/${spec.slug} related: ${links.length} item(s) -> ${JSON.stringify(links)} (heading visible=${titleVisible})`);
    const expected = PRODUCTS.filter((p) => p.slug !== spec.slug).map((p) => `/products/${p.slug}`).sort();
    if (JSON.stringify([...links].sort()) !== JSON.stringify(expected))
      note(info, "FINDING", `/products/${spec.slug} suggests ${JSON.stringify(links)}; expected the other two ${JSON.stringify(expected)}`);
    expect.soft([...links].sort(), `${spec.slug} suggests the other two`).toEqual(expected);
    if (links.includes(`/products/${spec.slug}`)) note(info, "FINDING", `/products/${spec.slug} suggests itself`);
    // Photos load
    const broken = present
      ? await section.locator("img").evaluateAll(async (list) => {
          await Promise.all(list.map((img) => { (img as HTMLImageElement).loading = "eager"; return (img as HTMLImageElement).decode().catch(() => undefined); }));
          return list.filter((img) => (img as HTMLImageElement).naturalWidth === 0).map((img) => img.getAttribute("src"));
        })
      : [];
    if (broken.length) note(info, "FINDING", `/products/${spec.slug} related photos broken: ${broken.join(", ")}`);
  }
  // Each link works.
  await open(page, `/products/${PRODUCTS[0]!.slug}`);
  const first = page.locator("section.related a.related-item").first();
  if (await first.count()) {
    const href = await first.getAttribute("href");
    await first.scrollIntoViewIfNeeded();
    await first.tap();
    await expect(page).toHaveURL(new RegExp(`${href}$`));
    await expect(page.locator("h1")).toBeVisible();
  }
});

// ---------------------------------------------------------------- 10: theme and language

test("night/day persists after reload; language toggle keeps the layout", async ({ page }, info) => {
  await open(page, "/");
  const html = page.locator("html");
  const start = await html.getAttribute("data-theme");
  await page.locator(".theme-btn").tap();
  const flipped = start === "dark" ? "light" : "dark";
  await expect(html).toHaveAttribute("data-theme", flipped);
  await page.reload();
  await settle(page);
  await expect(html).toHaveAttribute("data-theme", flipped);
  const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  note(info, "MEASURE", `theme ${start} -> ${flipped}, after reload ${await html.getAttribute("data-theme")}, body bg ${bg}`);
  // Flash check: theme on the very first paint (set by the inline script).
  const early = await page.evaluate(() => document.documentElement.dataset.theme);
  expect(early).toBe(flipped);
  // Bottom-nav and product page in dark mode: overflow
  for (const url of ["/", "/products/khimar-french-mudarraj"]) {
    await open(page, url);
    const o = await overflow(page);
    expect.soft(o.scrollWidth, `dark ${url} overflow`).toBeLessThanOrEqual(o.innerWidth);
  }
  await open(page, "/");
  await page.locator(".theme-btn").tap();
  await expect(html).toHaveAttribute("data-theme", start ?? "light");

  // Language
  for (const url of ["/", "/products", "/products/khimar-french-mudarraj", "/cart", "/search?q=خمار"]) {
    await open(page, url);
    if ((await html.getAttribute("lang")) !== "en") {
      await page.locator(".lang-btn").tap();
      await expect(html).toHaveAttribute("lang", "en");
    }
    await expect(html).toHaveAttribute("dir", "ltr");
    await page.waitForTimeout(400);
    const o = await overflow(page);
    note(info, "MEASURE", `EN ${url}: scrollWidth=${o.scrollWidth} innerWidth=${o.innerWidth}`);
    if (o.scrollWidth > o.innerWidth || o.offenders.length) note(info, "FINDING", `EN ${url} overflow ${o.scrollWidth}>${o.innerWidth}: ${o.offenders.join(" | ")}`);
    expect.soft(o.scrollWidth, `EN ${url} overflow`).toBeLessThanOrEqual(o.innerWidth);
    // Header still on one row: the side groups don't overlap the logo.
    const overlap = await page.evaluate(() => {
      const logo = document.querySelector(".site-header .brand-logo")!.getBoundingClientRect();
      const sides = Array.from(document.querySelectorAll(".site-header .header-side")).map((el) => el.getBoundingClientRect());
      return sides.some((side) => side.left < logo.right - 1 && side.right > logo.left + 1 && side.top < logo.bottom && side.bottom > logo.top);
    });
    if (overlap) note(info, "FINDING", `EN ${url}: header icons overlap the logo`);
    expect.soft(overlap, `EN ${url} header overlap`).toBe(false);
  }
  // Untranslated Arabic left on the English product page (informational).
  await open(page, "/products/khimar-french-mudarraj");
  const arabicLeft = await page.evaluate(() => {
    const out: string[] = [];
    for (const selector of [".buy-bar", ".pdp-details > .label", ".size-options", ".reviews-block h2", ".review-toggle", ".related h2"]) {
      const element = document.querySelector(selector);
      if (element && /[؀-ۿ]/.test(element.textContent ?? "")) out.push(`${selector}: "${(element.textContent ?? "").replace(/\s+/g, " ").trim().slice(0, 60)}"`);
    }
    return out;
  });
  note(info, "MEASURE", `EN product page, Arabic still shown in: ${arabicLeft.join(" | ") || "none"}`);
  await page.locator(".lang-btn").tap();
  await expect(html).toHaveAttribute("lang", "ar");
  await expect(html).toHaveAttribute("dir", "rtl");
});

// ---------------------------------------------------------------- 11: search

test("search: خمار finds pieces, xyz shows the empty state", async ({ page }, info) => {
  await open(page, "/search");
  await page.locator("#search").fill("خمار");
  await page.locator(".search-box button[type=submit]").tap();
  await expect(page).toHaveURL(/\/search\?q=/);
  await expect(page.locator(".product-card").first()).toBeVisible();
  const found = await page.locator(".product-card").count();
  const countText = await page.locator(".results-count").innerText().catch(() => "");
  note(info, "MEASURE", `search خمار: ${found} cards, "${countText}"`);
  expect.soft(found).toBeGreaterThan(0);

  await open(page, "/search?q=xyz");
  await expect(page.locator(".search-empty")).toBeVisible();
  expect.soft(await page.locator(".product-card").count()).toBe(0);
  note(info, "MEASURE", `search xyz: empty state "${(await page.locator(".search-empty h2").innerText()).trim()}"`);
});

# Using this storefront for another shop / استخدام المتجر لمحل تاني

The storefront is a template: the code is shared, the face is one file.
المتجر قالب: الكود واحد، والشكل في ملف واحد.

## 1. Edit `apps/storefront/brand.config.ts` / عدّل ملف الهوية

| Section | What it controls | بالعربي |
| --- | --- | --- |
| `name`, `nameEn`, `subline`, `tagline` | Logo words, footer tagline, manifest | اسم المحل والسطر اللي تحته والشعار |
| `logo` | Mark beside the name, favicon, app icons, share picture | اللوجو والأيقونات وصورة المشاركة |
| `palette.light` / `palette.dark` | Every colour, day and night (also the phone's status bar) | كل الألوان، نهاري وليلي |
| `fonts` | Font names used as CSS fallbacks (load them in `app/fonts.ts`) | أسماء الخطوط |
| `radius` | Corners: pill buttons, chips, fields, photos, cards, sheets | استدارة الزراير والصور والكروت |
| `shadow` | `soft` / `crisp` / `flat` | نوع الظل |
| `motion` | `lively` / `calm` / `off` (press depth, lift, rise, WhatsApp pulse) | قوة الحركة |
| `seo` | Default title, title template, description | عنوان ووصف جوجل الافتراضي |
| `home` | Hero fallback text, zoomed category, campaign band (image, copy, promises), reviews title, Qur'an band on/off | نصوص الصفحة الرئيسية وشريط الحملة |
| `collectionIntro`, `searchPlaceholder`, `thankYou` | Short copy on the catalogue, search and thank-you pages | نصوص قصيرة |
| `social`, `whatsappGreeting` | Defaults used while the admin's setting is empty | روابط السوشيال الافتراضية |
| `credit` | Footer "Powered by" (or `null`) | سطر Powered by |

What the owner sets in the admin (store name, WhatsApp numbers, social links, SEO titles, hero
text, announcement) still overrides these defaults.
اللي صاحب المحل بيكتبه في لوحة الإدارة بيغلب القيم دي.

## 2. Swap the pictures / بدّل الصور

Put the new files in `apps/storefront/public/brand/` and point `logo` and `home.campaign.image` at
them: a transparent mark (SVG or PNG), a square favicon, 192px and 512px PNG icons, a share
picture (1200×630 is ideal) and the campaign photo (tall, transparent or on a dark background).

## 3. Fonts (only if they change) / الخطوط

Edit the three loaders in `apps/storefront/app/fonts.ts` (any family from `next/font/google`),
keeping the `variable` names, then update `brand.config.ts` → `fonts`.

## 4. Check / راجع

```bash
pnpm --filter @amira/storefront dev     # http://localhost:3000
pnpm typecheck && pnpm --filter @amira/storefront build
```

Look at the home, a category, a product, the cart and the checkout on a phone (390px) and on a
desktop, in day and night mode.

## How it works / إزاي شغال

`lib/brand-css.ts` turns the config into CSS variables (`--paper`, `--plum`, `--r-control`,
`--shadow-2`, `--press-scale`…) that `app/layout.tsx` writes into `<head>` before the first paint.
`app/globals.css` only uses those variables, so it never needs editing for a new shop.
`app/manifest.ts`, the viewport colours and the default SEO also read the config.

Nothing in `apps/api` or `apps/admin` depends on the face, so one API can serve one shop per
deployment unchanged.

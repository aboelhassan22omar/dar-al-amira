/**
 * Adds or updates one real product from catalog/<slug>/ (owner products, 2026-12-09).
 *
 *   catalog/<slug>/product.json   name, copy, price, options, colours, photo list
 *   apps/storefront/public/products/<slug>/manifest.json   the processed photos (catalog/process-photos.py)
 *
 * Run: pnpm --filter @amira/database exec tsx prisma/import-product.ts ../../catalog/<slug>
 * Safe to run again: the product, its colours and variants are updated in place (orders keep their
 * variants); the photos are replaced.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { PrismaClient, ProductStatus } from "@prisma/client";
// Plain TypeScript with no imports, shared with the API: the owner's colour order (calm first).
import { coverColorFor, sortByColorPreference, sortPhotosByColorPreference } from "../../commerce/src/colors";

type Spec = {
  slug: string;
  sku: string;
  category: string;
  nameAr: string;
  nameEn?: string;
  shortDescription: string;
  description: string;
  material?: string | null;
  fabric?: string | null;
  careInstructions?: string | null;
  tags?: string[];
  price: number;
  compareAtPrice?: number | null;
  featured?: boolean;
  /**
   * Where the piece shows on every store list (owner, 2026-12-12: what can sell the most first): 1 is first.
   * Left out (or 0) = not ranked yet: after the ranked pieces, newest first. Real sales take over once
   * there are enough orders (merchandisingOrder in packages/commerce).
   */
  position?: number;
  /** Hidden from the store until the owner sends what is missing (a price, for example). */
  draft?: boolean;
  /** Ignored: stock is not tracked (owner, 2026-12-11). Older product.json files may still carry it. */
  stockPerVariant?: number;
  options: { label: string | null; skuSuffix: string; priceAdjustment: number }[];
  colors: { internalName: string; nameAr: string; nameEn?: string; hex: string }[];
  /**
   * Source photos (file names in photos/, without extension) that carry another shop's watermark
   * («الحور العين», «المحجبات مول»…): kept as references for the generated photos, never shown on the store.
   */
  watermarked?: string[];
};
type Photo = { url: string; width: number; height: number; color: string | null; alt: string };

const folder = path.resolve(process.argv.slice(2).find((arg) => !arg.startsWith("--")) ?? "");
const spec = JSON.parse(readFileSync(path.join(folder, "product.json"), "utf8")) as Spec;
const manifestPath = path.resolve(folder, "../../apps/storefront/public/products", spec.slug, "manifest.json");
const manifest = JSON.parse(readFileSync(manifestPath, "utf8")) as Photo[];
if (!manifest.length) throw new Error(`No processed photos in ${manifestPath}`);
// Another shop's watermark never reaches the store (owner, 2026-12-12).
const watermarked = new Set(spec.watermarked ?? []);
const foreign = manifest.find((photo) => watermarked.has(path.basename(photo.url).replace(/\.[^.]+$/, "")));
if (foreign) throw new Error(`${foreign.url} carries another shop's watermark (product.json "watermarked") and must not be in the store`);
// Calm colours first, loud ones last (owner, 2026-12-12): the first photo is the product's cover.
const colorName = new Map(spec.colors.map((color) => [color.internalName, color.nameAr]));
const photos = sortPhotosByColorPreference(manifest, (photo) =>
  photo.color ? { key: photo.color, nameAr: colorName.get(photo.color) ?? null } : null,
  coverColorFor(spec.slug),
);
const colors = sortByColorPreference(spec.colors, (color) => color.nameAr, coverColorFor(spec.slug));
// Chroma-key sources (_CHROMA_SOURCE_*_DO_NOT_UPLOAD*) are working files, never store photos.
const unshippable = photos.find((photo) => /_CHROMA_SOURCE_|DO_NOT_UPLOAD/.test(photo.url));
if (unshippable) throw new Error(`${unshippable.url} is a chroma-key source and must not be in the store`);

const db = new PrismaClient();

/** --only-new: leave a product that already exists alone (production: the owner edits it in the admin). */
const onlyNew = process.argv.includes("--only-new");

async function main() {
  if (onlyNew && (await db.product.findUnique({ where: { slug: spec.slug }, select: { id: true } }))) {
    console.log(`Kept ${spec.slug}: already in the store`);
    return;
  }
  const category = await db.category.findUnique({ where: { slug: spec.category } });
  if (!category) throw new Error(`Category "${spec.category}" does not exist`);

  const colorIds = new Map<string, string>();
  for (const [position, color] of colors.entries()) {
    const row = await db.color.upsert({
      where: { internalName: color.internalName },
      update: { nameAr: color.nameAr, nameEn: color.nameEn ?? null, hex: color.hex },
      create: { internalName: color.internalName, nameAr: color.nameAr, nameEn: color.nameEn ?? null, hex: color.hex, position },
    });
    colorIds.set(color.internalName, row.id);
  }

  const fields = {
    nameAr: spec.nameAr,
    nameEn: spec.nameEn ?? null,
    sku: spec.sku,
    shortDescription: spec.shortDescription,
    description: spec.description,
    material: spec.material ?? null,
    fabric: spec.fabric ?? null,
    careInstructions: spec.careInstructions ?? null,
    tags: spec.tags ?? [],
    price: spec.price,
    compareAtPrice: spec.compareAtPrice ?? null,
    featured: spec.featured ?? false,
    ...(spec.position !== undefined ? { position: spec.position } : {}),
    status: spec.draft ? ProductStatus.DRAFT : ProductStatus.ACTIVE,
    categoryId: category.id,
    seoTitle: `${spec.nameAr} — دار الأميرة`,
    seoDescription: spec.shortDescription,
  };
  const existing = await db.product.findUnique({ where: { slug: spec.slug } });
  const product = existing
    ? await db.product.update({ where: { id: existing.id }, data: fields })
    : await db.product.create({ data: { ...fields, slug: spec.slug, publishedAt: new Date() } });

  // One variant per colour and option, updated by SKU so past orders keep pointing at theirs.
  const variantByColor = new Map<string, string>();
  const inSpec: string[] = [];
  // A product without options (one price, like a set) gets one variant per colour.
  const options = spec.options.length ? spec.options : [{ label: null as string | null, skuSuffix: "STD", priceAdjustment: 0 }];
  for (const color of colors)
    for (const option of options) {
      const sku = `${spec.sku}-${color.internalName.toUpperCase()}-${option.skuSuffix}`;
      inSpec.push(sku);
      const variant = await db.productVariant.upsert({
        where: { sku },
        update: { colorId: colorIds.get(color.internalName)!, size: option.label, priceAdjustment: option.priceAdjustment, active: true },
        create: {
          productId: product.id,
          colorId: colorIds.get(color.internalName)!,
          size: option.label,
          sku,
          priceAdjustment: option.priceAdjustment,
          // No stock count: the owner hides a sold-out colour (or the product) herself in the admin.
        },
      });
      if (!variantByColor.has(color.internalName)) variantByColor.set(color.internalName, variant.id);
    }

  // A colour or option taken out of product.json stops being sold (kept, not deleted: old orders point at it).
  const retired = await db.productVariant.updateMany({
    where: { productId: product.id, sku: { notIn: inSpec }, active: true },
    data: { active: false },
  });
  if (retired.count) console.log(`Switched off ${retired.count} variants no longer in product.json`);

  // The photos are swapped in one transaction, so the store never shows the product without photos.
  await db.$transaction([
    db.productImage.deleteMany({ where: { productId: product.id } }),
    ...photos.map((photo, position) =>
      db.productImage.create({
      data: {
        productId: product.id,
        variantId: photo.color ? (variantByColor.get(photo.color) ?? null) : null,
        url: photo.url,
        alt: photo.alt,
        width: photo.width,
        height: photo.height,
        position,
      },
      }),
    ),
  ]);

  console.log(`${existing ? "Updated" : "Added"} ${spec.slug}: ${spec.colors.length} colours × ${options.length} options, ${photos.length} photos`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());

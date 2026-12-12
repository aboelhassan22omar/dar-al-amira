import { z } from "zod";
import { toLatinDigits } from "./phone";

export * from "./phone";

/**
 * Every request contract the storefront, the admin app and the API share lives
 * here, so a field can only drift in one place. Money is always integer piastres.
 */

/** Typed the Egyptian way (01xxxxxxxxx); Arabic-Indic digits, spaces and dashes are tidied first. */
export const egyptianPhone = z
  .string()
  .trim()
  .overwrite((value) => toLatinDigits(value).replace(/[\s-]/g, ""))
  .regex(/^(?:\+20|0020|0)?1[0125]\d{8}$/, "أدخلي رقم هاتف مصريًا صحيحًا");

export const money = z.number().int().nonnegative();

export const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(24),
});

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((value) => (value === "" ? undefined : value));

/* ----------------------------------------------------------------- catalogue */

export const productSortValues = [
  // The default: the owner's rank, then real sales once there are enough orders (owner, 2026-12-12).
  "recommended",
  "new",
  "price-asc",
  "price-desc",
  "bestselling",
  "featured",
] as const;

export const productQuerySchema = paginationSchema.extend({
  q: z.string().trim().max(120).optional(),
  category: z.string().trim().max(120).optional(),
  color: z.string().trim().max(60).optional(),
  size: z.string().trim().max(60).optional(),
  minPrice: z.coerce.number().int().nonnegative().optional(),
  maxPrice: z.coerce.number().int().nonnegative().optional(),
  inStock: z
    .union([z.boolean(), z.literal("true"), z.literal("false")])
    .optional()
    .transform((value) => value === true || value === "true"),
  onSale: z
    .union([z.boolean(), z.literal("true"), z.literal("false")])
    .optional()
    .transform((value) => value === true || value === "true"),
  sort: z.enum(productSortValues).default("recommended"),
});

export type ProductQuery = z.infer<typeof productQuerySchema>;

/* ---------------------------------------------------------------------- cart */

export const cartItemSchema = z.object({
  variantId: z.string().min(1),
  quantity: z.number().int().min(0).max(20),
});

export const cartAddressSchema = z.object({
  governorate: z.string().trim().min(2).max(60),
  area: z.string().trim().min(2).max(80).optional(),
});

export const couponCodeSchema = z.object({
  code: z
    .string()
    .trim()
    .min(3)
    .max(40)
    .transform((value) => value.toUpperCase()),
});

/* ------------------------------------------------------------------ checkout */

export const checkoutSchema = z.object({
  cartToken: z.string().min(16),
  name: z.string().trim().min(2).max(100),
  phone: egyptianPhone,
  alternatePhone: egyptianPhone.optional().or(z.literal("")),
  email: z.string().trim().email().max(160).optional().or(z.literal("")),
  governorate: z.string().trim().min(2).max(60),
  area: z.string().trim().min(2).max(80),
  addressLine: z.string().trim().min(8).max(300),
  landmark: optionalText(150),
  notes: optionalText(500),
  /** Who receives the parcel when it is not the buyer. */
  recipientName: optionalText(100),
  paymentMethod: z.enum(["cod", "vodafone_cash", "instapay"]).default("cod"),
  saveAddress: z.boolean().optional(),
});

export const orderLookupSchema = z.object({
  number: z.string().trim().min(6).max(40),
  phone: egyptianPhone,
});

/* ------------------------------------------------------------------- reviews */

export const reviewSchema = z.object({
  customerName: z.string().trim().min(2).max(80),
  rating: z.number().int().min(1).max(5),
  comment: z.string().trim().min(10).max(1000),
  phone: egyptianPhone.optional().or(z.literal("")),
});

/* ------------------------------------------------------------------ accounts */

export const customerRegisterSchema = z.object({
  name: z.string().trim().min(2).max(100),
  phone: egyptianPhone,
  email: z.string().trim().email().max(160).optional().or(z.literal("")),
  password: z.string().min(8).max(200),
});

export const customerLoginSchema = z.object({
  phone: egyptianPhone,
  password: z.string().min(8).max(200),
});

export const addressSchema = z.object({
  name: z.string().trim().min(2).max(100),
  phone: egyptianPhone,
  alternatePhone: egyptianPhone.optional().or(z.literal("")),
  governorate: z.string().trim().min(2).max(60),
  area: z.string().trim().min(2).max(80),
  addressLine: z.string().trim().min(8).max(300),
  landmark: optionalText(150),
});

/* ----------------------------------------------------------------- analytics */

export const analyticsBatchSchema = z.object({
  sessionId: z.string().trim().min(8).max(64),
  events: z
    .array(
      z.object({
        name: z.string().trim().min(2).max(60),
        path: optionalText(300),
        payload: z.record(z.string(), z.unknown()).optional(),
      }),
    )
    .min(1)
    .max(25),
});

/* ------------------------------------------------------------- admin: catalogue */

export const productStatusSchema = z.enum(["DRAFT", "ACTIVE", "ARCHIVED"]);

export const variantInputSchema = z.object({
  id: z.string().optional(),
  colorId: z.string().min(1).nullable().optional(),
  size: z.string().trim().max(40).nullable().optional(),
  sku: z.string().trim().min(3).max(60),
  priceAdjustment: z.number().int().default(0),
  stock: z.number().int().min(0).max(100000).default(0),
  lowStockThreshold: z.number().int().min(0).max(1000).default(3),
  active: z.boolean().default(true),
});

export const imageInputSchema = z.object({
  id: z.string().optional(),
  url: z.string().trim().min(1).max(500),
  alt: z.string().trim().min(2).max(300),
  variantId: z.string().nullable().optional(),
  position: z.number().int().min(0).max(100).default(0),
  neutral: z.boolean().default(false),
  width: z.number().int().positive().nullable().optional(),
  height: z.number().int().positive().nullable().optional(),
});

/**
 * Zod keeps `.default()` through `.partial()`, so a partial schema built from a
 * create schema would quietly send every default on a PATCH - blanking variants,
 * images and flags the editor never touched. The shared fields therefore carry no
 * defaults, and the create schemas add them back explicitly.
 */
const productFields = z.object({
  nameAr: z.string().trim().min(2).max(160),
  nameEn: optionalText(160),
  slug: z
    .string()
    .trim()
    .min(2)
    .max(160)
    .regex(/^[\p{L}\p{N}-]+$/u, "المعرّف يقبل الحروف والأرقام والشرطة فقط"),
  sku: z.string().trim().min(3).max(60),
  categoryId: z.string().min(1),
  shortDescription: z.string().trim().min(10).max(300),
  shortDescriptionEn: optionalText(300),
  description: z.string().trim().min(10).max(4000),
  descriptionEn: optionalText(4000),
  material: optionalText(120),
  fabric: optionalText(120),
  careInstructions: optionalText(600),
  price: money,
  compareAtPrice: money.nullable().optional(),
  cost: money.nullable().optional(),
  status: productStatusSchema,
  featured: z.boolean(),
  bestseller: z.boolean(),
  newArrival: z.boolean(),
  tags: z.array(z.string().trim().min(1).max(40)).max(20),
  seoTitle: optionalText(200),
  seoDescription: optionalText(320),
  position: z.number().int().min(0).max(10000),
  variants: z.array(variantInputSchema).max(60),
  images: z.array(imageInputSchema).max(24),
});

export const productSchema = productFields.extend({
  featured: z.boolean().default(false),
  bestseller: z.boolean().default(false),
  newArrival: z.boolean().default(false),
  tags: z.array(z.string().trim().min(1).max(40)).max(20).default([]),
  position: z.number().int().min(0).max(10000).default(0),
  variants: z.array(variantInputSchema).max(60).default([]),
  images: z.array(imageInputSchema).max(24).default([]),
});

export const productPatchSchema = productFields.partial().extend({
  // Null clears the field from the editor; an omitted field is left as it is.
  material: optionalText(120).nullable(),
  fabric: optionalText(120).nullable(),
});

/** The owner marks a colour (all its variants) or one option of it as sold out, or back in stock. */
export const soldOutSchema = z.object({
  variantIds: z.array(z.string().min(1)).min(1).max(60),
  soldOut: z.boolean(),
});

const categoryFields = z.object({
  nameAr: z.string().trim().min(2).max(120),
  nameEn: optionalText(120),
  slug: z
    .string()
    .trim()
    .min(2)
    .max(120)
    .regex(/^[\p{L}\p{N}-]+$/u, "المعرّف يقبل الحروف والأرقام والشرطة فقط"),
  description: optionalText(600),
  descriptionEn: optionalText(600),
  imageUrl: optionalText(500),
  icon: optionalText(60),
  accent: optionalText(20),
  parentId: z.string().nullable().optional(),
  position: z.number().int().min(0).max(1000),
  published: z.boolean(),
  featured: z.boolean(),
  showInNav: z.boolean(),
});

export const categorySchema = categoryFields.extend({
  position: z.number().int().min(0).max(1000).default(0),
  published: z.boolean().default(false),
  featured: z.boolean().default(false),
  showInNav: z.boolean().default(true),
});

export const categoryPatchSchema = categoryFields.partial();

export const reorderSchema = z.object({
  order: z.array(z.object({ id: z.string().min(1), position: z.number().int().min(0) })).max(200),
});

const colorFields = z.object({
  nameAr: z.string().trim().min(2).max(60),
  nameEn: optionalText(60),
  internalName: z
    .string()
    .trim()
    .min(2)
    .max(60)
    .regex(/^[a-z0-9-]+$/, "المعرّف الداخلي بحروف لاتينية صغيرة وشرطات"),
  hex: z
    .string()
    .trim()
    .regex(/^#[0-9a-fA-F]{6}$/, "أدخلي لونًا بصيغة #RRGGBB"),
  textureUrl: optionalText(500),
  position: z.number().int().min(0).max(1000),
});

export const colorSchema = colorFields.extend({
  position: z.number().int().min(0).max(1000).default(0),
});

export const colorPatchSchema = colorFields.partial();

export const stockAdjustmentSchema = z.object({
  variantId: z.string().min(1),
  stock: z.number().int().min(0).max(100000),
  lowStockThreshold: z.number().int().min(0).max(1000).optional(),
});

/* ---------------------------------------------------------- admin: marketing */

const couponFields = z.object({
  code: z
    .string()
    .trim()
    .min(3)
    .max(40)
    .regex(/^[A-Za-z0-9_-]+$/, "الكود بحروف وأرقام بدون مسافات")
    .transform((value) => value.toUpperCase()),
  type: z.enum(["PERCENT", "FIXED"]),
  /** PERCENT: whole percent, 1-100. FIXED: piastres off the eligible total. */
  value: z.number().int().positive().max(1_000_000),
  minCartValue: money.nullable().optional(),
  startsAt: z.coerce.date().nullable().optional(),
  endsAt: z.coerce.date().nullable().optional(),
  usageLimit: z.number().int().positive().max(1_000_000).nullable().optional(),
  perCustomerLimit: z.number().int().positive().max(1000).nullable().optional(),
  active: z.boolean(),
  productIds: z.array(z.string().min(1)).max(200),
  categoryIds: z.array(z.string().min(1)).max(100),
});

export const couponSchema = couponFields.extend({
  active: z.boolean().default(true),
  productIds: z.array(z.string().min(1)).max(200).default([]),
  categoryIds: z.array(z.string().min(1)).max(100).default([]),
});

export const couponPatchSchema = couponFields.partial();

export const reviewModerationSchema = z.object({
  status: z.enum(["PENDING", "APPROVED", "REJECTED", "HIDDEN"]),
});

/* ------------------------------------------------------------ admin: orders */

export const orderStatusValues = [
  "PENDING",
  "CONFIRMED",
  "PREPARING",
  "SHIPPED",
  "DELIVERED",
  "CANCELLED",
  "RETURNED",
] as const;

export const orderStatusSchema = z.enum(orderStatusValues);

export const orderStatusUpdateSchema = z.object({
  status: orderStatusSchema,
  note: optionalText(300),
});

export const orderNotesSchema = z.object({
  internalNotes: z.string().trim().max(2000),
});

export const orderQuerySchema = paginationSchema.extend({
  status: orderStatusSchema.optional(),
  q: z.string().trim().max(80).optional(),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
});

/* ---------------------------------------------------------- admin: settings */

export const shippingZoneSchema = z.object({
  id: z.string().trim().min(1).max(60),
  name: z.string().trim().min(2).max(80),
  governorates: z.array(z.string().trim().min(2).max(60)).min(1).max(40),
  areas: z.array(z.string().trim().min(2).max(80)).max(200).default([]),
  rate: money,
  minDays: z.number().int().min(1).max(60),
  maxDays: z.number().int().min(1).max(90),
  active: z.boolean().default(true),
});

export const storeSettingsSchema = z.object({
  name: z.string().trim().min(2).max(120).default("دار الأميرة"),
  nameEn: z.string().trim().max(120).default("Dar Al-Amira"),
  currency: z.string().trim().min(2).max(8).default("EGP"),
  /** Contact channels stay empty until the owner confirms a verified number. */
  whatsapp: z.string().trim().max(20).default(""),
  whatsappSecondary: z.string().trim().max(20).default(""),
  /** Kept for old saved settings; WhatsApp is the only contact channel (owner, 2026-12-11), so nothing shows it. */
  phone: z.string().trim().max(20).default(""),
  email: z.string().trim().max(160).default(""),
  facebook: z.string().trim().max(300).default(""),
  /** Optional: shown in the footer and on the contact page only when set. */
  instagram: z.string().trim().max(300).default(""),
  tiktok: z.string().trim().max(300).default(""),
});

export const announcementSettingsSchema = z.object({
  active: z.boolean().default(false),
  textAr: z.string().trim().max(180).default(""),
  textEn: z.string().trim().max(180).default(""),
});

export const shippingSettingsSchema = z.object({
  defaultRate: money,
  freeThreshold: money,
  /** The shipping offer: piastres off every zone's price, shown struck through at checkout. */
  discount: money.default(0),
  /** Order-value tiers: from minSubtotal (piastres, pieces before shipping) shipping is percent% off (100 = free). */
  tiers: z
    .array(z.object({ minSubtotal: money, percent: z.number().int().min(1).max(100) }))
    .max(5)
    .default([]),
  currency: z.string().trim().min(2).max(8).default("EGP"),
  zones: z.array(shippingZoneSchema).max(60).default([]),
});

export const homepageSettingsSchema = z.object({
  heroEyebrow: z.string().trim().max(80).default(""),
  heroEyebrowEn: z.string().trim().max(80).default(""),
  heroTitle: z.string().trim().max(120).default(""),
  heroTitleEn: z.string().trim().max(120).default(""),
  heroBody: z.string().trim().max(400).default(""),
  heroBodyEn: z.string().trim().max(400).default(""),
  sections: z
    .object({
      categories: z.boolean().default(true),
      featured: z.boolean().default(true),
      bestsellers: z.boolean().default(true),
      newArrivals: z.boolean().default(true),
      editorial: z.boolean().default(true),
      reassurance: z.boolean().default(true),
    })
    .default({
      categories: true,
      featured: true,
      bestsellers: true,
      newArrivals: true,
      editorial: true,
      reassurance: true,
    }),
});

export const seoSettingsSchema = z.object({
  titleTemplate: z.string().trim().max(120).default("%s | دار الأميرة"),
  defaultTitle: z.string().trim().max(160).default("دار الأميرة"),
  defaultDescription: z.string().trim().max(320).default(""),
});

/**
 * How customers pay (owner, 2026-12-09). Fees are in piasters and added to the order total.
 * Vodafone Cash and InstaPay are manual transfers: the customer uploads a screenshot and the owner
 * confirms it in the admin.
 */
const payMethod = <T extends z.ZodRawShape>(enabled: boolean, extra: T) =>
  z.object({ enabled: z.boolean().default(enabled), fee: z.number().int().min(0).max(1_000_000).default(0), ...extra });
export const paymentSettingsSchema = z.object({
  cod: payMethod(true, {}).default({ enabled: true, fee: 0 }),
  vodafoneCash: payMethod(false, { number: z.string().trim().max(20).default("") }).default({ enabled: false, fee: 0, number: "" }),
  instapay: payMethod(false, { address: z.string().trim().max(120).default("") }).default({ enabled: false, fee: 0, address: "" }),
}).refine(
  // With every method off nobody could place an order.
  (payment) =>
    payment.cod.enabled ||
    (payment.vodafoneCash.enabled && payment.vodafoneCash.number !== "") ||
    (payment.instapay.enabled && payment.instapay.address !== ""),
  { message: "لازم طريقة دفع واحدة على الأقل تبقى شغالة (ولو تحويل، اكتبي الرقم أو العنوان)", path: ["cod", "enabled"] },
);

export const settingsSchema = z.object({
  store: storeSettingsSchema,
  announcement: announcementSettingsSchema,
  shipping: shippingSettingsSchema,
  homepage: homepageSettingsSchema,
  seo: seoSettingsSchema,
  payment: paymentSettingsSchema,
});

export const settingsPatchSchema = settingsSchema.partial();

export type StoreSettings = z.infer<typeof storeSettingsSchema>;
export type AnnouncementSettings = z.infer<typeof announcementSettingsSchema>;
export type ShippingSettings = z.infer<typeof shippingSettingsSchema>;
export type HomepageSettings = z.infer<typeof homepageSettingsSchema>;
export type SeoSettings = z.infer<typeof seoSettingsSchema>;
export type PaymentSettings = z.infer<typeof paymentSettingsSchema>;
export type PaymentMethod = "cod" | "vodafone_cash" | "instapay";
export type ShippingZone = z.infer<typeof shippingZoneSchema>;

/* ------------------------------------------------------------- admin: media */

export const mediaUploadSchema = z.object({
  key: z
    .string()
    .trim()
    .regex(
      /^[a-zA-Z0-9/_-]+\.(?:jpe?g|png|webp|avif)$/,
      "المسار يقبل الحروف اللاتينية والأرقام والشرطات وامتدادًا للصور",
    ),
  mimeType: z.enum(["image/jpeg", "image/png", "image/webp", "image/avif"]),
  size: z.number().int().positive().max(12_000_000),
});

export const mediaRegisterSchema = mediaUploadSchema.extend({
  originalName: z.string().trim().min(1).max(200),
  url: z.string().trim().min(1).max(500),
  alt: z.string().trim().max(300).default(""),
  width: z.number().int().positive().nullable().optional(),
  height: z.number().int().positive().nullable().optional(),
});

export const mediaPatchSchema = z.object({
  alt: z.string().trim().max(300),
});

/* ------------------------------------------------------------ admin: import */

export const importModeSchema = z.object({
  mode: z.enum(["dry-run", "confirm"]).default("dry-run"),
  csv: z.string().min(10).max(2_000_000),
});

/** One row of `docs/sample-product-import.csv`. */
export const importRowSchema = z.object({
  nameAr: z.string().trim().min(2).max(160),
  nameEn: z.string().trim().max(160).optional(),
  slug: z.string().trim().max(160).optional(),
  sku: z.string().trim().min(3).max(60),
  categorySlug: z.string().trim().min(2).max(120),
  price: z.coerce.number().int().nonnegative(),
  compareAtPrice: z.coerce.number().int().nonnegative().optional(),
  shortDescription: z.string().trim().min(10).max(300),
  description: z.string().trim().min(10).max(4000),
  status: productStatusSchema.default("DRAFT"),
  colors: z.string().trim().max(300).optional(),
  stock: z.coerce.number().int().min(0).max(100000).default(0),
  tags: z.string().trim().max(300).optional(),
});

import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { productSuggestions, sortByColorPreference, stockState } from "@amira/commerce";
import { prisma, ProductStatus, type Prisma } from "@amira/database";
import { createStorage } from "@amira/storage";
import {
  categoryPatchSchema,
  categorySchema,
  colorPatchSchema,
  colorSchema,
  mediaPatchSchema,
  mediaRegisterSchema,
  mediaUploadSchema,
  paginationSchema,
  productPatchSchema,
  productSchema,
  productStatusSchema,
  reorderSchema,
  soldOutSchema,
  stockAdjustmentSchema,
} from "@amira/validation";
import { recordAudit } from "../lib/audit.js";
import { badRequest, conflict, notFound } from "../lib/errors.js";
import { MANAGERS, requireAdmin, requireRole } from "../lib/session.js";

const idParam = z.object({ id: z.string().min(1) });

const adminProductInclude = {
  category: true,
  images: { orderBy: { position: "asc" } },
  variants: { orderBy: { sku: "asc" }, include: { color: true } },
  _count: { select: { orderItems: true, reviews: true } },
} satisfies Prisma.ProductInclude;

type AdminProductRow = Prisma.ProductGetPayload<{
  include: typeof adminProductInclude;
}>;

const toAdminProduct = (product: AdminProductRow) => ({
  ...product,
  totalStock: product.variants.reduce((sum, variant) => sum + variant.stock, 0),
  lowStockVariants: product.variants.filter(
    (variant) =>
      variant.active && stockState(variant.stock, variant.lowStockThreshold) !== "in-stock",
  ).length,
  soldCount: product._count.orderItems,
  /** The product's colours in the order the store shows them (calm first, owner 2026-12-12). */
  colorOrder: storeColorOrder(product),
});

/** Colour ids in the store's order: by the product's photos, then calm colours first, loud ones last. */
function storeColorOrder(product: AdminProductRow): string[] {
  const colors = new Map<string, { id: string; nameAr: string }>();
  for (const image of product.images) {
    const color = product.variants.find((variant) => variant.id === image.variantId)?.color;
    if (color && !colors.has(color.id)) colors.set(color.id, color);
  }
  for (const variant of product.variants) if (variant.color && !colors.has(variant.color.id)) colors.set(variant.color.id, variant.color);
  return sortByColorPreference([...colors.values()], (color) => color.nameAr).map((color) => color.id);
}

export async function registerAdminCatalogRoutes(app: FastifyInstance) {
  /* ------------------------------------------------------------- products */

  app.get("/v1/admin/products", async (request) => {
    await requireAdmin(request);
    const query = paginationSchema
      .extend({
        q: z.string().trim().max(120).optional(),
        status: productStatusSchema.optional(),
        category: z.string().trim().max(120).optional(),
        lowStock: z.coerce.boolean().optional(),
      })
      .parse(request.query);

    const where: Prisma.ProductWhereInput = {};
    if (query.status) where.status = query.status;
    if (query.category) where.category = { slug: query.category };
    if (query.q)
      where.OR = [
        { nameAr: { contains: query.q, mode: "insensitive" } },
        { nameEn: { contains: query.q, mode: "insensitive" } },
        { sku: { contains: query.q, mode: "insensitive" } },
        { slug: { contains: query.q, mode: "insensitive" } },
      ];

    const [items, total] = await Promise.all([
      prisma.product.findMany({
        where,
        include: adminProductInclude,
        orderBy: [{ updatedAt: "desc" }],
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
      prisma.product.count({ where }),
    ]);

    const mapped = items.map(toAdminProduct);
    return {
      items: query.lowStock
        ? mapped.filter((product) => product.lowStockVariants > 0)
        : mapped,
      total,
      page: query.page,
      pages: Math.max(1, Math.ceil(total / query.limit)),
    };
  });

  /** Near-zero-typing authoring: one name yields slug, SKU, SEO and copy drafts. */
  app.get("/v1/admin/products/suggest", async (request) => {
    await requireRole(request, MANAGERS);
    const { name } = z
      .object({ name: z.string().trim().min(2).max(160) })
      .parse(request.query);
    const count = await prisma.product.count();
    const suggestion = productSuggestions(name, count + 1);
    // A suggested slug or SKU that already exists is nudged until it is free.
    let slug = suggestion.slug;
    let attempt = 2;
    while (await prisma.product.findUnique({ where: { slug } })) {
      slug = `${suggestion.slug}-${attempt}`;
      attempt += 1;
    }
    let sku = suggestion.sku;
    let skuAttempt = count + 2;
    while (await prisma.product.findUnique({ where: { sku } })) {
      sku = `MA-${String(skuAttempt).padStart(5, "0")}`;
      skuAttempt += 1;
    }
    return { ...suggestion, slug, sku };
  });

  app.get("/v1/admin/products/:id", async (request) => {
    await requireAdmin(request);
    const { id } = idParam.parse(request.params);
    const product = await prisma.product.findUnique({
      where: { id },
      include: adminProductInclude,
    });
    if (!product) throw notFound("المنتج غير موجود", "PRODUCT_NOT_FOUND");
    return { product: toAdminProduct(product) };
  });

  app.post("/v1/admin/products", async (request, reply) => {
    const actor = await requireRole(request, MANAGERS);
    const body = productSchema.parse(request.body);

    const category = await prisma.category.findUnique({
      where: { id: body.categoryId },
    });
    if (!category) throw badRequest("القسم غير موجود", "CATEGORY_NOT_FOUND");
    if (await prisma.product.findUnique({ where: { slug: body.slug } }))
      throw conflict("هذا المعرّف مستخدم بالفعل", "SLUG_TAKEN");
    if (await prisma.product.findUnique({ where: { sku: body.sku } }))
      throw conflict("هذا الكود مستخدم بالفعل", "SKU_TAKEN");

    const product = await prisma.$transaction(async (tx) => {
      const created = await tx.product.create({
        data: {
          nameAr: body.nameAr,
          nameEn: body.nameEn ?? null,
          slug: body.slug,
          sku: body.sku,
          categoryId: body.categoryId,
          shortDescription: body.shortDescription,
          shortDescriptionEn: body.shortDescriptionEn ?? null,
          description: body.description,
          descriptionEn: body.descriptionEn ?? null,
          material: body.material ?? null,
          fabric: body.fabric ?? null,
          careInstructions: body.careInstructions ?? null,
          price: body.price,
          compareAtPrice: body.compareAtPrice ?? null,
          cost: body.cost ?? null,
          status: body.status,
          featured: body.featured,
          bestseller: body.bestseller,
          newArrival: body.newArrival,
          tags: body.tags,
          seoTitle: body.seoTitle ?? null,
          seoDescription: body.seoDescription ?? null,
          position: body.position,
          isDemo: false,
          publishedAt: body.status === "ACTIVE" ? new Date() : null,
        },
      });

      for (const variant of body.variants)
        await tx.productVariant.create({
          data: {
            productId: created.id,
            colorId: variant.colorId ?? null,
            size: variant.size ?? null,
            sku: variant.sku,
            priceAdjustment: variant.priceAdjustment,
            stock: variant.stock,
            lowStockThreshold: variant.lowStockThreshold,
            active: variant.active,
          },
        });

      for (const image of body.images)
        await tx.productImage.create({
          data: {
            productId: created.id,
            url: image.url,
            alt: image.alt,
            position: image.position,
            neutral: image.neutral,
            variantId: image.variantId ?? null,
            width: image.width ?? null,
            height: image.height ?? null,
          },
        });

      await recordAudit(
        request,
        actor,
        {
          action: "product.created",
          targetType: "Product",
          targetId: created.id,
          metadata: { slug: created.slug, status: created.status },
        },
        tx,
      );
      return created;
    });

    const full = await prisma.product.findUniqueOrThrow({
      where: { id: product.id },
      include: adminProductInclude,
    });
    return reply.status(201).send({ product: toAdminProduct(full) });
  });

  app.patch("/v1/admin/products/:id", async (request) => {
    const actor = await requireRole(request, MANAGERS);
    const { id } = idParam.parse(request.params);
    const body = productPatchSchema.parse(request.body);
    const existing = await prisma.product.findUnique({
      where: { id },
      include: { variants: true, images: true },
    });
    if (!existing) throw notFound("المنتج غير موجود", "PRODUCT_NOT_FOUND");

    if (body.slug && body.slug !== existing.slug) {
      const clash = await prisma.product.findUnique({ where: { slug: body.slug } });
      if (clash) throw conflict("هذا المعرّف مستخدم بالفعل", "SLUG_TAKEN");
    }
    if (body.sku && body.sku !== existing.sku) {
      const clash = await prisma.product.findUnique({ where: { sku: body.sku } });
      if (clash) throw conflict("هذا الكود مستخدم بالفعل", "SKU_TAKEN");
    }

    await prisma.$transaction(async (tx) => {
      const data: Prisma.ProductUpdateInput = {};
      if (body.nameAr !== undefined) data.nameAr = body.nameAr;
      if (body.nameEn !== undefined) data.nameEn = body.nameEn ?? null;
      if (body.slug !== undefined) data.slug = body.slug;
      if (body.sku !== undefined) data.sku = body.sku;
      if (body.categoryId !== undefined)
        data.category = { connect: { id: body.categoryId } };
      if (body.shortDescription !== undefined)
        data.shortDescription = body.shortDescription;
      if (body.shortDescriptionEn !== undefined)
        data.shortDescriptionEn = body.shortDescriptionEn ?? null;
      if (body.description !== undefined) data.description = body.description;
      if (body.descriptionEn !== undefined)
        data.descriptionEn = body.descriptionEn ?? null;
      if (body.material !== undefined) data.material = body.material ?? null;
      if (body.fabric !== undefined) data.fabric = body.fabric ?? null;
      if (body.careInstructions !== undefined)
        data.careInstructions = body.careInstructions ?? null;
      if (body.price !== undefined) data.price = body.price;
      if (body.compareAtPrice !== undefined)
        data.compareAtPrice = body.compareAtPrice ?? null;
      if (body.cost !== undefined) data.cost = body.cost ?? null;
      if (body.featured !== undefined) data.featured = body.featured;
      if (body.bestseller !== undefined) data.bestseller = body.bestseller;
      if (body.newArrival !== undefined) data.newArrival = body.newArrival;
      if (body.tags !== undefined) data.tags = body.tags;
      if (body.seoTitle !== undefined) data.seoTitle = body.seoTitle ?? null;
      if (body.seoDescription !== undefined)
        data.seoDescription = body.seoDescription ?? null;
      if (body.position !== undefined) data.position = body.position;
      if (body.status !== undefined) {
        data.status = body.status;
        // publishedAt is the date the product first went live and is what the
        // "newest" sort relies on, so it is stamped once and then left alone.
        if (body.status === "ACTIVE" && !existing.publishedAt)
          data.publishedAt = new Date();
      }
      await tx.product.update({ where: { id }, data });

      if (body.variants) {
        const keptIds = body.variants
          .map((variant) => variant.id)
          .filter((value): value is string => Boolean(value));
        const removable = existing.variants.filter(
          (variant) => !keptIds.includes(variant.id),
        );
        for (const variant of removable) {
          const used = await tx.orderItem.count({ where: { variantId: variant.id } });
          // A variant that appears on an order stays for the record and is only
          // deactivated, so order history keeps resolving.
          if (used)
            await tx.productVariant.update({
              where: { id: variant.id },
              data: { active: false },
            });
          else await tx.productVariant.delete({ where: { id: variant.id } });
        }
        for (const variant of body.variants) {
          const payload = {
            colorId: variant.colorId ?? null,
            size: variant.size ?? null,
            sku: variant.sku,
            priceAdjustment: variant.priceAdjustment,
            stock: variant.stock,
            lowStockThreshold: variant.lowStockThreshold,
            active: variant.active,
          };
          if (variant.id)
            await tx.productVariant.update({
              where: { id: variant.id },
              data: payload,
            });
          else
            await tx.productVariant.create({
              data: { ...payload, productId: id },
            });
        }
      }

      if (body.images) {
        const keptIds = body.images
          .map((image) => image.id)
          .filter((value): value is string => Boolean(value));
        await tx.productImage.deleteMany({
          where: { productId: id, id: { notIn: keptIds } },
        });
        for (const image of body.images) {
          const payload = {
            url: image.url,
            alt: image.alt,
            position: image.position,
            neutral: image.neutral,
            variantId: image.variantId ?? null,
            width: image.width ?? null,
            height: image.height ?? null,
          };
          if (image.id)
            await tx.productImage.update({ where: { id: image.id }, data: payload });
          else await tx.productImage.create({ data: { ...payload, productId: id } });
        }
      }

      await recordAudit(
        request,
        actor,
        {
          action: "product.updated",
          targetType: "Product",
          targetId: id,
          metadata: { fields: Object.keys(body) },
        },
        tx,
      );
    });

    const full = await prisma.product.findUniqueOrThrow({
      where: { id },
      include: adminProductInclude,
    });
    return { product: toAdminProduct(full) };
  });

  app.delete("/v1/admin/products/:id", async (request) => {
    const actor = await requireRole(request, MANAGERS);
    const { id } = idParam.parse(request.params);
    const sold = await prisma.orderItem.count({ where: { productId: id } });
    if (sold) {
      // Deleting would break existing orders, so the product is archived instead
      // and disappears from the storefront without losing history.
      await prisma.product.update({
        where: { id },
        data: { status: ProductStatus.ARCHIVED },
      });
      await recordAudit(request, actor, {
        action: "product.archived",
        targetType: "Product",
        targetId: id,
        metadata: { reason: "has_orders", orderItems: sold },
      });
      return {
        ok: true,
        archived: true,
        message: "المنتج مرتبط بطلبات، فتم أرشفته بدل حذفه",
      };
    }
    await prisma.product.delete({ where: { id } });
    await recordAudit(request, actor, {
      action: "product.deleted",
      targetType: "Product",
      targetId: id,
    });
    return { ok: true, archived: false };
  });

  /**
   * The owner marks a colour (every variant of it) or a single option as sold out, or back in
   * stock. The variant stays in the catalogue: the storefront shows it struck through and the
   * cart and checkout refuse it.
   */
  app.patch("/v1/admin/products/:id/sold-out", async (request) => {
    const actor = await requireAdmin(request);
    const { id } = idParam.parse(request.params);
    const body = soldOutSchema.parse(request.body);
    const product = await prisma.product.findUnique({
      where: { id },
      select: { id: true, variants: { select: { id: true } } },
    });
    if (!product) throw notFound("المنتج غير موجود", "PRODUCT_NOT_FOUND");
    const own = new Set(product.variants.map((variant) => variant.id));
    const variantIds = [...new Set(body.variantIds)];
    if (variantIds.some((variantId) => !own.has(variantId)))
      throw badRequest("اللون ده مش تبع المنتج ده", "VARIANT_NOT_IN_PRODUCT");

    const variants = await prisma.$transaction(async (tx) => {
      await tx.productVariant.updateMany({
        where: { id: { in: variantIds }, productId: id },
        data: { soldOut: body.soldOut },
      });
      await recordAudit(
        request,
        actor,
        {
          action: body.soldOut ? "product.variants_sold_out" : "product.variants_restocked",
          targetType: "Product",
          targetId: id,
          metadata: { variantIds },
        },
        tx,
      );
      return tx.productVariant.findMany({
        where: { id: { in: variantIds } },
        select: { id: true, sku: true, colorId: true, size: true, active: true, soldOut: true },
        orderBy: { sku: "asc" },
      });
    });
    return { variants };
  });

  app.post("/v1/admin/products/:id/duplicate", async (request, reply) => {
    const actor = await requireRole(request, MANAGERS);
    const { id } = idParam.parse(request.params);
    const source = await prisma.product.findUnique({
      where: { id },
      include: { variants: true, images: true },
    });
    if (!source) throw notFound("المنتج غير موجود", "PRODUCT_NOT_FOUND");

    const count = await prisma.product.count();
    let slug = `${source.slug}-نسخة`;
    let attempt = 2;
    while (await prisma.product.findUnique({ where: { slug } })) {
      slug = `${source.slug}-نسخة-${attempt}`;
      attempt += 1;
    }
    const sku = `MA-${String(count + 1).padStart(5, "0")}-C`;

    const created = await prisma.product.create({
      data: {
        nameAr: `${source.nameAr} (نسخة)`,
        nameEn: source.nameEn,
        slug,
        sku,
        categoryId: source.categoryId,
        shortDescription: source.shortDescription,
        shortDescriptionEn: source.shortDescriptionEn,
        description: source.description,
        descriptionEn: source.descriptionEn,
        material: source.material,
        fabric: source.fabric,
        careInstructions: source.careInstructions,
        price: source.price,
        compareAtPrice: source.compareAtPrice,
        cost: source.cost,
        status: ProductStatus.DRAFT,
        tags: source.tags,
        position: source.position,
        variants: {
          create: source.variants.map((variant, index) => ({
            colorId: variant.colorId,
            size: variant.size,
            sku: `${sku}-${index + 1}`,
            priceAdjustment: variant.priceAdjustment,
            stock: 0,
            lowStockThreshold: variant.lowStockThreshold,
            active: variant.active,
            soldOut: variant.soldOut,
          })),
        },
        images: {
          create: source.images
            .filter((image) => image.variantId === null)
            .map((image) => ({
              url: image.url,
              alt: image.alt,
              position: image.position,
              neutral: image.neutral,
            })),
        },
      },
      include: adminProductInclude,
    });
    await recordAudit(request, actor, {
      action: "product.duplicated",
      targetType: "Product",
      targetId: created.id,
      metadata: { from: id },
    });
    return reply.status(201).send({ product: toAdminProduct(created) });
  });

  /* ----------------------------------------------------------- categories */

  app.get("/v1/admin/categories", async (request) => {
    await requireAdmin(request);
    const categories = await prisma.category.findMany({
      orderBy: { position: "asc" },
      include: { _count: { select: { products: true, children: true } } },
    });
    return { categories };
  });

  app.post("/v1/admin/categories", async (request, reply) => {
    const actor = await requireRole(request, MANAGERS);
    const body = categorySchema.parse(request.body);
    if (await prisma.category.findUnique({ where: { slug: body.slug } }))
      throw conflict("هذا المعرّف مستخدم بالفعل", "SLUG_TAKEN");
    const category = await prisma.category.create({
      data: {
        nameAr: body.nameAr,
        nameEn: body.nameEn ?? null,
        slug: body.slug,
        description: body.description ?? null,
        descriptionEn: body.descriptionEn ?? null,
        imageUrl: body.imageUrl ?? null,
        icon: body.icon ?? null,
        accent: body.accent ?? null,
        parentId: body.parentId ?? null,
        position: body.position,
        published: body.published,
        featured: body.featured,
        showInNav: body.showInNav,
      },
    });
    await recordAudit(request, actor, {
      action: "category.created",
      targetType: "Category",
      targetId: category.id,
    });
    return reply.status(201).send({ category });
  });

  app.patch("/v1/admin/categories/:id", async (request) => {
    const actor = await requireRole(request, MANAGERS);
    const { id } = idParam.parse(request.params);
    const body = categoryPatchSchema.parse(request.body);
    if (body.parentId === id)
      throw badRequest("لا يمكن أن يكون القسم أبًا لنفسه", "INVALID_PARENT");
    const data: Prisma.CategoryUpdateInput = {};
    // An optional text sent empty ("") parses to undefined; it means "clear it".
    const raw = (request.body ?? {}) as Record<string, unknown>;
    const sent = (key: string) => raw[key] !== undefined;
    if (body.nameAr !== undefined) data.nameAr = body.nameAr;
    if (sent("nameEn")) data.nameEn = body.nameEn ?? null;
    if (body.slug !== undefined) data.slug = body.slug;
    if (sent("description")) data.description = body.description ?? null;
    if (sent("descriptionEn")) data.descriptionEn = body.descriptionEn ?? null;
    if (body.imageUrl !== undefined) data.imageUrl = body.imageUrl ?? null;
    if (body.icon !== undefined) data.icon = body.icon ?? null;
    if (body.accent !== undefined) data.accent = body.accent ?? null;
    if (body.position !== undefined) data.position = body.position;
    if (body.published !== undefined) data.published = body.published;
    if (body.featured !== undefined) data.featured = body.featured;
    if (body.showInNav !== undefined) data.showInNav = body.showInNav;
    if (body.parentId !== undefined)
      data.parent = body.parentId
        ? { connect: { id: body.parentId } }
        : { disconnect: true };

    const category = await prisma.category.update({ where: { id }, data });
    await recordAudit(request, actor, {
      action: "category.updated",
      targetType: "Category",
      targetId: id,
    });
    return { category };
  });

  app.post("/v1/admin/categories/reorder", async (request) => {
    const actor = await requireRole(request, MANAGERS);
    const { order } = reorderSchema.parse(request.body);
    await prisma.$transaction(
      order.map((entry) =>
        prisma.category.update({
          where: { id: entry.id },
          data: { position: entry.position },
        }),
      ),
    );
    await recordAudit(request, actor, {
      action: "category.reordered",
      targetType: "Category",
      metadata: { count: order.length },
    });
    return { ok: true };
  });

  app.delete("/v1/admin/categories/:id", async (request) => {
    const actor = await requireRole(request, MANAGERS);
    const { id } = idParam.parse(request.params);
    const [products, children] = await Promise.all([
      prisma.product.count({ where: { categoryId: id } }),
      prisma.category.count({ where: { parentId: id } }),
    ]);
    if (products || children)
      throw conflict(
        "انقلي المنتجات والفروع أولًا قبل حذف القسم",
        "CATEGORY_NOT_EMPTY",
      );
    await prisma.category.delete({ where: { id } });
    await recordAudit(request, actor, {
      action: "category.deleted",
      targetType: "Category",
      targetId: id,
    });
    return { ok: true };
  });

  /* --------------------------------------------------------------- colors */

  app.get("/v1/admin/colors", async (request) => {
    await requireAdmin(request);
    const colors = await prisma.color.findMany({
      orderBy: { position: "asc" },
      include: { _count: { select: { variants: true } } },
    });
    // The admin's colour pickers list calm colours first, like the store (owner, 2026-12-12).
    return { colors: sortByColorPreference(colors, (color) => color.nameAr) };
  });

  app.post("/v1/admin/colors", async (request, reply) => {
    const actor = await requireRole(request, MANAGERS);
    const body = colorSchema.parse(request.body);
    if (await prisma.color.findUnique({ where: { internalName: body.internalName } }))
      throw conflict("هذا المعرّف الداخلي مستخدم", "COLOR_TAKEN");
    const color = await prisma.color.create({
      data: {
        nameAr: body.nameAr,
        nameEn: body.nameEn ?? null,
        internalName: body.internalName,
        hex: body.hex.toUpperCase(),
        textureUrl: body.textureUrl ?? null,
        position: body.position,
      },
    });
    await recordAudit(request, actor, {
      action: "color.created",
      targetType: "Color",
      targetId: color.id,
    });
    return reply.status(201).send({ color });
  });

  app.patch("/v1/admin/colors/:id", async (request) => {
    const actor = await requireRole(request, MANAGERS);
    const { id } = idParam.parse(request.params);
    const body = colorPatchSchema.parse(request.body);
    const data: Prisma.ColorUpdateInput = {};
    if (body.nameAr !== undefined) data.nameAr = body.nameAr;
    if (body.nameEn !== undefined) data.nameEn = body.nameEn ?? null;
    if (body.internalName !== undefined) data.internalName = body.internalName;
    if (body.hex !== undefined) data.hex = body.hex.toUpperCase();
    if (body.textureUrl !== undefined) data.textureUrl = body.textureUrl ?? null;
    if (body.position !== undefined) data.position = body.position;
    const color = await prisma.color.update({ where: { id }, data });
    await recordAudit(request, actor, {
      action: "color.updated",
      targetType: "Color",
      targetId: id,
    });
    return { color };
  });

  app.delete("/v1/admin/colors/:id", async (request) => {
    const actor = await requireRole(request, MANAGERS);
    const { id } = idParam.parse(request.params);
    const used = await prisma.productVariant.count({ where: { colorId: id } });
    if (used)
      throw conflict("هذا اللون مستخدم في متغيرات منتجات", "COLOR_IN_USE");
    await prisma.color.delete({ where: { id } });
    await recordAudit(request, actor, {
      action: "color.deleted",
      targetType: "Color",
      targetId: id,
    });
    return { ok: true };
  });

  /* ------------------------------------------------------------ inventory */

  app.get("/v1/admin/inventory", async (request) => {
    await requireAdmin(request);
    const { lowOnly } = z
      .object({ lowOnly: z.coerce.boolean().optional() })
      .parse(request.query);
    const variants = await prisma.productVariant.findMany({
      where: { active: true },
      orderBy: [{ stock: "asc" }],
      include: {
        color: true,
        product: { select: { id: true, nameAr: true, slug: true, status: true } },
      },
    });
    const rows = variants.map((variant) => ({
      variantId: variant.id,
      sku: variant.sku,
      size: variant.size,
      stock: variant.stock,
      lowStockThreshold: variant.lowStockThreshold,
      state: stockState(variant.stock, variant.lowStockThreshold),
      color: variant.color
        ? { nameAr: variant.color.nameAr, hex: variant.color.hex }
        : null,
      product: variant.product,
    }));
    return {
      rows: lowOnly ? rows.filter((row) => row.state !== "in-stock") : rows,
      counts: {
        outOfStock: rows.filter((row) => row.state === "out-of-stock").length,
        lowStock: rows.filter((row) => row.state === "low-stock").length,
        total: rows.length,
      },
    };
  });

  app.patch("/v1/admin/inventory", async (request) => {
    const actor = await requireAdmin(request);
    const body = stockAdjustmentSchema.parse(request.body);
    const before = await prisma.productVariant.findUnique({
      where: { id: body.variantId },
    });
    if (!before) throw notFound("المتغير غير موجود", "VARIANT_NOT_FOUND");
    const variant = await prisma.productVariant.update({
      where: { id: body.variantId },
      data: {
        stock: body.stock,
        ...(body.lowStockThreshold !== undefined
          ? { lowStockThreshold: body.lowStockThreshold }
          : {}),
      },
    });
    await recordAudit(request, actor, {
      action: "inventory.adjusted",
      targetType: "ProductVariant",
      targetId: variant.id,
      metadata: { from: before.stock, to: variant.stock, sku: variant.sku },
    });
    return {
      variant: {
        id: variant.id,
        sku: variant.sku,
        stock: variant.stock,
        lowStockThreshold: variant.lowStockThreshold,
        state: stockState(variant.stock, variant.lowStockThreshold),
      },
    };
  });

  /* ---------------------------------------------------------------- media */

  app.get("/v1/admin/media", async (request) => {
    await requireAdmin(request);
    const query = paginationSchema
      .extend({ q: z.string().trim().max(120).optional() })
      .parse(request.query);
    const where: Prisma.MediaAssetWhereInput = query.q
      ? {
          OR: [
            { originalName: { contains: query.q, mode: "insensitive" } },
            { alt: { contains: query.q, mode: "insensitive" } },
            { key: { contains: query.q, mode: "insensitive" } },
          ],
        }
      : {};
    const [items, total] = await Promise.all([
      prisma.mediaAsset.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
      prisma.mediaAsset.count({ where }),
    ]);
    return {
      items,
      total,
      page: query.page,
      pages: Math.max(1, Math.ceil(total / query.limit)),
    };
  });

  /**
   * Uploads go straight from the browser to a short-lived signed URL: the S3 bucket when one is
   * configured, otherwise the API's own disk (routes/media.ts). Type and size are checked here and
   * again when the bytes arrive.
   */
  app.post("/v1/admin/media/upload-url", async (request) => {
    await requireRole(request, MANAGERS);
    const input = mediaUploadSchema.parse(request.body);
    try {
      const storage = createStorage();
      await storage.ensureBucket();
      return await storage.createUpload(input);
    } catch (error) {
      request.log.error({ err: error }, "media_upload_url_failed");
      throw badRequest(
        "تعذر تجهيز رابط الرفع، تحققي من إعدادات التخزين",
        "STORAGE_UNAVAILABLE",
      );
    }
  });

  app.post("/v1/admin/media", async (request, reply) => {
    const actor = await requireRole(request, MANAGERS);
    const input = mediaRegisterSchema.parse(request.body);
    const asset = await prisma.mediaAsset.upsert({
      where: { key: input.key },
      update: {
        url: input.url,
        alt: input.alt,
        size: input.size,
        mimeType: input.mimeType,
        width: input.width ?? null,
        height: input.height ?? null,
      },
      create: {
        key: input.key,
        url: input.url,
        originalName: input.originalName,
        mimeType: input.mimeType,
        size: input.size,
        alt: input.alt,
        width: input.width ?? null,
        height: input.height ?? null,
      },
    });
    await recordAudit(request, actor, {
      action: "media.registered",
      targetType: "MediaAsset",
      targetId: asset.id,
    });
    return reply.status(201).send({ asset });
  });

  app.patch("/v1/admin/media/:id", async (request) => {
    await requireRole(request, MANAGERS);
    const { id } = idParam.parse(request.params);
    const body = mediaPatchSchema.parse(request.body);
    const asset = await prisma.mediaAsset.update({
      where: { id },
      data: { alt: body.alt },
    });
    return { asset };
  });

  app.delete("/v1/admin/media/:id", async (request) => {
    const actor = await requireRole(request, MANAGERS);
    const { id } = idParam.parse(request.params);
    const asset = await prisma.mediaAsset.findUnique({ where: { id } });
    if (!asset) throw notFound("الملف غير موجود", "MEDIA_NOT_FOUND");
    const used = await prisma.productImage.count({ where: { url: asset.url } });
    if (used)
      throw conflict("هذه الصورة مستخدمة في منتج، أزيليها منه أولًا", "MEDIA_IN_USE");
    await prisma.mediaAsset.delete({ where: { id } });
    await recordAudit(request, actor, {
      action: "media.deleted",
      targetType: "MediaAsset",
      targetId: id,
    });
    return { ok: true };
  });
}

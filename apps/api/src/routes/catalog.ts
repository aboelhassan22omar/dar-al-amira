import type { FastifyInstance } from "fastify";
import { z } from "zod";
import {
  coverColorFor,
  rankRecommendations,
  SALES_ORDER_MIN_ORDERS,
  sortByColorPreference,
  sortPhotosByColorPreference,
} from "@amira/commerce";
import {
  prisma,
  ProductStatus,
  ReviewStatus,
  type Prisma,
} from "@amira/database";
import { productQuerySchema } from "@amira/validation";
import { notFound } from "../lib/errors.js";
import {
  productCardInclude,
  productInclude,
  ratingSummary,
  toCategoryDto,
  toProductDto,
  toReviewDto,
  type CategoryDto,
} from "../lib/dto.js";
import { rankedProductCards, rankedProducts, storeSales } from "../lib/merchandising.js";
import { publicSettings, readSettings } from "../lib/settings.js";

const activeProducts = {
  status: ProductStatus.ACTIVE,
} satisfies Prisma.ProductWhereInput;

export async function registerCatalogRoutes(app: FastifyInstance) {
  app.get("/v1/catalog/home", async () => {
    const [settings, sales] = await Promise.all([readSettings(), storeSales()]);
    // "Most ordered" only ever shows real orders: the owner's flag, or what sold once there are enough orders.
    const soldIds =
      sales.orders >= SALES_ORDER_MIN_ORDERS
        ? [...sales.unitsSold].filter(([, units]) => units > 0).map(([id]) => id)
        : [];
    const [
      categories,
      ranked,
      featured,
      bestsellers,
      newArrivals,
      saleItems,
      colors,
      reviews,
      productCount,
    ] = await Promise.all([
      prisma.category.findMany({
        where: { published: true, parentId: null },
        orderBy: { position: "asc" },
        include: { _count: { select: { products: true } } },
      }),
      // Every list in the merchandising order: what can sell the most first (owner, 2026-12-12).
      rankedProducts(activeProducts, { sales }),
      rankedProductCards({ ...activeProducts, featured: true }, { take: 8, sales }),
      rankedProductCards(
        { ...activeProducts, OR: [{ bestseller: true }, { id: { in: soldIds } }] },
        { take: 8, sales, mode: "bestselling" },
      ),
      prisma.product.findMany({
        where: { ...activeProducts, newArrival: true },
        include: productCardInclude,
        orderBy: { publishedAt: "desc" },
        take: 8,
      }),
      rankedProductCards({ ...activeProducts, compareAtPrice: { not: null } }, { take: 8, sales }),
      prisma.color.findMany({
        where: {
          variants: { some: { active: true, product: activeProducts } },
        },
        orderBy: { position: "asc" },
      }),
      // Only approved reviews leave the database, and each one keeps its
      // `isDemo` flag so the storefront can label development content.
      prisma.review.findMany({
        where: { status: ReviewStatus.APPROVED, product: activeProducts },
        orderBy: { createdAt: "desc" },
        take: 3,
        include: { product: { select: { slug: true, nameAr: true } } },
      }),
      prisma.product.count({ where: activeProducts }),
    ]);

    // Each category's arch shows the front photo of one of its own pieces (owner, 2026-12-10: never a stock
    // picture): its best-ranked piece.
    const covers = await Promise.all(
      categories.map((category) =>
        prisma.product.findFirst({
          where: {
            ...activeProducts,
            id: ranked.find((product) => product.categoryId === category.id)?.id ?? "",
          },
          select: {
            slug: true,
            images: {
              orderBy: { position: "asc" },
              take: 60,
              select: { url: true, variant: { select: { active: true, color: { select: { id: true, nameAr: true } } } } },
            },
          },
        }),
      ),
    );
    // The arch shows a calm colour, never a loud one (owner, 2026-12-12), like the product's own cover.
    const coverPhotos = covers.map((cover) =>
      sortPhotosByColorPreference(cover?.images ?? [], (image) =>
        image.variant?.active && image.variant.color
          ? { key: image.variant.color.id, nameAr: image.variant.color.nameAr }
          : null,
        coverColorFor(cover?.slug),
      ),
    );

    return {
      settings: publicSettings(settings),
      categories: categories.map((category, index) => ({
        ...toCategoryDto(category),
        // Veils show the back photo: from the front the niqab hides the veil (owner, 2026-12-10).
        coverUrl:
          (category.slug === "veil" ? coverPhotos[index]?.[1]?.url : undefined) ??
          coverPhotos[index]?.[0]?.url ??
          null,
      })),
      sections: {
        featured: featured.items.map(toProductDto),
        bestsellers: bestsellers.items.map(toProductDto),
        newArrivals: newArrivals.map(toProductDto),
        onSale: saleItems.items.map(toProductDto),
      },
      // Colour filters and swatches: calm colours first, loud ones last (owner, 2026-12-12).
      colors: sortByColorPreference(colors, (color) => color.nameAr).map((color) => ({
        internalName: color.internalName,
        nameAr: color.nameAr,
        nameEn: color.nameEn,
        hex: color.hex,
      })),
      reviews: reviews.map((review) => ({
        ...toReviewDto(review),
        productSlug: review.product.slug,
        productName: review.product.nameAr,
      })),
      counts: { products: productCount, colors: colors.length },
    };
  });

  app.get("/v1/catalog/settings", async () =>
    publicSettings(await readSettings()),
  );

  app.get("/v1/catalog/categories", async () => {
    const categories = await prisma.category.findMany({
      where: { published: true },
      orderBy: { position: "asc" },
      include: { _count: { select: { products: true } } },
    });
    const roots = categories.filter((category) => category.parentId === null);
    const tree: CategoryDto[] = roots.map((root) =>
      toCategoryDto(
        root,
        categories
          .filter((category) => category.parentId === root.id)
          .map((child) => toCategoryDto(child)),
      ),
    );
    return { categories: tree };
  });

  app.get("/v1/catalog/colors", async () => {
    const colors = await prisma.color.findMany({
      where: { variants: { some: { active: true, product: activeProducts } } },
      orderBy: { position: "asc" },
    });
    return {
      colors: sortByColorPreference(colors, (color) => color.nameAr).map((color) => ({
        id: color.id,
        internalName: color.internalName,
        nameAr: color.nameAr,
        nameEn: color.nameEn,
        hex: color.hex,
      })),
    };
  });

  app.get("/v1/products", async (request) => {
    const query = productQuerySchema.parse(request.query);

    const where: Prisma.ProductWhereInput = { ...activeProducts };
    if (query.category) where.category = { slug: query.category };
    if (query.q)
      where.OR = [
        { nameAr: { contains: query.q, mode: "insensitive" } },
        { nameEn: { contains: query.q, mode: "insensitive" } },
        { shortDescription: { contains: query.q, mode: "insensitive" } },
        { sku: { contains: query.q, mode: "insensitive" } },
        { tags: { has: query.q } },
        { category: { nameAr: { contains: query.q, mode: "insensitive" } } },
      ];
    if (query.minPrice !== undefined || query.maxPrice !== undefined)
      where.price = {
        ...(query.minPrice !== undefined ? { gte: query.minPrice } : {}),
        ...(query.maxPrice !== undefined ? { lte: query.maxPrice } : {}),
      };
    if (query.onSale) where.compareAtPrice = { not: null };

    // Colour, size and availability all constrain the same variant, so they go
    // into one `some` clause: a size that only exists in another colour must not
    // make the product match.
    const variantFilter: Prisma.ProductVariantWhereInput = { active: true };
    if (query.color) variantFilter.color = { internalName: query.color };
    if (query.size) variantFilter.size = query.size;
    if (query.color || query.size) where.variants = { some: variantFilter };

    // Price and "newest" are plain database orders; everything else (the default "recommended",
    // "bestselling", "featured") is the merchandising order: what can sell the most first.
    const plainOrder: Prisma.ProductOrderByWithRelationInput[] | null =
      query.sort === "price-asc"
        ? [{ price: "asc" }, { position: "asc" }]
        : query.sort === "price-desc"
          ? [{ price: "desc" }, { position: "asc" }]
          : query.sort === "new"
            ? [{ publishedAt: "desc" }, { position: "asc" }]
            : null;
    const page = { skip: (query.page - 1) * query.limit, take: query.limit };
    const listing = plainOrder
      ? Promise.all([
          prisma.product.findMany({ where, include: productCardInclude, orderBy: plainOrder, ...page }),
          prisma.product.count({ where }),
        ]).then(([items, total]) => ({ items, total }))
      : rankedProductCards(where, {
          ...page,
          mode: query.sort === "bestselling" || query.sort === "featured" ? query.sort : "recommended",
        });

    const [{ items, total }, priceBounds, categoryFacets, colorFacets, sizeRows] =
      await Promise.all([
        listing,
        prisma.product.aggregate({
          where: activeProducts,
          _min: { price: true },
          _max: { price: true },
        }),
        prisma.category.findMany({
          where: { published: true },
          orderBy: { position: "asc" },
          include: {
            _count: { select: { products: { where: activeProducts } } },
          },
        }),
        prisma.color.findMany({
          where: {
            variants: { some: { active: true, product: activeProducts } },
          },
          orderBy: { position: "asc" },
          include: {
            _count: {
              select: {
                variants: { where: { active: true, product: activeProducts } },
              },
            },
          },
        }),
        prisma.productVariant.findMany({
          where: { active: true, product: activeProducts, size: { not: null } },
          distinct: ["size"],
          select: { size: true },
          orderBy: { size: "asc" },
        }),
      ]);

    return {
      items: items.map(toProductDto),
      total,
      page: query.page,
      pages: Math.max(1, Math.ceil(total / query.limit)),
      facets: {
        price: {
          min: priceBounds._min.price ?? 0,
          max: priceBounds._max.price ?? 0,
        },
        categories: categoryFacets
          .filter((category) => category._count.products > 0)
          .map((category) => ({
            slug: category.slug,
            nameAr: category.nameAr,
            nameEn: category.nameEn,
            count: category._count.products,
          })),
        colors: sortByColorPreference(colorFacets, (color) => color.nameAr).map((color) => ({
          internalName: color.internalName,
          nameAr: color.nameAr,
          nameEn: color.nameEn,
          hex: color.hex,
          count: color._count.variants,
        })),
        sizes: sizeRows
          .map((row) => row.size)
          .filter((size): size is string => Boolean(size)),
      },
    };
  });

  /**
   * Resolves a saved list (wishlist, recently viewed) in one request. Registered
   * before `/v1/products/:slug` so "by-ids" is not read as a slug.
   */
  app.get("/v1/products/by-ids", async (request) => {
    const { ids } = z
      .object({ ids: z.string().trim().min(1).max(4000) })
      .parse(request.query);
    const requested = [...new Set(ids.split(",").map((id) => id.trim()))]
      .filter(Boolean)
      .slice(0, 100);
    if (!requested.length) return { products: [] };
    const products = await prisma.product.findMany({
      where: { ...activeProducts, id: { in: requested } },
      include: productCardInclude,
    });
    return { products: products.map(toProductDto) };
  });

  app.get("/v1/products/:slug", async (request) => {
    const { slug } = z
      .object({ slug: z.string().min(1) })
      .parse(request.params);
    const product = await prisma.product.findFirst({
      where: { slug, ...activeProducts },
      include: {
        ...productInclude,
        reviews: {
          where: { status: ReviewStatus.APPROVED },
          orderBy: { createdAt: "desc" },
          take: 20,
        },
      },
    });
    if (!product) throw notFound("المنتج غير موجود", "PRODUCT_NOT_FOUND");

    // Candidates in the merchandising order, so pieces with the same score keep it.
    const { items: candidates } = await rankedProductCards(
      { ...activeProducts, id: { not: product.id } },
      { take: 24 },
    );
    const related = rankRecommendations(
      candidates.map((candidate) => ({
        id: candidate.id,
        categoryId: candidate.categoryId,
        bestseller: candidate.bestseller,
        featured: candidate.featured,
        colorIds: candidate.variants
          .map((variant) => variant.colorId)
          .filter((id): id is string => Boolean(id)),
      })),
      {
        id: product.id,
        categoryId: product.categoryId,
        colorIds: product.variants
          .map((variant) => variant.colorId)
          .filter((id): id is string => Boolean(id)),
      },
    )
      .slice(0, 6)
      .map((ranked) =>
        candidates.find((candidate) => candidate.id === ranked.id)!,
      )
      .map(toProductDto);

    return {
      product: toProductDto(product),
      reviews: product.reviews.map(toReviewDto),
      rating: ratingSummary(product.reviews),
      related,
    };
  });

  app.get("/v1/search/suggest", async (request) => {
    const { q } = z
      .object({ q: z.string().trim().min(1).max(80) })
      .parse(request.query);
    const [{ items: products }, categories] = await Promise.all([
      rankedProductCards(
        {
          ...activeProducts,
          OR: [
            { nameAr: { contains: q, mode: "insensitive" } },
            { nameEn: { contains: q, mode: "insensitive" } },
            { tags: { has: q } },
          ],
        },
        { take: 6 },
      ),
      prisma.category.findMany({
        where: {
          published: true,
          OR: [
            { nameAr: { contains: q, mode: "insensitive" } },
            { nameEn: { contains: q, mode: "insensitive" } },
          ],
        },
        take: 4,
      }),
    ]);
    return {
      products: products.map(toProductDto),
      categories: categories.map((category) => toCategoryDto(category)),
    };
  });

  /** Deterministic recommendations for "you may also like" and empty carts. */
  app.get("/v1/recommendations", async (request) => {
    const { exclude, limit } = z
      .object({
        exclude: z.string().optional(),
        limit: z.coerce.number().int().min(1).max(12).default(6),
      })
      .parse(request.query);
    const excluded = exclude ? exclude.split(",").filter(Boolean) : [];
    const { items: products } = await rankedProductCards(
      {
        ...activeProducts,
        ...(excluded.length ? { id: { notIn: excluded } } : {}),
      },
      { take: limit },
    );
    return { products: products.map(toProductDto) };
  });
}

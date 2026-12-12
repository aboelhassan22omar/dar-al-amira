/** Deployed with the product-rank migration (202612120001_product_rank).
 *
 * The order customers see the pieces in, on every list (owner, 2026-12-12: "what can sell the most
 * comes first, not the plain veil"): the owner's rank (Product.position, set per product in
 * catalog/<slug>/product.json), and real sales once the store has enough orders
 * (see `merchandisingOrder` in @amira/commerce).
 */
import { merchandisingOrder } from "@amira/commerce";
import { OrderStatus, prisma, type Prisma } from "@amira/database";
import { productCardInclude } from "./dto.js";

/** Cancelled and returned orders are not sales (the same rule the admin's revenue figures use). */
const soldStatuses: Prisma.EnumOrderStatusFilter = {
  notIn: [OrderStatus.CANCELLED, OrderStatus.RETURNED],
};

export async function storeSales() {
  const [orders, rows] = await Promise.all([
    prisma.order.count({ where: { status: soldStatuses } }),
    prisma.orderItem.groupBy({
      by: ["productId"],
      where: { order: { status: soldStatuses } },
      _sum: { quantity: true },
    }),
  ]);
  return {
    orders,
    unitsSold: new Map(rows.map((row) => [row.productId, row._sum.quantity ?? 0])),
  };
}

export type StoreSales = Awaited<ReturnType<typeof storeSales>>;

/**
 * - `recommended`: real sales (once there are enough orders), then the owner's rank;
 * - `bestselling`: units sold first whatever the order count, then the owner's rank;
 * - `featured`: the owner's featured pieces first, each group in the recommended order.
 */
export type MerchandisingMode = "recommended" | "bestselling" | "featured";

/** The products matching `where` (id and category only), in the store's merchandising order. */
export async function rankedProducts(
  where: Prisma.ProductWhereInput,
  options: { sales?: StoreSales; mode?: MerchandisingMode } = {},
) {
  const [rows, sales] = await Promise.all([
    prisma.product.findMany({
      where,
      select: { id: true, categoryId: true, position: true, publishedAt: true, featured: true },
    }),
    options.sales ?? storeSales(),
  ]);
  const mode = options.mode ?? "recommended";
  const ordered = merchandisingOrder(
    rows,
    mode === "bestselling" ? { unitsSold: sales.unitsSold, orders: Number.MAX_SAFE_INTEGER } : sales,
  );
  // Array sort is stable: featured first keeps the recommended order inside each group.
  return mode === "featured" ? ordered.sort((a, b) => Number(b.featured) - Number(a.featured)) : ordered;
}

/** Puts already-loaded rows in the order of `ids` (rows missing from `ids` go last). */
export function inOrder<T extends { id: string }>(rows: T[], ids: string[]) {
  const index = new Map(ids.map((id, position) => [id, position]));
  return [...rows].sort(
    (a, b) => (index.get(a.id) ?? Number.MAX_SAFE_INTEGER) - (index.get(b.id) ?? Number.MAX_SAFE_INTEGER),
  );
}

/** Product cards for one page of `where`, in the merchandising order, plus the total that matched. */
export async function rankedProductCards(
  where: Prisma.ProductWhereInput,
  options: { skip?: number; take?: number; sales?: StoreSales; mode?: MerchandisingMode } = {},
) {
  const ranked = await rankedProducts(where, options);
  const skip = options.skip ?? 0;
  const ids = ranked.slice(skip, options.take === undefined ? undefined : skip + options.take).map((row) => row.id);
  const items = ids.length
    ? await prisma.product.findMany({ where: { id: { in: ids } }, include: productCardInclude })
    : [];
  return { items: inOrder(items, ids), total: ranked.length };
}

import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { stockState } from "@amira/commerce";
import { OrderStatus, PaymentStatus, prisma, ReviewStatus, type Prisma } from "@amira/database";
import { paginationSchema } from "@amira/validation";
import { requireAdmin } from "../lib/session.js";

const startOfDay = (date: Date) => {
  const copy = new Date(date);
  copy.setHours(0, 0, 0, 0);
  return copy;
};

/** The calendar day on the server's clock (Africa/Cairo in production), the same clock startOfDay uses. */
const dayKey = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

/** Cancelled and returned orders are excluded from revenue everywhere. */
const revenueStatuses = (): Prisma.EnumOrderStatusFilter => ({
  notIn: [OrderStatus.CANCELLED, OrderStatus.RETURNED],
});

export async function registerAdminInsightRoutes(app: FastifyInstance) {
  app.get("/v1/admin/dashboard", async (request) => {
    await requireAdmin(request);
    const today = startOfDay(new Date());
    const weekStart = new Date(today.getTime() - 6 * 86_400_000);

    const [
      todayAgg,
      weekOrders,
      totals,
      pending,
      preparing,
      recent,
      lowStock,
      pendingReviews,
      topProducts,
      visitorsToday,
      transfersToReview,
    ] = await Promise.all([
      prisma.order.aggregate({
        where: { createdAt: { gte: today }, status: revenueStatuses() },
        _sum: { total: true },
        _count: true,
      }),
      prisma.order.findMany({
        where: { createdAt: { gte: weekStart }, status: revenueStatuses() },
        select: { createdAt: true, total: true },
      }),
      prisma.order.aggregate({
        where: { status: revenueStatuses() },
        _sum: { total: true },
        _count: true,
        _avg: { total: true },
      }),
      prisma.order.count({ where: { status: OrderStatus.PENDING } }),
      prisma.order.count({
        where: { status: { in: [OrderStatus.CONFIRMED, OrderStatus.PREPARING] } },
      }),
      prisma.order.findMany({
        orderBy: { createdAt: "desc" },
        take: 8,
        select: {
          id: true,
          number: true,
          customerName: true,
          phone: true,
          total: true,
          status: true,
          createdAt: true,
        },
      }),
      prisma.productVariant.findMany({
        where: { active: true },
        include: { product: { select: { nameAr: true, slug: true } }, color: true },
        orderBy: { stock: "asc" },
        take: 40,
      }),
      prisma.review.count({ where: { status: ReviewStatus.PENDING } }),
      prisma.orderItem.groupBy({
        by: ["productId", "nameSnapshot"],
        _sum: { quantity: true, lineTotal: true },
        orderBy: { _sum: { quantity: "desc" } },
        take: 5,
      }),
      // Visitors are counted the way the analytics page counts them: distinct
      // store sessions, counted in SQL so no event rows are loaded.
      prisma.$queryRaw<Array<{ visitors: bigint }>>`
        SELECT COUNT(DISTINCT "sessionId") AS visitors
        FROM "AnalyticsEvent"
        WHERE "createdAt" >= ${today} AND "sessionId" IS NOT NULL`,
      // Transfers (Vodafone Cash, InstaPay) whose screenshot is in and that the
      // owner has not reviewed yet.
      prisma.order.count({
        where: {
          paymentMethod: { in: ["vodafone_cash", "instapay"] },
          paymentStatus: PaymentStatus.PENDING,
          paymentProofPath: { not: null },
          status: revenueStatuses(),
        },
      }),
    ]);

    // Every day in the window appears, including the quiet ones, so the chart
    // shows a real shape rather than only the days that happened to have orders.
    const byDay = new Map<string, number>();
    for (let index = 0; index < 7; index += 1)
      byDay.set(dayKey(new Date(weekStart.getTime() + index * 86_400_000)), 0);
    for (const order of weekOrders) {
      const key = dayKey(order.createdAt);
      if (byDay.has(key)) byDay.set(key, (byDay.get(key) ?? 0) + order.total);
    }

    const lowStockRows = lowStock
      .map((variant) => ({
        variantId: variant.id,
        sku: variant.sku,
        size: variant.size,
        stock: variant.stock,
        state: stockState(variant.stock, variant.lowStockThreshold),
        product: variant.product,
        color: variant.color
          ? { nameAr: variant.color.nameAr, hex: variant.color.hex }
          : null,
      }))
      .filter((row) => row.state !== "in-stock");

    return {
      revenueToday: todayAgg._sum?.total ?? 0,
      ordersToday: todayAgg._count,
      revenueTotal: totals._sum?.total ?? 0,
      ordersTotal: totals._count,
      averageOrderValue: Math.round(totals._avg?.total ?? 0),
      pending,
      inFulfilment: preparing,
      pendingReviews,
      visitorsToday: Number(visitorsToday[0]?.visitors ?? 0),
      transfersToReview,
      revenueSeries: [...byDay.entries()].map(([date, total]) => ({ date, total })),
      recentOrders: recent.map((order) => ({
        ...order,
        createdAt: order.createdAt.toISOString(),
      })),
      lowStock: lowStockRows.slice(0, 8),
      lowStockCount: lowStockRows.length,
      topProducts: topProducts.map((row) => ({
        productId: row.productId,
        name: row.nameSnapshot,
        quantity: row._sum?.quantity ?? 0,
        revenue: row._sum?.lineTotal ?? 0,
      })),
    };
  });

  app.get("/v1/admin/analytics", async (request) => {
    await requireAdmin(request);
    const { days } = z
      .object({ days: z.coerce.number().int().min(1).max(180).default(30) })
      .parse(request.query);
    const since = startOfDay(new Date(Date.now() - (days - 1) * 86_400_000));

    const [orders, events, eventTotals, topProducts, byGovernorate, couponUse] =
      await Promise.all([
        prisma.order.findMany({
          where: { createdAt: { gte: since }, status: revenueStatuses() },
          select: { createdAt: true, total: true },
        }),
        prisma.analyticsEvent.findMany({
          where: { createdAt: { gte: since } },
          select: { name: true, createdAt: true, sessionId: true },
        }),
        prisma.analyticsEvent.groupBy({
          by: ["name"],
          where: { createdAt: { gte: since } },
          _count: true,
        }),
        prisma.orderItem.groupBy({
          by: ["productId", "nameSnapshot"],
          where: { order: { createdAt: { gte: since }, status: revenueStatuses() } },
          _sum: { quantity: true, lineTotal: true },
          orderBy: { _sum: { lineTotal: "desc" } },
          take: 10,
        }),
        prisma.order.groupBy({
          by: ["governorate"],
          where: { createdAt: { gte: since }, status: revenueStatuses() },
          _count: true,
          _sum: { total: true },
          orderBy: { _sum: { total: "desc" } },
          take: 10,
        }),
        prisma.order.groupBy({
          by: ["couponCode"],
          where: {
            createdAt: { gte: since },
            status: revenueStatuses(),
            couponCode: { not: null },
          },
          _count: true,
          _sum: { discount: true },
        }),
      ]);

    const series = new Map<string, { revenue: number; orders: number }>();
    for (let index = 0; index < days; index += 1)
      series.set(dayKey(new Date(since.getTime() + index * 86_400_000)), {
        revenue: 0,
        orders: 0,
      });
    for (const order of orders) {
      const key = dayKey(order.createdAt);
      const entry = series.get(key);
      if (entry) {
        entry.revenue += order.total;
        entry.orders += 1;
      }
    }

    const counts = Object.fromEntries(
      eventTotals.map((row) => [row.name, row._count]),
    );
    const sessions = new Set(
      events.map((event) => event.sessionId).filter((id): id is string => Boolean(id)),
    ).size;
    const addToCart = counts.add_to_cart ?? 0;
    const productViews = counts.product_view ?? 0;
    const purchases = orders.length;

    return {
      range: { days, since: since.toISOString() },
      series: [...series.entries()].map(([date, value]) => ({ date, ...value })),
      totals: {
        revenue: orders.reduce((sum, order) => sum + order.total, 0),
        orders: purchases,
        sessions,
        productViews,
        addToCart,
      },
      // Ratios are only shown when the denominator is real, so an empty store
      // does not display a fabricated 0% funnel.
      funnel: {
        viewToCart: productViews ? Math.round((addToCart / productViews) * 100) : null,
        cartToPurchase: addToCart ? Math.round((purchases / addToCart) * 100) : null,
        sessionToPurchase: sessions ? Math.round((purchases / sessions) * 100) : null,
      },
      events: counts,
      topProducts: topProducts.map((row) => ({
        productId: row.productId,
        name: row.nameSnapshot,
        quantity: row._sum?.quantity ?? 0,
        revenue: row._sum?.lineTotal ?? 0,
      })),
      byGovernorate: byGovernorate.map((row) => ({
        governorate: row.governorate,
        orders: row._count,
        revenue: row._sum?.total ?? 0,
      })),
      coupons: couponUse.map((row) => ({
        code: row.couponCode,
        orders: row._count,
        discount: row._sum?.discount ?? 0,
      })),
    };
  });

  /**
   * What visitors do on the store (owner request, 2026-12-09): visits, pages, the most viewed
   * pieces, what gets pressed, what is searched, devices, where visits come from, and a live feed.
   * Built from the store's own first-party events; nothing personal is stored.
   */
  app.get("/v1/admin/analytics/behaviour", async (request) => {
    await requireAdmin(request);
    const { days } = z
      .object({ days: z.coerce.number().int().min(1).max(180).default(7) })
      .parse(request.query);
    const since = startOfDay(new Date(Date.now() - (days - 1) * 86_400_000));
    const events = await prisma.analyticsEvent.findMany({
      where: { createdAt: { gte: since } },
      select: { name: true, path: true, payload: true, sessionId: true, createdAt: true },
      orderBy: { createdAt: "desc" },
      take: 50_000,
    });

    const field = (payload: unknown, key: string): string | undefined => {
      if (!payload || typeof payload !== "object") return undefined;
      const value = (payload as Record<string, unknown>)[key];
      return typeof value === "string" || typeof value === "number" ? String(value) : undefined;
    };
    const tally = (values: Array<string | undefined>, take = 12) => {
      const counts = new Map<string, number>();
      for (const value of values) if (value) counts.set(value, (counts.get(value) ?? 0) + 1);
      return [...counts.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, take)
        .map(([key, count]) => ({ key, count }));
    };
    const named = (name: string) => events.filter((event) => event.name === name);

    const pageViews = named("page_view");
    const visitors = new Set(events.map((event) => event.sessionId).filter(Boolean)).size;
    const days7 = new Map<string, { views: number; visitors: Set<string> }>();
    for (let index = 0; index < days; index += 1)
      days7.set(dayKey(new Date(since.getTime() + index * 86_400_000)), { views: 0, visitors: new Set() });
    for (const event of pageViews) {
      const entry = days7.get(dayKey(event.createdAt));
      if (entry) {
        entry.views += 1;
        if (event.sessionId) entry.visitors.add(event.sessionId);
      }
    }

    // Product views name the product; the names come from the catalogue.
    const viewedIds = tally(named("product_view").map((event) => field(event.payload, "productId")), 10);
    const products = viewedIds.length
      ? await prisma.product.findMany({
          where: { id: { in: viewedIds.map((row) => row.key) } },
          select: { id: true, nameAr: true, slug: true },
        })
      : [];
    const productName = new Map(products.map((product) => [product.id, product]));
    const addsByProduct = new Map(
      tally(named("add_to_cart").map((event) => field(event.payload, "productId")), 1000).map((row) => [row.key, row.count]),
    );

    const pathLabel = (path: string | null) => path || "/";
    return {
      range: { days, since: since.toISOString() },
      totals: {
        visitors,
        pageViews: pageViews.length,
        productViews: named("product_view").length,
        addToCart: named("add_to_cart").length,
        checkouts: named("begin_checkout").length,
        purchases: named("purchase").length,
        searches: named("search").length,
        whatsappClicks: named("whatsapp_click").length,
      },
      daily: [...days7.entries()].map(([date, value]) => ({ date, views: value.views, visitors: value.visitors.size })),
      topPages: tally(pageViews.map((event) => pathLabel(event.path))),
      topProducts: viewedIds.map((row) => ({
        productId: row.key,
        name: productName.get(row.key)?.nameAr ?? "منتج محذوف",
        slug: productName.get(row.key)?.slug ?? null,
        views: row.count,
        addedToCart: addsByProduct.get(row.key) ?? 0,
      })),
      topClicks: tally(named("click").map((event) => field(event.payload, "label")), 15),
      topCategories: tally(named("category_view").map((event) => field(event.payload, "slug"))),
      searches: tally(named("search").map((event) => field(event.payload, "query")?.trim().toLowerCase())),
      searchesWithoutResults: tally(named("search_no_results").map((event) => field(event.payload, "query")?.trim().toLowerCase())),
      devices: tally(pageViews.map((event) => field(event.payload, "device")), 3),
      sources: tally(pageViews.map((event) => field(event.payload, "from")), 8),
      recent: events.slice(0, 60).map((event) => ({
        name: event.name,
        path: pathLabel(event.path),
        label: field(event.payload, "label") ?? field(event.payload, "query") ?? field(event.payload, "slug") ?? null,
        productId: field(event.payload, "productId") ?? null,
        visitor: event.sessionId ? event.sessionId.slice(-5) : null,
        at: event.createdAt.toISOString(),
      })),
    };
  });

  app.get("/v1/admin/audit", async (request) => {
    await requireAdmin(request);
    const query = paginationSchema
      .extend({
        action: z.string().trim().max(60).optional(),
        targetType: z.string().trim().max(60).optional(),
      })
      .parse(request.query);
    const where = {
      ...(query.action ? { action: query.action } : {}),
      ...(query.targetType ? { targetType: query.targetType } : {}),
    };
    const [items, total] = await Promise.all([
      prisma.auditLog.findMany({
        where,
        orderBy: { createdAt: "desc" },
        include: { actor: { select: { name: true, email: true, role: true } } },
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
      prisma.auditLog.count({ where }),
    ]);
    return {
      items: items.map((entry) => ({
        id: entry.id,
        action: entry.action,
        targetType: entry.targetType,
        targetId: entry.targetId,
        metadata: entry.metadata,
        requestId: entry.requestId,
        actor: entry.actor,
        createdAt: entry.createdAt.toISOString(),
      })),
      total,
      page: query.page,
      pages: Math.max(1, Math.ceil(total / query.limit)),
    };
  });
}

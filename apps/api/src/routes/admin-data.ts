import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { slugifyArabic } from "@amira/commerce";
import { prisma, ProductStatus } from "@amira/database";
import { importModeSchema, importRowSchema } from "@amira/validation";
import { recordAudit } from "../lib/audit.js";
import { parseCsvObjects, toCsv } from "../lib/csv.js";
import { MANAGERS, requireAdmin, requireRole } from "../lib/session.js";

type RowReport = {
  line: number;
  sku: string;
  action: "create" | "update" | "skip";
  errors: string[];
  warnings: string[];
};

export async function registerAdminDataRoutes(app: FastifyInstance) {
  /**
   * Product import is always a two-step flow: `dry-run` reports exactly what
   * would happen, `confirm` applies it. A file with a single broken row is
   * refused as a whole rather than half-imported.
   */
  app.post("/v1/admin/import/products", async (request) => {
    const actor = await requireRole(request, MANAGERS);
    const body = importModeSchema.parse(request.body);
    const rows = parseCsvObjects(body.csv);
    if (!rows.length)
      return {
        mode: body.mode,
        applied: false,
        summary: { total: 0, create: 0, update: 0, errors: 1 },
        rows: [
          {
            line: 1,
            sku: "",
            action: "skip" as const,
            errors: ["الملف لا يحتوي صفوفًا"],
            warnings: [],
          },
        ],
      };

    const [categories, colors, existing] = await Promise.all([
      prisma.category.findMany({ select: { id: true, slug: true } }),
      prisma.color.findMany({ select: { id: true, internalName: true } }),
      prisma.product.findMany({ select: { id: true, sku: true, slug: true } }),
    ]);
    const categoryBySlug = new Map(categories.map((row) => [row.slug, row.id]));
    const colorByName = new Map(colors.map((row) => [row.internalName, row.id]));
    const productBySku = new Map(existing.map((row) => [row.sku, row]));
    const takenSlugs = new Set(existing.map((row) => row.slug));

    const reports: RowReport[] = [];
    const prepared: Array<{
      row: z.infer<typeof importRowSchema>;
      slug: string;
      categoryId: string;
      colorIds: string[];
      existingId?: string;
    }> = [];
    const seenSkus = new Set<string>();

    for (const [index, raw] of rows.entries()) {
      const line = index + 2; // +1 for the header, +1 for 1-based numbering
      const report: RowReport = {
        line,
        sku: raw.sku ?? "",
        action: "skip",
        errors: [],
        warnings: [],
      };
      const parsed = importRowSchema.safeParse(raw);
      if (!parsed.success) {
        report.errors.push(
          ...parsed.error.issues.map(
            (issue) => `${issue.path.join(".")}: ${issue.message}`,
          ),
        );
        reports.push(report);
        continue;
      }
      const row = parsed.data;
      report.sku = row.sku;

      if (seenSkus.has(row.sku)) report.errors.push("كود مكرر داخل الملف");
      seenSkus.add(row.sku);

      const categoryId = categoryBySlug.get(row.categorySlug);
      if (!categoryId)
        report.errors.push(`القسم ${row.categorySlug} غير موجود في المتجر`);

      const colorNames = (row.colors ?? "")
        .split(/[|,]/)
        .map((value) => value.trim())
        .filter(Boolean);
      const colorIds: string[] = [];
      for (const name of colorNames) {
        const colorId = colorByName.get(name);
        if (!colorId) report.errors.push(`اللون ${name} غير معروف`);
        else colorIds.push(colorId);
      }
      if (!colorIds.length)
        report.warnings.push("لا ألوان محددة، سيُنشأ متغير واحد بدون لون");

      if (row.compareAtPrice !== undefined && row.compareAtPrice <= row.price)
        report.warnings.push("السعر قبل الخصم لا يزيد عن السعر، لن يظهر كعرض");

      const found = productBySku.get(row.sku);
      let slug = row.slug?.trim() || slugifyArabic(row.nameAr);
      if (!found) {
        let attempt = 2;
        while (takenSlugs.has(slug)) {
          slug = `${slugifyArabic(row.nameAr)}-${attempt}`;
          attempt += 1;
        }
        takenSlugs.add(slug);
      } else slug = found.slug;

      report.action = report.errors.length ? "skip" : found ? "update" : "create";
      reports.push(report);
      if (!report.errors.length && categoryId)
        prepared.push({
          row,
          slug,
          categoryId,
          colorIds,
          ...(found ? { existingId: found.id } : {}),
        });
    }

    const errorCount = reports.filter((report) => report.errors.length).length;
    const summary = {
      total: reports.length,
      create: reports.filter((report) => report.action === "create").length,
      update: reports.filter((report) => report.action === "update").length,
      errors: errorCount,
    };

    if (body.mode === "dry-run" || errorCount > 0)
      return {
        mode: body.mode,
        applied: false,
        ...(errorCount > 0 && body.mode === "confirm"
          ? { message: "لم يُستورد شيء: صحّحي الصفوف المعلّمة ثم أعيدي المحاولة" }
          : {}),
        summary,
        rows: reports,
      };

    await prisma.$transaction(async (tx) => {
      for (const entry of prepared) {
        const { row } = entry;
        const data = {
          nameAr: row.nameAr,
          nameEn: row.nameEn ?? null,
          sku: row.sku,
          categoryId: entry.categoryId,
          shortDescription: row.shortDescription,
          description: row.description,
          price: row.price,
          compareAtPrice: row.compareAtPrice ?? null,
          status: row.status as ProductStatus,
          tags: (row.tags ?? "")
            .split(/[|,]/)
            .map((value) => value.trim())
            .filter(Boolean),
        };
        const product = entry.existingId
          ? await tx.product.update({ where: { id: entry.existingId }, data })
          : await tx.product.create({
              data: {
                ...data,
                slug: entry.slug,
                isDemo: false,
                publishedAt: row.status === "ACTIVE" ? new Date() : null,
              },
            });

        const variantSpecs = entry.colorIds.length
          ? entry.colorIds.map((colorId, index) => ({
              colorId,
              sku: `${row.sku}-${index + 1}`,
            }))
          : [{ colorId: null, sku: `${row.sku}-1` }];
        for (const spec of variantSpecs)
          await tx.productVariant.upsert({
            where: { sku: spec.sku },
            update: { colorId: spec.colorId, stock: row.stock, active: true },
            create: {
              productId: product.id,
              colorId: spec.colorId,
              sku: spec.sku,
              stock: row.stock,
              active: true,
            },
          });
      }
      await recordAudit(
        request,
        actor,
        {
          action: "products.imported",
          targetType: "Product",
          metadata: summary,
        },
        tx,
      );
    });

    return { mode: body.mode, applied: true, summary, rows: reports };
  });

  app.get("/v1/admin/export/products", async (request, reply) => {
    await requireAdmin(request);
    const products = await prisma.product.findMany({
      include: {
        category: true,
        variants: { include: { color: true } },
      },
      orderBy: { position: "asc" },
    });
    const columns = [
      "nameAr",
      "nameEn",
      "slug",
      "sku",
      "categorySlug",
      "price",
      "compareAtPrice",
      "status",
      "colors",
      "stock",
      "tags",
      "shortDescription",
      "description",
    ] as const;
    const csv = toCsv(
      columns,
      products.map((product) => ({
        nameAr: product.nameAr,
        nameEn: product.nameEn ?? "",
        slug: product.slug,
        sku: product.sku,
        categorySlug: product.category.slug,
        price: product.price,
        compareAtPrice: product.compareAtPrice ?? "",
        status: product.status,
        colors: product.variants
          .map((variant) => variant.color?.internalName)
          .filter(Boolean)
          .join("|"),
        stock: product.variants.reduce((sum, variant) => sum + variant.stock, 0),
        tags: product.tags.join("|"),
        shortDescription: product.shortDescription,
        description: product.description,
      })),
    );
    return reply
      .header("content-type", "text/csv; charset=utf-8")
      .header("content-disposition", 'attachment; filename="products.csv"')
      .send(csv);
  });

  app.get("/v1/admin/export/orders", async (request, reply) => {
    await requireAdmin(request);
    const { from, to } = z
      .object({ from: z.coerce.date().optional(), to: z.coerce.date().optional() })
      .parse(request.query);
    const orders = await prisma.order.findMany({
      where:
        from || to
          ? {
              createdAt: {
                ...(from ? { gte: from } : {}),
                ...(to ? { lte: to } : {}),
              },
            }
          : {},
      include: { items: true },
      orderBy: { createdAt: "desc" },
    });
    const columns = [
      "number",
      "placedAt",
      "status",
      "paymentStatus",
      "customerName",
      "phone",
      "governorate",
      "area",
      "addressLine",
      "items",
      "subtotal",
      "discount",
      "shipping",
      "total",
      "couponCode",
    ] as const;
    const csv = toCsv(
      columns,
      orders.map((order) => ({
        number: order.number,
        placedAt: order.createdAt.toISOString(),
        status: order.status,
        paymentStatus: order.paymentStatus,
        customerName: order.customerName,
        phone: order.phone,
        governorate: order.governorate,
        area: order.area,
        addressLine: order.addressLine,
        items: order.items
          .map((item) => `${item.nameSnapshot} ×${item.quantity}`)
          .join(" | "),
        subtotal: order.subtotal,
        discount: order.discount,
        shipping: order.shipping,
        total: order.total,
        couponCode: order.couponCode ?? "",
      })),
    );
    return reply
      .header("content-type", "text/csv; charset=utf-8")
      .header("content-disposition", 'attachment; filename="orders.csv"')
      .send(csv);
  });

  app.get("/v1/admin/export/inventory", async (request, reply) => {
    await requireAdmin(request);
    const variants = await prisma.productVariant.findMany({
      include: { product: true, color: true },
      orderBy: { sku: "asc" },
    });
    const columns = [
      "sku",
      "product",
      "color",
      "size",
      "stock",
      "lowStockThreshold",
      "active",
    ] as const;
    const csv = toCsv(
      columns,
      variants.map((variant) => ({
        sku: variant.sku,
        product: variant.product.nameAr,
        color: variant.color?.nameAr ?? "",
        size: variant.size ?? "",
        stock: variant.stock,
        lowStockThreshold: variant.lowStockThreshold,
        active: variant.active ? "1" : "0",
      })),
    );
    return reply
      .header("content-type", "text/csv; charset=utf-8")
      .header("content-disposition", 'attachment; filename="inventory.csv"')
      .send(csv);
  });
}

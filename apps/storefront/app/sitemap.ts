import type { MetadataRoute } from "next";
import { serverFetchOptional } from "@/lib/api";
import type { Category, ProductListPayload } from "@/lib/types";

/**
 * The sitemap is generated from the live catalogue, so an archived product stops
 * being advertised and a new one is listed without a code change.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = process.env.STOREFRONT_URL ?? "http://localhost:3000";

  const [products, categoryPayload] = await Promise.all([
    serverFetchOptional<ProductListPayload>("/v1/products?limit=100", {
      revalidate: 600,
    }),
    serverFetchOptional<{ categories: Category[] }>("/v1/catalog/categories", {
      revalidate: 600,
    }),
  ]);

  return [
    { url: base, changeFrequency: "weekly", priority: 1 },
    { url: `${base}/products`, changeFrequency: "daily", priority: 0.9 },
    { url: `${base}/shipping`, changeFrequency: "monthly", priority: 0.4 },
    { url: `${base}/contact`, changeFrequency: "monthly", priority: 0.4 },
    { url: `${base}/orders/track`, changeFrequency: "monthly", priority: 0.3 },
    ...(categoryPayload?.categories ?? []).map((category) => ({
      url: `${base}/products?category=${category.slug}`,
      changeFrequency: "weekly" as const,
      priority: 0.7,
    })),
    ...(products?.items ?? []).map((product) => ({
      url: `${base}/products/${product.slug}`,
      changeFrequency: "weekly" as const,
      priority: 0.8,
    })),
  ];
}

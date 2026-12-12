import type { Metadata } from "next";
import { CollectionView } from "@/components/collection-view";
import { buildQuery, serverFetch } from "@/lib/api";
import type { ProductListPayload } from "@/lib/types";

export const metadata: Metadata = {
  title: "المجموعة",
  description:
    "نقابات وخُمُر وحجابات وطُرح بألوان حقيقية وخامات منسدلة، مع تصفية حسب القسم واللون والقياس والتوفر.",
  alternates: { canonical: "/products" },
};

type SearchParams = Record<string, string | string[] | undefined>;

const first = (value: string | string[] | undefined) =>
  Array.isArray(value) ? value[0] : value;

export default async function ProductsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const params = await searchParams;
  const query = buildQuery({
    page: first(params.page) ?? 1,
    limit: 12,
    category: first(params.category),
    color: first(params.color),
    size: first(params.size),
    // What sells the most first, never just the newest (owner, 2026-12-12).
    sort: first(params.sort) ?? "recommended",
    q: first(params.q),
    inStock: first(params.inStock) === "true" ? "true" : undefined,
    onSale: first(params.onSale) === "true" ? "true" : undefined,
  });

  // Filtered lists are personal to the moment, so they are not cached: a piece
  // that just sold out must not keep showing as available.
  const payload = await serverFetch<ProductListPayload>(
    `/v1/products${query}`,
    { revalidate: 0 },
  );

  return <CollectionView payload={payload} />;
}

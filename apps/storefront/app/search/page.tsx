import type { Metadata } from "next";
import { brand } from "@/brand.config";
import { SearchView } from "@/components/search-view";
import { buildQuery, serverFetchOptional } from "@/lib/api";
import type { ProductListPayload } from "@/lib/types";

export const metadata: Metadata = {
  title: "البحث",
  description: brand.seo.searchDescription,
  robots: { index: false, follow: true },
};

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string | string[] }>;
}) {
  const params = await searchParams;
  const query = (Array.isArray(params.q) ? params.q[0] : params.q)?.trim() ?? "";

  // With no term there is nothing to fetch; the page renders the search box only.
  const payload = query
    ? await serverFetchOptional<ProductListPayload>(
        `/v1/products${buildQuery({ q: query, limit: 24 })}`,
        { revalidate: 0 },
      )
    : null;

  return <SearchView query={query} payload={payload} />;
}

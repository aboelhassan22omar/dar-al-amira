"use client";

import { useReveal } from "@/lib/reveal";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Search as SearchIcon, Sparkles } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { brand } from "@/brand.config";
import { ProductCard } from "./product-card";
import { useStorefront } from "./storefront-provider";
import { clientFetch } from "@/lib/api";
import { formatNumber, pick } from "@/lib/display";
import type { Category, Product, ProductListPayload } from "@/lib/types";

export function SearchView({
  query,
  payload,
}: {
  query: string;
  payload: ProductListPayload | null;
}) {
  const { locale, track } = useStorefront();
  const revealGroup = useReveal<HTMLElement>(true);
  const router = useRouter();
  const [term, setTerm] = useState(query);
  const [suggestions, setSuggestions] = useState<{
    products: Product[];
    categories: Category[];
  } | null>(null);
  const controller = useRef<AbortController | null>(null);
  const ar = locale === "ar";

  useEffect(() => {
    if (query) track("search", { query, results: payload?.total ?? 0 });
  }, [payload?.total, query, track]);

  /** Suggestions are debounced and cancel in flight, so typing stays responsive. */
  useEffect(() => {
    const trimmed = term.trim();
    if (trimmed.length < 2 || trimmed === query) {
      setSuggestions(null);
      return;
    }
    const timer = window.setTimeout(async () => {
      controller.current?.abort();
      const next = new AbortController();
      controller.current = next;
      try {
        const result = await clientFetch<{
          products: Product[];
          categories: Category[];
        }>(`/v1/search/suggest?q=${encodeURIComponent(trimmed)}`, {
          signal: next.signal,
        });
        setSuggestions(result);
      } catch {
        /* A cancelled or failed suggestion never blocks the full search. */
      }
    }, 220);
    return () => window.clearTimeout(timer);
  }, [query, term]);

  return (
    <main id="content" className="container route-enter">
      <header className="page-hero search-hero">
        <h1>{ar ? "عن ماذا تبحثين؟" : "What are you looking for?"}</h1>
        <form
          className="search-box"
          role="search"
          onSubmit={(event) => {
            event.preventDefault();
            const value = term.trim();
            if (value) router.push(`/search?q=${encodeURIComponent(value)}`);
          }}
        >
          <label className="sr-only" htmlFor="search">
            {ar ? "البحث" : "Search"}
          </label>
          <SearchIcon className="search-box-icon" aria-hidden="true" />
          <input
            id="search"
            autoFocus
            type="search"
            value={term}
            onChange={(event) => setTerm(event.target.value)}
            placeholder={ar ? brand.searchPlaceholder : brand.searchPlaceholderEn}
            enterKeyHint="search"
          />
          <button className="btn btn-primary" type="submit">
            {ar ? "بحث" : "Search"}
          </button>
        </form>

        {suggestions &&
          (suggestions.products.length > 0 ||
            suggestions.categories.length > 0) && (
            <div className="suggestions" role="listbox" aria-label={ar ? "اقتراحات" : "Suggestions"}>
              {suggestions.categories.map((category) => (
                <Link
                  key={category.id}
                  href={`/products?category=${category.slug}`}
                  className="suggestion suggestion-category"
                >
                  {pick(locale, category.nameAr, category.nameEn)}
                  <small>{ar ? "قسم" : "Category"}</small>
                </Link>
              ))}
              {suggestions.products.map((product) => (
                <Link
                  key={product.id}
                  href={`/products/${product.slug}`}
                  className="suggestion"
                >
                  {pick(locale, product.nameAr, product.nameEn)}
                </Link>
              ))}
            </div>
          )}
      </header>

      {query && payload && payload.items.length > 0 && (
        <>
          <p className="results-count">
            {ar
              ? `${formatNumber(payload.total, locale)} نتيجة لـ «${query}»`
              : `${payload.total} results for “${query}”`}
          </p>
          <section className="product-grid collection-grid" ref={revealGroup}>
            {payload.items.map((product, index) => (
              <ProductCard key={product.id} product={product} eager={index < 4} />
            ))}
          </section>
        </>
      )}

      {query && payload && payload.items.length === 0 && (
        <section className="empty search-empty">
          <Sparkles size={34} />
          <h2>{ar ? "لم نجد هذه الدرجة بعد" : "We haven't found that shade yet"}</h2>
          <p>
            {ar
              ? "جرّبي اسم قطعة أو لونًا آخر مثل موكا، كحلي أو مريمي."
              : "Try another piece or shade such as mocha, navy, or sage."}
          </p>
          <Link className="btn btn-primary" href="/products">
            {ar ? "تصفّحي المجموعة كاملة" : "Browse the full collection"}
          </Link>
        </section>
      )}

      {query && !payload && (
        <p className="form-error" role="alert">
          {ar
            ? "تعذّر الوصول إلى نتائج البحث الآن. حاولي بعد قليل."
            : "Search results are unavailable right now. Please try again shortly."}
        </p>
      )}
    </main>
  );
}

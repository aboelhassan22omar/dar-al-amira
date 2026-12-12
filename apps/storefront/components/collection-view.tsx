"use client";

import { useReveal } from "@/lib/reveal";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useTransition } from "react";
import { brand } from "@/brand.config";
import { ProductCard } from "./product-card";
import { useStorefront } from "./storefront-provider";
import { formatMoney, formatNumber, pick } from "@/lib/display";
import type { ProductListPayload } from "@/lib/types";

/**
 * Every filter lives in the URL, so a filtered view can be shared, bookmarked and
 * reached by the back button, and the server renders the same list the shopper
 * sees.
 */
export function CollectionView({
  payload,
  title,
  intro,
}: {
  payload: ProductListPayload;
  title?: string;
  intro?: string;
}) {
  const { locale, track } = useStorefront();
  const revealGroup = useReveal<HTMLElement>(true);
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, startTransition] = useTransition();
  const ar = locale === "ar";

  const current = useCallback((key: string) => params.get(key) ?? "", [params]);

  const apply = useCallback(
    (changes: Record<string, string | null>) => {
      const next = new URLSearchParams(params.toString());
      for (const [key, value] of Object.entries(changes))
        if (value === null || value === "") next.delete(key);
        else next.set(key, value);
      // Changing a filter returns to the first page; paging itself does not.
      if (!("page" in changes)) next.delete("page");
      startTransition(() => {
        router.push(`${pathname}?${next.toString()}`, { scroll: false });
      });
    },
    [params, pathname, router],
  );

  const selectedCategory = payload.facets.categories.find(
    (category) => category.slug === current("category"),
  );

  useEffect(() => {
    if (payload.items.length === 0 && current("q"))
      track("search_no_results", { query: current("q") });
  }, [current, payload.items.length, track]);

  const page = payload.page;

  return (
    <main id="content" className="container route-enter">
      <header className="page-hero collection-hero">
        <nav
          className="breadcrumbs"
          aria-label={ar ? "مسار التنقل" : "Breadcrumb"}
        >
          <Link href="/">{ar ? "الرئيسية" : "Home"}</Link> /{" "}
          <span aria-current="page">{ar ? "المجموعة" : "Collection"}</span>
        </nav>
        <h1>
          {title ??
            (selectedCategory
              ? pick(locale, selectedCategory.nameAr, selectedCategory.nameEn)
              : ar
                ? "المجموعة"
                : "The collection")}
        </h1>
        <p>
          {intro ??
            (ar ? brand.collectionIntro : brand.collectionIntroEn)}
        </p>
      </header>

      <nav className="category-navigation" aria-label={ar ? "أقسام المتجر" : "Store categories"}>
        <Link className={current("category") === "" ? "active" : ""} href="/products">
          <span>{ar ? "كل القطع" : "All pieces"}</span>
        </Link>
        {payload.facets.categories.map((category) => (
          <Link
            key={category.slug}
            className={current("category") === category.slug ? "active" : ""}
            href={`/products?category=${category.slug}`}
          >
            <span>{pick(locale, category.nameAr, category.nameEn)}</span>
            <small>{formatNumber(category.count, locale)}</small>
          </Link>
        ))}
      </nav>

      <p className="results-count" aria-live="polite">
        {pending
          ? ar
            ? "جارٍ التحديث…"
            : "Updating…"
          : ar
            ? `${formatNumber(payload.total, locale)} قطعة`
            : `${formatNumber(payload.total, locale)} pieces`}
        {payload.facets.price.max > 0 && (
          <span className="price-range">
            {" · "}
            {formatMoney(payload.facets.price.min, locale)} –{" "}
            {formatMoney(payload.facets.price.max, locale)}
          </span>
        )}
      </p>

      {payload.items.length === 0 ? (
        <div className="empty-state">
          <h2>{ar ? "لا توجد نتائج مطابقة" : "No matching pieces"}</h2>
          <p>
            {ar
              ? "لا توجد قطع في هذا القسم حاليًا، يمكنكِ تصفّح المجموعة كاملة."
              : "There are no pieces in this category yet; browse the full collection."}
          </p>
          <Link className="btn btn-primary" href="/products">
            {ar ? "كل المجموعة" : "Browse everything"}
          </Link>
        </div>
      ) : (
        <section
          className={`product-grid collection-grid ${pending ? "is-pending" : ""}`}
          ref={revealGroup}
          aria-busy={pending}
        >
          {payload.items.map((product, index) => (
            <ProductCard key={product.id} product={product} eager={index < 4} />
          ))}
        </section>
      )}

      {payload.pages > 1 && (
        <nav
          className="pagination"
          aria-label={ar ? "تنقل الصفحات" : "Pagination"}
        >
          <button
            className="btn btn-secondary"
            disabled={page <= 1}
            onClick={() => apply({ page: String(page - 1) })}
          >
            {ar ? "السابق" : "Previous"}
          </button>
          <span>
            {ar
              ? `صفحة ${formatNumber(page, locale)} من ${formatNumber(payload.pages, locale)}`
              : `Page ${page} of ${payload.pages}`}
          </span>
          <button
            className="btn btn-secondary"
            disabled={page >= payload.pages}
            onClick={() => apply({ page: String(page + 1) })}
          >
            {ar ? "التالي" : "Next"}
          </button>
        </nav>
      )}
    </main>
  );
}

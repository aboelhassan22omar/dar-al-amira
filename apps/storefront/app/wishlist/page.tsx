"use client";

import { useReveal } from "@/lib/reveal";
import Link from "next/link";
import { Heart } from "lucide-react";
import { useEffect, useState } from "react";
import { ProductCard } from "@/components/product-card";
import { useStorefront } from "@/components/storefront-provider";
import { clientFetch } from "@/lib/api";
import { formatNumber } from "@/lib/display";
import type { Product } from "@/lib/types";

/**
 * The wishlist is a list of product ids (kept locally for guests, on the account
 * once signed in), so the page resolves them against the live catalogue: a piece
 * that was archived or sold out shows its current state rather than a stale copy.
 */
export default function WishlistPage() {
  const { wishlist, locale } = useStorefront();
  const revealGroup = useReveal<HTMLElement>(true);
  const [products, setProducts] = useState<Product[] | null>(null);
  const [failed, setFailed] = useState(false);
  const ar = locale === "ar";

  useEffect(() => {
    if (wishlist.length === 0) {
      setProducts([]);
      return;
    }
    let cancelled = false;
    void (async () => {
      try {
        const payload = await clientFetch<{ products: Product[] }>(
          `/v1/products/by-ids?ids=${encodeURIComponent(wishlist.join(","))}`,
        );
        if (cancelled) return;
        // Saved order is preserved, and anything no longer on sale drops out.
        const byId = new Map(
          payload.products.map((product) => [product.id, product]),
        );
        setProducts(
          wishlist
            .map((id) => byId.get(id))
            .filter((item): item is Product => Boolean(item)),
        );
      } catch {
        if (!cancelled) setFailed(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [wishlist]);

  if (wishlist.length === 0)
    return (
      <main id="content" className="container empty route-enter">
        <div className="empty-icon">
          <Heart size={42} />
        </div>
        <h1 className="section-title">
          {ar ? "احتفظي بما لفتكِ" : "Save what caught your eye"}
        </h1>
        <p>
          {ar
            ? "اضغطي على القلب بجانب أي قطعة لتجديها هنا لاحقًا."
            : "Tap the heart on any piece to find it here later."}
        </p>
        <Link className="btn btn-primary" href="/products">
          {ar ? "اكتشفي المجموعة" : "Explore the collection"}
        </Link>
      </main>
    );

  return (
    <main id="content" className="container route-enter">
      <header className="page-hero">
        <h1>{ar ? "المفضلة" : "Wishlist"}</h1>
        <p>
          {ar
            ? `${formatNumber(wishlist.length, locale)} قطعة محفوظة`
            : `${wishlist.length} saved pieces`}
        </p>
      </header>

      {failed && (
        <p className="form-error" role="alert">
          {ar
            ? "تعذّر تحميل القطع المحفوظة الآن."
            : "Saved pieces could not be loaded right now."}
        </p>
      )}

      {products === null && !failed && (
        <p aria-live="polite">{ar ? "جارٍ التحميل…" : "Loading…"}</p>
      )}

      {products && products.length > 0 && (
        <section className="product-grid collection-grid" ref={revealGroup}>
          {products.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </section>
      )}

      {products && products.length === 0 && !failed && (
        <p className="empty-note">
          {ar
            ? "القطع المحفوظة لم تعد متاحة في المتجر."
            : "The saved pieces are no longer available in the store."}
        </p>
      )}
    </main>
  );
}

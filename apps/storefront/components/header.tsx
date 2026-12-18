"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Heart, Search, ShoppingBag } from "lucide-react";
import { BrandLogo } from "./brand-logo";
import { OfferBar } from "./offer-bar";
import { useCart } from "./cart-context";
import { useStorefront } from "./storefront-provider";
import { pick } from "@/lib/display";
import type { Category } from "@/lib/types";

/**
 * The palace header (owner, 2026-12-18): one floating glass pill with the name and crown, the categories,
 * and the search, saved pieces and bag. It frosts a little more once the page moves under it.
 */
export function Header({ categories }: { categories: Category[] }) {
  const { count, added } = useCart();
  const { locale, setLocale, wishlist, settings } = useStorefront();
  const path = usePathname();
  const ar = locale === "ar";
  const announcement = settings.announcement;
  // A category with no pieces yet stays out of the menu.
  const navCategories = categories.filter((category) => category.showInNav && (category.productCount ?? 1) > 0);
  // Read after hydration, so the header renders the same on the server and in the browser
  // (useSearchParams would need a Suspense boundary, which hydrates the header late and out of step).
  const [activeCategory, setActiveCategory] = useState<string | null>(null);
  useEffect(() => {
    setActiveCategory(path === "/products" ? new URLSearchParams(window.location.search).get("category") ?? "" : null);
  }, [path]);

  // Glass header: once the page moves under it, it frosts and lifts (a class flip, no layout change).
  const header = useRef<HTMLElement>(null);
  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      header.current?.toggleAttribute("data-scrolled", window.scrollY > 8);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <>
      <OfferBar />
      {announcement.active && (announcement.textAr || announcement.textEn) && (
        <div className="announcement">{pick(locale, announcement.textAr, announcement.textEn)}</div>
      )}
      <header className="site-header palace-header" ref={header}>
        <div className="container header-pill">
          <Link className="brand-logo" href="/" aria-label={`${settings.store.name}، الصفحة الرئيسية`}>
            <BrandLogo />
          </Link>
          <nav className="desktop-nav" aria-label={ar ? "الأقسام" : "Categories"}>
            <div className="nav-row">
              <Link href="/" aria-current={path === "/" ? "page" : undefined}>
                {ar ? "الرئيسية" : "Home"}
              </Link>
              {navCategories.slice(0, 6).map((category) => (
                <Link
                  key={category.id}
                  href={`/products?category=${category.slug}`}
                  onClick={() => setActiveCategory(category.slug)}
                  aria-current={activeCategory === category.slug ? "page" : undefined}
                >
                  {pick(locale, category.nameAr, category.nameEn)}
                </Link>
              ))}
              <Link href="/products" onClick={() => setActiveCategory("")} aria-current={activeCategory === "" ? "page" : undefined}>
                {ar ? "كل المنتجات" : "All pieces"}
              </Link>
            </div>
          </nav>
          <div className="header-side header-end">
            <Link className="icon-btn" href="/search" aria-label={ar ? "البحث" : "Search"}>
              <Search size={19} strokeWidth={1.7} />
            </Link>
            <Link className="icon-btn" href="/wishlist" aria-label={ar ? `المفضلة، ${wishlist.length}` : `Saved, ${wishlist.length}`}>
              <Heart size={19} strokeWidth={1.7} />
              {wishlist.length > 0 && <span className="wishlist-dot" />}
            </Link>
            <Link className="icon-btn" href="/cart" aria-label={ar ? `السلة، ${count} قطعة` : `Bag, ${count} items`}>
              <ShoppingBag size={19} strokeWidth={1.7} />
              {/* Keyed by each add, so the badge pops when something lands in the bag. */}
              {count > 0 && (
                <span key={added} className={`cart-count ${added ? "is-bumped" : ""}`}>
                  {count}
                </span>
              )}
            </Link>
            <button
              className="lang-btn"
              onClick={() => setLocale(ar ? "en" : "ar")}
              aria-label={ar ? "Switch to English" : "التحويل إلى العربية"}
            >
              {ar ? "EN" : "ع"}
            </button>
          </div>
        </div>
      </header>
    </>
  );
}

"use client";
import Link from "next/link";
import { Heart, Home, LayoutGrid, Search, ShoppingBag } from "lucide-react";
import { usePathname } from "next/navigation";
import { useCart } from "./cart-context";
import { useStorefront } from "./storefront-provider";

const links = [
  { href: "/", ar: "الرئيسية", en: "Home", Icon: Home },
  { href: "/products", ar: "المجموعة", en: "Shop", Icon: LayoutGrid },
  { href: "/search", ar: "البحث", en: "Search", Icon: Search },
  { href: "/wishlist", ar: "المفضلة", en: "Saved", Icon: Heart },
  { href: "/cart", ar: "السلة", en: "Bag", Icon: ShoppingBag },
];

/**
 * The phone's own navigation. It steps aside on a product page (the buy bar takes its place) and
 * during checkout, so nothing competes with the one button that matters there.
 */
export function BottomNav() {
  const path = usePathname();
  const { locale, wishlist } = useStorefront();
  const { count, added } = useCart();
  if (path.startsWith("/products/") || path.startsWith("/checkout")) return null;
  const isActive = (href: string) => (href === "/" ? path === "/" : path.startsWith(href));
  return (
    <nav className="bottom-nav" aria-label={locale === "ar" ? "التنقل على الهاتف" : "Mobile navigation"}>
      {links.map(({ href, ar, en, Icon }) => {
        const label = locale === "ar" ? ar : en;
        const badge = href === "/cart" ? count : href === "/wishlist" ? wishlist.length : 0;
        return (
          <Link key={href} href={href} className={isActive(href) ? "active" : ""} aria-current={isActive(href) ? "page" : undefined}>
            <span className="bottom-nav-icon">
              <i className="bottom-nav-pill" aria-hidden="true" />
              <Icon aria-hidden="true" />
              {badge > 0 && (
                <b key={href === "/cart" ? added : 0} className={`bottom-nav-badge ${href === "/cart" && added ? "is-bumped" : ""}`}>
                  {badge}
                </b>
              )}
            </span>
            <span>{label}</span>
          </Link>
        );
      })}
    </nav>
  );
}

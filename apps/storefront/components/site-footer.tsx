"use client";

import Link from "next/link";
import { BrandLogo } from "./brand-logo";
import { useStorefront } from "./storefront-provider";
import type { Category } from "@/lib/types";

export function SiteFooter({ categories }: { categories: Category[] }) {
  const { locale, settings } = useStorefront();
  const ar = locale === "ar";
  const store = settings.store;

  return (
    <footer className="site-footer">
      <div className="container footer-compact">
        <Link className="footer-brand-logo" href="/" aria-label={store.name}>
          <BrandLogo size="lg" />
        </Link>
        <nav className="footer-links" aria-label={ar ? "روابط المتجر" : "Store links"}>
          <Link href="/products">{ar ? "المنتجات" : "Products"}</Link>
          {categories.filter((category) => (category.productCount ?? 1) > 0).map((category) => (
            <Link href={`/products?category=${category.slug}`} key={category.id}>
              {ar ? category.nameAr : category.nameEn || category.nameAr}
            </Link>
          ))}
          <Link href="/shipping">{ar ? "الشحن والاستبدال" : "Shipping & returns"}</Link>
          <Link href="/contact">{ar ? "تواصلي معنا" : "Contact us"}</Link>
        </nav>
      </div>
      <p className="container footer-tagline">أناقتك.. احتشامك.. سر جمالك</p>
      <div className="container footer-legal">
        <small>© {new Date().getFullYear()} {store.name}</small>
        {/* dir="ltr": in the Arabic page the English credit would otherwise read "AUREXIS Powered by". */}
        <a className="aurexis-credit" dir="ltr" href="https://aurexis.cc/" target="_blank" rel="noreferrer">
          <span>Powered by</span> <strong>AUREXIS</strong>
        </a>
        <small>{ar ? "جميع الحقوق محفوظة" : "All rights reserved"}</small>
      </div>
    </footer>
  );
}

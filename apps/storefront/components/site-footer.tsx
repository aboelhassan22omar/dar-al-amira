"use client";

import Link from "next/link";
import { brand } from "@/brand.config";
import { islamicContent } from "@amira/content";
import { BrandLogo } from "./brand-logo";
import { useStorefront } from "./storefront-provider";
import type { Category } from "@/lib/types";

/** Al-A'raf 26 under the name (owner, 2026-12-18): the verses are part of the house, not decoration. */
type Quran = Extract<(typeof islamicContent)[number], { kind: "quran" }>;
const footerAyah = islamicContent.find((item): item is Quran => item.id === "al-araf-7-26-excerpt" && item.kind === "quran");

export function SiteFooter({ categories }: { categories: Category[] }) {
  const { locale, settings } = useStorefront();
  const ar = locale === "ar";
  const store = settings.store;

  return (
    <footer className="site-footer">
      <div className="container footer-compact">
        {/* The tagline sits right under the logo (owner, 2026-12-18). */}
        <div className="footer-brand">
          <Link className="footer-brand-logo" href="/" aria-label={store.name}>
            <BrandLogo size="lg" />
          </Link>
          <p className="footer-tagline">{ar ? brand.tagline : brand.taglineEn}</p>
        </div>
        <nav className="footer-links" aria-label={ar ? "روابط المتجر" : "Store links"}>
          <Link href="/products">{ar ? "المنتجات" : "Products"}</Link>
          {categories.filter((category) => (category.productCount ?? 1) > 0).map((category) => (
            <Link href={`/products?category=${category.slug}`} key={category.id}>
              {ar ? category.nameAr : category.nameEn || category.nameAr}
            </Link>
          ))}
          <Link href="/shipping">{ar ? "الشحن والاستبدال" : "Shipping & exchanges"}</Link>
          {/* WhatsApp and the social pages live on the contact page only (owner, 2026-12-18). */}
          <Link href="/contact">{ar ? "تواصلي معنا" : "Contact us"}</Link>
        </nav>
      </div>
      {footerAyah && (
        <p className="container footer-ayah" dir="rtl" lang="ar">
          <span className="ayah-text">﴿ {footerAyah.arabic} ﴾</span>
          <cite>{`سورة ${footerAyah.surah} · الآية ${footerAyah.ayah}`}</cite>
        </p>
      )}
      <div className="container footer-legal">
        <small>© {new Date().getFullYear()} {store.name}</small>
        {/* dir="ltr": in the Arabic page the English credit would otherwise read "AUREXIS Powered by". */}
        {brand.credit && (
          <a className="aurexis-credit" dir="ltr" href={brand.credit.href} target="_blank" rel="noreferrer">
            <span>Powered by</span> <strong>{brand.credit.label}</strong>
          </a>
        )}
        <small>{ar ? "جميع الحقوق محفوظة" : "All rights reserved"}</small>
      </div>
    </footer>
  );
}

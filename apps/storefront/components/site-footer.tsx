"use client";

import Link from "next/link";
import { brand } from "@/brand.config";
import { BrandLogo } from "./brand-logo";
import { useStorefront } from "./storefront-provider";
import { storeWhatsappNumbers, whatsappLink } from "@/lib/display";
import type { Category } from "@/lib/types";

export function SiteFooter({ categories }: { categories: Category[] }) {
  const { locale, settings } = useStorefront();
  const ar = locale === "ar";
  const store = settings.store;
  const whatsapp = whatsappLink(storeWhatsappNumbers(store)[0]);
  // Only the channels the owner has set (WhatsApp is the way to reach the shop; the rest are to follow it).
  const socials = [
    { href: whatsapp, label: ar ? "واتساب" : "WhatsApp" },
    { href: store.facebook, label: ar ? "فيسبوك" : "Facebook" },
    { href: store.instagram, label: ar ? "إنستجرام" : "Instagram" },
    { href: store.tiktok, label: ar ? "تيك توك" : "TikTok" },
  ].filter((social): social is { href: string; label: string } => Boolean(social.href?.trim()));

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
          <Link href="/shipping">{ar ? "الشحن والاستبدال" : "Shipping & exchanges"}</Link>
          <Link href="/contact">{ar ? "تواصلي معنا" : "Contact us"}</Link>
          {socials.map((social) => (
            <a href={social.href} target="_blank" rel="noreferrer" key={social.label}>
              {social.label}
            </a>
          ))}
        </nav>
      </div>
      <p className="container footer-tagline">{ar ? brand.tagline : brand.taglineEn}</p>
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

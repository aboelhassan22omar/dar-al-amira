"use client";

import Link from "next/link";
import { ArrowLeft, ArrowRight, Gem, ShieldCheck, Truck } from "lucide-react";
import { islamicContent } from "@amira/content";
import { ProductCard } from "@/components/product-card";
import { ProductVisual } from "@/components/product-visual";
import { Reveal } from "@/components/reveal";
import { useStorefront } from "@/components/storefront-provider";
import { formatNumber, imageForVariant, pick } from "@/lib/display";
import type { Category, HomePayload, Product, Review } from "@/lib/types";

/**
 * The home page of Dar Al-Amira (redesign 2026-12-09): no hero. It opens like the door of a maison:
 * a short letterhead with the tagline, the categories as arched windows, then the pieces themselves.
 * The velvet of the campaign poster appears once, as the campaign band, so it keeps its weight.
 */
export function HomeView({
  categories,
  sections,
  colors,
  reviews,
}: {
  categories: Category[];
  sections: HomePayload["sections"];
  colors: { internalName: string; nameAr: string; nameEn: string | null; hex: string }[];
  reviews: (Review & { productSlug: string; productName: string })[];
  counts: { products: number; colors: number };
}) {
  const { locale, settings, track } = useStorefront();
  const ar = locale === "ar";
  const Arrow = ar ? ArrowLeft : ArrowRight;
  const home = settings.homepage;

  const filled = categories.filter((category) => (category.productCount ?? 1) > 0);
  const pieces = dedupe([...sections.featured, ...sections.newArrivals, ...sections.bestsellers]);
  const collection = pieces.slice(0, 8);
  const bestsellers = sections.bestsellers.slice(0, 4);
  // Each arch shows one real piece of its own category (never a stock picture). The niqab arch is
  // zoomed onto the niqab itself, so it reads as "niqabs" and not as another khimar (owner, 2026-12-10).
  const archPiece = (category: Category) => {
    if (category.coverUrl) return { src: category.coverUrl, tintable: false, color: undefined };
    const product = pieces.find((p) => p.category.slug === category.slug);
    if (!product) return null;
    const visual = imageForVariant(product, undefined);
    const deepest = [...product.colors].sort((x, y) => luminance(x.hex) - luminance(y.hex))[0];
    return { src: visual.url, tintable: visual.tintable, color: deepest?.hex };
  };

  return (
    <main id="content" className="route-enter home">
      <section className="letterhead" aria-labelledby="home-title">
        <div className="container">
          <h1 id="home-title" className="letterhead-title">
            {pick(locale, home.heroTitle, home.heroTitleEn) ||
              (ar ? "أناقتك.. احتشامك.. سر جمالك" : "Your elegance.. your modesty.. your beauty")}
          </h1>
          <p className="letterhead-body">
            {pick(locale, home.heroBody, home.heroBodyEn) ||
              (ar
                ? "حجاب ونقاب وخمارات مختارة بعناية، تصلكِ أينما كنتِ في مصر."
                : "Hijabs, niqabs and khimars chosen with care, delivered anywhere in Egypt.")}
          </p>
        </div>
      </section>

      {home.sections.categories && filled.length > 0 && (
        <section className="arches" aria-label={ar ? "الأقسام" : "Categories"}>
          <div className="container arches-row">
            {filled.map((category) => {
              const piece = archPiece(category);
              return (
                <Link
                  key={category.id}
                  className={category.slug === "niqab" ? "arch arch-zoom" : "arch"}
                  href={`/products?category=${category.slug}`}
                  onClick={() => track("category_view", { slug: category.slug })}
                  style={{ "--tone": category.accent ?? "#752759" } as React.CSSProperties}
                >
                  <span className="arch-window">
                    {piece && <ProductVisual src={piece.src} alt="" color={piece.color} tintable={piece.tintable} loading="eager" />}
                  </span>
                  <span className="arch-name">{pick(locale, category.nameAr, category.nameEn)}</span>
                  {category.productCount !== undefined && (
                    <span className="arch-count">
                      {ar ? `${formatNumber(category.productCount, locale)} قطعة` : `${category.productCount} pieces`}
                    </span>
                  )}
                </Link>
              );
            })}
          </div>
        </section>
      )}

      {collection.length > 0 && (
        <section className="section" aria-labelledby="collection-title">
          <div className="container">
            <header className="section-heading">
              <h2 id="collection-title" className="section-title">
                {ar ? "المجموعة" : "The collection"}
              </h2>
              <Link href="/products" className="text-link">
                {ar ? "كل القطع" : "All pieces"} <Arrow size={16} />
              </Link>
            </header>
            <div className="product-grid">
              {collection.map((product, index) => (
                <ProductCard key={product.id} product={product} eager={index < 4} />
              ))}
            </div>
          </div>
        </section>
      )}

      <section className="campaign" aria-labelledby="campaign-title">
        <div className="container campaign-inner">
          <figure className="campaign-figure">
            <img
              src="/brand/campaign/figure.webp"
              width={520}
              height={1024}
              alt={ar ? "منتقبة بنقاب وخمار بنفسجي من دار الأميرة" : "A woman in a purple niqab and khimar"}
              loading="lazy"
            />
          </figure>
          <div className="campaign-copy">
            <h2 id="campaign-title">{ar ? "سر جمالك" : "Your beauty"}</h2>
            <p>
              {ar
                ? "خامات تريحكِ طول اليوم، وألوان تليق بكل إطلالة، وتفاصيل تكمّل حضوركِ."
                : "Fabrics that stay comfortable all day, colours for every look, details that finish it."}
            </p>
            {home.sections.reassurance && (
              <ul className="promises">
                <li>
                  <ShieldCheck aria-hidden="true" />
                  {ar ? "جودة عالية" : "High quality"}
                </li>
                <li>
                  <Truck aria-hidden="true" />
                  {ar ? "الشحن لكل المحافظات" : "Shipping to every governorate"}
                </li>
                <li>
                  <Gem aria-hidden="true" />
                  {ar ? "أسعار مميزة" : "Great prices"}
                </li>
              </ul>
            )}
            <Link className="btn btn-gold" href="/products">
              {ar ? "تسوّقي المجموعة" : "Shop the collection"} <Arrow size={18} />
            </Link>
          </div>
        </div>
      </section>

      {home.sections.bestsellers && bestsellers.length > 0 && (
        <Reveal>
          <section className="section" aria-labelledby="best-title">
            <div className="container">
              <header className="section-heading">
                <h2 id="best-title" className="section-title">
                  {ar ? "الأكثر طلبًا" : "Most ordered"}
                </h2>
                <Link href="/products?sort=bestselling" className="text-link">
                  {ar ? "عرض الكل" : "See all"} <Arrow size={16} />
                </Link>
              </header>
              <div className="product-grid">
                {bestsellers.map((product) => (
                  <ProductCard key={product.id} product={product} />
                ))}
              </div>
            </div>
          </section>
        </Reveal>
      )}

      {colors.length > 0 && (
        <Reveal>
          <section className="section color-story" aria-labelledby="colors-title">
            <div className="container">
              <header className="section-heading">
                <h2 id="colors-title" className="section-title">
                  {ar ? "تسوّقي حسب اللون" : "Shop by colour"}
                </h2>
              </header>
              <div className="color-story-grid">
                {colors.slice(0, 10).map((color) => (
                  <Link
                    href={`/products?color=${color.internalName}`}
                    className="color-story-card"
                    key={color.internalName}
                  >
                    <i style={{ background: color.hex }} aria-hidden="true" />
                    <span>{pick(locale, color.nameAr, color.nameEn)}</span>
                  </Link>
                ))}
              </div>
            </div>
          </section>
        </Reveal>
      )}

      {reviews.length > 0 && (
        <Reveal>
          <section className="section reviews-section" aria-labelledby="reviews-title">
            <div className="container">
              <header className="section-heading">
                <h2 id="reviews-title" className="section-title">
                  {ar ? "قالوا عن دار الأميرة" : "What customers say"}
                </h2>
              </header>
              <div className="reviews-grid">
                {reviews.map((review) => (
                  <article className="review-card" key={review.id}>
                    <div className="review-stars" aria-label={ar ? `${review.rating} من ٥` : `${review.rating} of 5`}>
                      {"★".repeat(review.rating)}
                      <span aria-hidden="true">{"★".repeat(5 - review.rating)}</span>
                    </div>
                    <blockquote>{review.comment}</blockquote>
                    <cite>
                      {review.customerName}
                      <Link href={`/products/${review.productSlug}`}>{review.productName}</Link>
                    </cite>
                  </article>
                ))}
              </div>
            </div>
          </section>
        </Reveal>
      )}

      <section className="reflection" aria-labelledby="reflection-title">
        <div className="container">
          <h2 id="reflection-title" className="section-title">
            {ar ? "معانٍ نعتز بها" : "Meanings we honour"}
          </h2>
          <div className="reflection-grid">
            {islamicContent.map((item) => (
              <article className="reflection-card" key={item.id}>
                <blockquote dir="rtl">{item.arabic}</blockquote>
                <cite>
                  {item.kind === "quran" ? `سورة ${item.surah} — الآية ${item.ayah}` : item.source}
                </cite>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="section contact-line">
        <div className="container">
          <h2 className="section-title">{ar ? "محتاجة مساعدة في الاختيار؟" : "Need help choosing?"}</h2>
          <p>{ar ? "كلمينا على واتساب أو فيسبوك، ونساعدكِ تختاري المقاس واللون." : "Message us on WhatsApp or Facebook."}</p>
          <Link className="btn btn-secondary" href="/contact">
            {ar ? "تواصلي معنا" : "Contact us"} <Arrow size={16} />
          </Link>
        </div>
      </section>
    </main>
  );
}

function luminance(hex: string): number {
  const n = Number.parseInt(hex.replace("#", "").slice(0, 6), 16);
  if (Number.isNaN(n)) return 1;
  return (0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255;
}

function dedupe(products: Product[]): Product[] {
  const seen = new Set<string>();
  return products.filter((p) => (seen.has(p.id) ? false : (seen.add(p.id), true)));
}

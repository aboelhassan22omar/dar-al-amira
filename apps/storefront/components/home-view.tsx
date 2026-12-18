"use client";

import { useReveal } from "@/lib/reveal";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Gem, HeartHandshake, RefreshCw, ShieldCheck, Truck } from "lucide-react";
import { brand } from "@/brand.config";
import { islamicContent } from "@amira/content";
import { ProductCard } from "@/components/product-card";
import { ProductVisual } from "@/components/product-visual";
import { useStorefront } from "@/components/storefront-provider";
import {
  colorName,
  formatMoney,
  formatNumber,
  imageForVariant,
  pick,
  productName,
  storeWhatsappNumbers,
  whatsappLink,
} from "@/lib/display";
import type { Category, Color, HomePayload, Product, Review } from "@/lib/types";

type Item = (typeof islamicContent)[number];
const content = (id: string) => islamicContent.find((item) => item.id === id) as Item | undefined;
const quranRef = (item: Item) => ("surah" in item ? `سورة ${item.surah} · الآية ${formatNumber(item.ayah)}` : "");
const hadithSource = (item: Item) => ("source" in item ? `رواه ${item.source.replace(/\s*\(\d+\)/g, "").replace("صحيح البخاري", "البخاري").replace("صحيح مسلم", "مسلم").replace("، و", " و")}` : "");

/**
 * The home page in the palace look (owner, 2026-12-18): velvet and gold mihrab arches from «ليالي القصر»,
 * glass, soft light and glowing colours from «نور الدار». The Qur'an and the Sunnah have their own
 * places on the page (owner: «من أهم الحاجات»): never on a button, a price or a product photo.
 * Every name, price, colour and count on it comes from the store itself.
 */
export function HomeView({
  categories,
  sections,
  colors,
  reviews,
  counts,
}: {
  categories: Category[];
  sections: HomePayload["sections"];
  colors: { internalName: string; nameAr: string; nameEn: string | null; hex: string }[];
  reviews: (Review & { productSlug: string; productName: string })[];
  counts: { products: number; colors: number };
}) {
  const { locale, settings, track } = useStorefront();
  const revealGroup = useReveal<HTMLElement>(true);
  const reveal = useReveal<HTMLElement>();
  const ar = locale === "ar";
  const Arrow = ar ? ArrowLeft : ArrowRight;
  const home = settings.homepage;
  const currency = settings.store.currency;
  const money = (value: number) => formatMoney(value, locale, currency);
  const whatsapp = whatsappLink(storeWhatsappNumbers(settings.store)[0], brand.whatsappGreeting);
  const governorates = new Set(settings.shipping.zones.flatMap((zone) => zone.governorates)).size;

  const filled = categories.filter((category) => (category.productCount ?? 1) > 0);
  const pieces = dedupe([...sections.featured, ...sections.newArrivals, ...sections.bestsellers]);
  const collection = pieces.slice(0, 8);
  // The piece with the most colours carries the colour story (today the Malaysian set, 29 colours).
  const richest = [...pieces].sort((x, y) => y.colors.length - x.colors.length)[0];
  // The hero: three real pieces in arches, the middle one tallest.
  const stage = pieces.slice(0, 3).map((product) => ({ product, ...firstPhoto(product) }));
  const centre = stage[1] ?? stage[0];
  const bento = pieces.filter((product) => product.id !== richest?.id).slice(0, 3);

  const nur = content("an-nur-24-31-excerpt");
  const aisha = content("aisha-first-khimars");
  const noor = ["al-ahzab-33-59", "allah-jameel", "haya-only-good"].map(content).filter(Boolean) as Item[];

  const archPiece = (category: Category) => {
    if (category.coverUrl) return { src: category.coverUrl, tintable: false, color: undefined };
    const product = pieces.find((p) => p.category.slug === category.slug);
    if (!product) return null;
    const visual = imageForVariant(product, undefined);
    return { src: visual.url, tintable: visual.tintable, color: undefined };
  };

  return (
    <main id="content" className="route-enter home palace-home">
      {/* ------------------------------------------------ hero */}
      <section className="palace-hero" aria-labelledby="home-title">
        <div className="container palace-hero-grid">
          <div className="palace-hero-copy">
            <span className="glass-pill eyebrow-pill">
              <i aria-hidden="true" /> {brand.name} {brand.subline}
            </span>
            <h1 id="home-title" className="palace-title gold-text">
              {pick(locale, home.heroTitle, home.heroTitleEn) || (ar ? brand.home.heroTitle : brand.home.heroTitleEn)}
            </h1>
            <p className="palace-lead">
              {pick(locale, home.heroBody, home.heroBodyEn) || (ar ? brand.home.heroBody : brand.home.heroBodyEn)}
            </p>
            <div className="palace-actions">
              <Link className="btn btn-gold" href="/products">
                {ar ? "تسوّقي المجموعة" : "Shop the collection"} <Arrow size={18} />
              </Link>
            </div>
            <dl className="palace-facts">
              {counts.products > 0 && (
                <div className="glass-card">
                  <dt>{formatNumber(counts.products, locale)}</dt>
                  <dd>{ar ? "موديلات في الدار" : "pieces in the house"}</dd>
                </div>
              )}
              {counts.colors > 0 && (
                <div className="glass-card">
                  <dt>{formatNumber(counts.colors, locale)}</dt>
                  <dd>{ar ? "لون في الدار كلها" : "colours in all"}</dd>
                </div>
              )}
              {governorates > 0 && (
                <div className="glass-card">
                  <dt>{formatNumber(governorates, locale)}</dt>
                  <dd>{ar ? "محافظة بنوصّلها" : "governorates we deliver to"}</dd>
                </div>
              )}
            </dl>
          </div>

          {stage.length > 0 && (
            <div className="palace-stage" aria-hidden="true">
              <StarRing className="palace-ring" />
              {stage.map(({ product, src }, index) => (
                <Link
                  key={product.id}
                  href={`/products/${product.slug}`}
                  tabIndex={-1}
                  className={`gold-arch stage-arch stage-arch-${index === 1 || stage.length === 1 ? "main" : index === 0 ? "side-a" : "side-b"}`}
                >
                  <span className="gold-arch-inner">
                    <ProductVisual src={src} alt="" loading="eager" />
                  </span>
                </Link>
              ))}
              {centre && (
                <span className="glass-card float-chip float-chip-a">
                  <b>{productName(centre.product, locale)}</b>
                  <span className="gold">{money(centre.product.priceRange?.min ?? centre.product.price)}</span>
                  {centre.color && ` · ${colorName(centre.color, locale)}`}
                </span>
              )}
              {richest && richest.colors.length > 1 && (
                <span className="glass-card float-chip float-chip-b">
                  <span className="float-num gold-text">{formatNumber(richest.colors.length, locale)}</span>{" "}
                  {ar ? `لون في ${productName(richest, locale)}` : `colours in ${productName(richest, locale)}`}
                  <span className="orbs">
                    {richest.colors.slice(0, 7).map((color) => (
                      <Orb key={color.id} hex={color.hex} />
                    ))}
                  </span>
                </span>
              )}
              {governorates > 0 && (
                <span className="glass-card float-chip float-chip-c">
                  {ar ? `بنوصّل لـ${formatNumber(governorates, locale)} محافظة` : `We deliver to ${governorates} governorates`}
                </span>
              )}
            </div>
          )}
        </div>
      </section>

      {/* ------------------------------------------------ An-Nur 31 and the first khimars */}
      {brand.home.showReflection && nur && (
        <section className="ayah-panel-wrap" aria-labelledby="ayah-title">
          <div className="container">
            <figure className="glass-card ayah-panel" dir="rtl" lang="ar">
              <p className="basmala">بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ</p>
              <blockquote id="ayah-title" className="ayah-text gold-text">
                <span className="ayah-bracket">﴿</span> {nur.arabic} <span className="ayah-bracket">﴾</span>
              </blockquote>
              <figcaption className="ayah-ref">{quranRef(nur)}</figcaption>
              {aisha && "narrator" in aisha && (
                <div className="ayah-story">
                  <p>{aisha.narrator}:</p>
                  <blockquote>«{aisha.arabic}»</blockquote>
                  <cite>{hadithSource(aisha)}</cite>
                </div>
              )}
            </figure>
          </div>
        </section>
      )}

      {/* ------------------------------------------------ the colours, gliding */}
      {colors.length > 0 && (
        <nav className="colour-glide" aria-label={ar ? "تسوّقي حسب اللون" : "Shop by colour"}>
          <div className="colour-glide-track">
            {[...colors, ...colors].map((color, index) => (
              <Link
                key={`${color.internalName}-${index}`}
                href={`/products?color=${color.internalName}`}
                className="glass-pill colour-pill"
                tabIndex={index >= colors.length ? -1 : undefined}
                aria-hidden={index >= colors.length ? true : undefined}
              >
                <Orb hex={color.hex} /> {pick(locale, color.nameAr, color.nameEn)}
              </Link>
            ))}
          </div>
        </nav>
      )}

      {/* ------------------------------------------------ categories as mihrab windows */}
      {home.sections.categories && filled.length > 0 && (
        <section className="section" aria-labelledby="cats-title">
          <div className="container">
            <SectionHead id="cats-title" title={ar ? "تسوّقي حسب القسم" : "Shop by category"} />
            <div className="palace-cats" ref={revealGroup}>
              {filled.map((category) => {
                const piece = archPiece(category);
                return (
                  <Link
                    key={category.id}
                    className={`gold-arch palace-cat ${brand.home.zoomCategory && category.slug === brand.home.zoomCategory ? "arch-zoom" : ""}`}
                    href={`/products?category=${category.slug}`}
                    onClick={() => track("category_view", { slug: category.slug })}
                  >
                    <span className="gold-arch-inner">
                      {piece && <ProductVisual src={piece.src} alt="" color={piece.color} tintable={piece.tintable} />}
                    </span>
                    <span className="glass-card palace-cat-cap">
                      <b>{pick(locale, category.nameAr, category.nameEn)}</b>
                      {category.productCount !== undefined && (
                        <span>
                          {ar
                            ? category.productCount > 2
                              ? `${formatNumber(category.productCount, locale)} موديلات`
                              : category.productCount === 2
                                ? "موديلين"
                                : "موديل واحد"
                            : `${category.productCount} pieces`}
                        </span>
                      )}
                    </span>
                  </Link>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* ------------------------------------------------ the house's picks, as a bento */}
      {home.sections.featured && richest && (
        <section className="section" aria-labelledby="picks-title">
          <div className="container">
            <SectionHead id="picks-title" title={ar ? "مختارات الدار" : "The house's picks"} sub={ar ? "كل قطعة بألوانها الحقيقية وسعرها" : "Every piece in its real colours and price"} />
            <div className="bento" ref={revealGroup}>
              <BentoTile product={richest} big money={money} locale={locale} />
              {bento.slice(0, 2).map((product) => (
                <BentoTile key={product.id} product={product} money={money} locale={locale} />
              ))}
              <div className="glass-card bento-tile bento-ask">
                <div>
                  <h3 className="gold-text">{ar ? "محتارة في اللون؟" : "Unsure of the colour?"}</h3>
                  <p>{ar ? "ابعتيلنا على واتساب ونبعتلك صور الألوان الحقيقية قبل ما تطلبي." : "Message us on WhatsApp for real photos of the colours."}</p>
                </div>
                {whatsapp ? (
                  <a className="btn btn-gold btn-small" href={whatsapp} target="_blank" rel="noreferrer">
                    <WhatsappIcon /> {ar ? "كلمينا" : "Message us"}
                  </a>
                ) : (
                  <Link className="btn btn-gold btn-small" href="/contact">{ar ? "تواصلي معنا" : "Contact us"}</Link>
                )}
              </div>
              {bento[2] && <BentoTile product={bento[2]} money={money} locale={locale} />}
            </div>
          </div>
        </section>
      )}

      {/* ------------------------------------------------ every piece */}
      {collection.length > 0 && (
        <section className="section" aria-labelledby="collection-title">
          <div className="container">
            <SectionHead id="collection-title" title={ar ? "كل الموديلات" : "Every piece"} />
            <nav className="glass-pill tab-row" aria-label={ar ? "الأقسام" : "Categories"}>
              <Link href="/products" className="is-on">
                {ar ? `الكل (${formatNumber(counts.products || collection.length, locale)})` : "All"}
              </Link>
              {filled.map((category) => (
                <Link key={category.id} href={`/products?category=${category.slug}`}>
                  {pick(locale, category.nameAr, category.nameEn)}
                </Link>
              ))}
            </nav>
            <div className="product-grid" ref={revealGroup}>
              {collection.map((product, index) => (
                <ProductCard key={product.id} product={product} eager={index < 4} />
              ))}
            </div>
          </div>
        </section>
      )}

      {/* ------------------------------------------------ one piece, every colour */}
      {richest && richest.colors.length > 4 && (
        <section className="section" aria-labelledby="colour-title">
          <div className="container">
            <div className="glass-card colour-story-box" ref={reveal}>
              <div>
                <h2 id="colour-title" className="colour-story-title">
                  {productName(richest, locale)}
                  <span className="gold-text">{ar ? `بـ${formatNumber(richest.colors.length, locale)} لون` : `in ${richest.colors.length} colours`}</span>
                </h2>
                <p>{pick(locale, richest.shortDescription, richest.shortDescriptionEn)}</p>
                <div className="orbs orbs-lg">
                  {richest.colors.map((color) => (
                    <Orb key={color.id} hex={color.hex} title={colorName(color, locale)} />
                  ))}
                </div>
                <Link className="btn btn-gold" href={`/products/${richest.slug}`}>
                  {ar ? "اختاري لونك" : "Choose your colour"} · {money(richest.priceRange?.min ?? richest.price)}
                </Link>
              </div>
              <div className="colour-story-arches" aria-hidden="true">
                {photosOfColours(richest, 3).map((src) => (
                  <span className="gold-arch" key={src}>
                    <span className="gold-arch-inner">
                      <ProductVisual src={src} alt="" />
                    </span>
                  </span>
                ))}
              </div>
            </div>
          </div>
        </section>
      )}

      {reviews.length > 0 && (
        <section className="section reviews-section" aria-labelledby="reviews-title">
          <div className="container">
            <SectionHead id="reviews-title" title={ar ? brand.home.reviewsTitle : brand.home.reviewsTitleEn} />
            <div className="reviews-grid" ref={revealGroup}>
              {reviews.map((review) => (
                <article className="review-card glass-card" key={review.id}>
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
      )}

      {/* ------------------------------------------------ from the Qur'an and the Sunnah */}
      {brand.home.showReflection && noor.length > 0 && (
        <section className="section" aria-labelledby="noor-title">
          <div className="container">
            <SectionHead id="noor-title" title="من نور القرآن والسنة" />
            <div className="noor-grid" ref={revealGroup}>
              {noor.map((item) => (
                <figure className={`glass-card noor-card ${item.kind === "quran" ? "is-quran" : ""}`} key={item.id} dir="rtl" lang="ar">
                  <span className="noor-kind">{item.kind === "quran" ? "قال الله تعالى" : "قال رسول الله ﷺ"}</span>
                  <blockquote className={item.kind === "quran" ? "gold-text" : undefined}>
                    {item.kind === "quran" ? `﴿ ${item.arabic} ﴾` : `«${item.arabic}»`}
                  </blockquote>
                  <figcaption>{item.kind === "quran" ? quranRef(item) : hadithSource(item)}</figcaption>
                </figure>
              ))}
            </div>
          </div>
        </section>
      )}

      {home.sections.reassurance && (
        <section className="section promises-section">
          <div className="container promise-grid">
            {brand.home.campaign.promises.map((promise) => {
              const Icon = promiseIcons[promise.icon] ?? Gem;
              return (
                <div className="glass-card promise-card" key={promise.ar}>
                  <Icon aria-hidden="true" />
                  <b>{ar ? promise.ar : promise.en}</b>
                </div>
              );
            })}
            <div className="glass-card promise-card">
              <WhatsappIcon />
              <b>{ar ? "محتاجة مساعدة في الاختيار؟" : "Need help choosing?"}</b>
              <Link className="text-link" href="/contact">
                {ar ? "تواصلي معنا" : "Contact us"} <Arrow size={14} />
              </Link>
            </div>
          </div>
        </section>
      )}
    </main>
  );
}

function SectionHead({ id, title, sub }: { id: string; title: string; sub?: string }) {
  return (
    <header className="palace-head">
      <span className="palace-orn" aria-hidden="true">
        <StarMark />
      </span>
      <h2 id={id} className="section-title">
        {title}
      </h2>
      {sub && <p>{sub}</p>}
    </header>
  );
}

function BentoTile({
  product,
  big = false,
  money,
  locale,
}: {
  product: Product;
  big?: boolean;
  money: (value: number) => string;
  locale: "ar" | "en";
}) {
  const ar = locale === "ar";
  const { src } = firstPhoto(product);
  const count = product.colors.length;
  return (
    <Link href={`/products/${product.slug}`} className={`bento-tile ${big ? "bento-big" : ""}`}>
      <ProductVisual src={src} alt="" />
      {big ? (
        <span className="bento-num gold-text" aria-hidden="true">
          {formatNumber(count, locale)}
          <small>{ar ? "لون" : "colours"}</small>
        </span>
      ) : (
        count > 1 && <span className="glass-tag">{ar ? (count > 10 ? `${formatNumber(count, locale)} لون` : `${formatNumber(count, locale)} ألوان`) : `${count} colours`}</span>
      )}
      <span className="bento-copy">
        <h3>{productName(product, locale)}</h3>
        <span className="gold">{money(product.priceRange?.min ?? product.price)}</span>
        {big && (
          <span className="orbs">
            {product.colors.slice(0, 12).map((color) => (
              <Orb key={color.id} hex={color.hex} />
            ))}
          </span>
        )}
      </span>
    </Link>
  );
}

function Orb({ hex, title }: { hex: string; title?: string }) {
  return <i className="orb" style={{ "--c": hex } as React.CSSProperties} title={title} aria-hidden={title ? undefined : true} />;
}

/** The eight-pointed star (khatam) in gold lines, the frame behind the hero arches. */
function StarRing({ className }: { className?: string }) {
  const star = (r1: number, r2: number) =>
    Array.from({ length: 16 }, (_, i) => {
      const a = (Math.PI * i) / 8 - Math.PI / 2;
      const r = i % 2 ? r2 : r1;
      return `${(100 + r * Math.cos(a)).toFixed(1)},${(100 + r * Math.sin(a)).toFixed(1)}`;
    }).join(" ");
  return (
    <svg className={className} viewBox="0 0 200 200" aria-hidden="true">
      <defs>
        <linearGradient id="palace-ring" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fff0c9" />
          <stop offset=".5" stopColor="#e7c48a" />
          <stop offset="1" stopColor="#e7c48a" stopOpacity=".15" />
        </linearGradient>
      </defs>
      <polygon points={star(98, 76)} />
      <polygon points={star(88, 70)} opacity=".45" transform="rotate(22.5 100 100)" />
      <circle cx="100" cy="100" r="66" opacity=".5" />
    </svg>
  );
}

function StarMark() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
      <path
        fill="currentColor"
        d="M12 1.5 14.6 5.8 19.4 4.6 18.2 9.4 22.5 12 18.2 14.6 19.4 19.4 14.6 18.2 12 22.5 9.4 18.2 4.6 19.4 5.8 14.6 1.5 12 5.8 9.4 4.6 4.6 9.4 5.8Z"
      />
      <circle cx="12" cy="12" r="3.2" fill="var(--paper)" />
    </svg>
  );
}

function WhatsappIcon() {
  return (
    <svg viewBox="0 0 24 24" width="19" height="19" fill="currentColor" aria-hidden="true">
      <path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm0 18.2a8.2 8.2 0 0 1-4.2-1.1l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.3-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.2-1.2-.1-.1-.3-.2-.5-.3z" />
    </svg>
  );
}

const promiseIcons: Record<string, typeof Gem> = {
  quality: ShieldCheck,
  shipping: Truck,
  price: Gem,
  exchange: RefreshCw,
  care: HeartHandshake,
};

/** The product's own first photo and the colour it shows. */
function firstPhoto(product: Product): { src: string; color: Color | undefined } {
  const image = product.images[0];
  const colorId = product.variants.find((variant) => variant.id === image?.variantId)?.colorId;
  return {
    src: image?.url ?? imageForVariant(product, undefined).url,
    color: product.colors.find((color) => color.id === colorId),
  };
}

/** One photo for each of the first few colours of a piece (the front photo of each). */
function photosOfColours(product: Product, count: number): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const image of product.images) {
    const colorId = product.variants.find((variant) => variant.id === image.variantId)?.colorId;
    if (!colorId || seen.has(colorId)) continue;
    seen.add(colorId);
    out.push(image.url);
    if (out.length === count + 2) break;
  }
  // Skip the cover colour (it is in the bento already) when there are enough.
  return (out.length > count ? out.slice(1) : out).slice(0, count);
}

function dedupe(products: Product[]): Product[] {
  const seen = new Set<string>();
  return products.filter((p) => (seen.has(p.id) ? false : (seen.add(p.id), true)));
}

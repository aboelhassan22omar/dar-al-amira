"use client";

import Link from "next/link";
import { Minus, Plus, ShoppingBag, Tag, Trash2, Truck } from "lucide-react";
import { useState } from "react";
import { useCart } from "@/components/cart-context";
import { ProductVisual } from "@/components/product-visual";
import { useStorefront } from "@/components/storefront-provider";
import { formatMoney, formatNumber, pick } from "@/lib/display";

export default function CartPage() {
  const { cart, setQuantity, remove, applyCoupon, removeCoupon, status } =
    useCart();
  const { locale, settings } = useStorefront();
  const [code, setCode] = useState("");
  const [couponError, setCouponError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const ar = locale === "ar";
  const currency = settings.store.currency;

  if (status === "loading" && !cart)
    return (
      <main id="content" className="container empty">
        <p aria-live="polite">
          {ar ? "جارٍ تحميل السلة…" : "Loading your cart…"}
        </p>
      </main>
    );

  if (!cart || cart.items.length === 0)
    return (
      <main id="content" className="container empty route-enter">
        <div className="empty-icon">
          <ShoppingBag size={42} />
        </div>
        <h1 className="section-title">
          {ar ? "سلتكِ تنتظر اختياراتكِ" : "Your cart awaits your edit"}
        </h1>
        <p>
          {ar
            ? "اكتشفي قطعًا صُممت لترافقكِ بهدوء."
            : "Discover pieces made to move quietly with you."}
        </p>
        <Link className="btn btn-primary" href="/products">
          {ar ? "تسوّقي الآن" : "Shop now"}
        </Link>
      </main>
    );

  const { summary, freeShipping } = cart;

  return (
    <main id="content" className="container route-enter">
      <header className="page-hero">
        <h1>{ar ? "سلة التسوق" : "Shopping cart"}</h1>
        <p>
          {ar
            ? `${formatNumber(cart.itemCount, locale)} قطعة`
            : `${cart.itemCount} items`}
        </p>
      </header>

      <div className="cart-layout">
        <section className="panel">
          {cart.items.map((item) => (
            <article className={`cart-line ${item.soldOut ? "is-sold-out" : ""}`} key={item.variantId}>
              <ProductVisual
                src={item.image?.url ?? "/hero-fallback.svg"}
                alt={item.image?.alt ?? ""}
                color={item.color?.hex}
                tintable={item.image?.neutral ?? false}
              />
              <div>
                <h3>
                  <Link href={`/products/${item.slug}`}>
                    {pick(locale, item.nameAr, item.nameEn)}
                  </Link>
                </h3>
                <p>
                  {item.color
                    ? pick(locale, item.color.nameAr, item.color.nameEn)
                    : ""}
                  {item.size ? ` · ${item.size}` : ""}
                </p>
                {item.soldOut && (
                  <p className="form-error cart-line-note" role="alert">
                    {ar ? "اللون ده خلص. شيليه من السلة أو اختاري لون تاني." : "This colour sold out. Remove it or pick another."}
                  </p>
                )}
                <div className="quantity" style={{ width: 118 }}>
                  <button
                    onClick={() =>
                      void setQuantity(item.variantId, item.quantity - 1)
                    }
                    aria-label={ar ? "تقليل الكمية" : "Decrease quantity"}
                  >
                    <Minus size={15} />
                  </button>
                  <output>{formatNumber(item.quantity, locale)}</output>
                  <button
                    disabled={item.quantity >= item.maxQuantity}
                    onClick={() =>
                      void setQuantity(item.variantId, item.quantity + 1)
                    }
                    aria-label={ar ? "زيادة الكمية" : "Increase quantity"}
                  >
                    <Plus size={15} />
                  </button>
                </div>
              </div>
              <strong>{formatMoney(item.lineTotal, locale, currency)}</strong>
              <button
                className="icon-btn"
                onClick={() => void remove(item.variantId)}
                aria-label={
                  ar
                    ? `حذف ${pick(locale, item.nameAr, item.nameEn)}`
                    : `Remove ${pick(locale, item.nameAr, item.nameEn)}`
                }
              >
                <Trash2 size={18} />
              </button>
            </article>
          ))}
        </section>

        <aside className="panel summary">
          <h2>{ar ? "ملخص الطلب" : "Order summary"}</h2>

          {freeShipping.threshold > 0 && (
            <>
              <p>
                <Truck size={15} />{" "}
                {freeShipping.reached
                  ? ar
                    ? "أصبح الشحن مجانيًا لطلبكِ"
                    : "Your order now ships free"
                  : ar
                    ? `باقي ${formatMoney(freeShipping.remaining, locale, currency)} للشحن المجاني`
                    : `${formatMoney(freeShipping.remaining, locale, currency)} away from free shipping`}
              </p>
              <div
                className="shipping-progress"
                role="progressbar"
                aria-valuenow={freeShipping.percent}
                aria-valuemin={0}
                aria-valuemax={100}
              >
                <i
                  style={
                    {
                      "--progress": `${freeShipping.percent}%`,
                    } as React.CSSProperties
                  }
                />
              </div>
            </>
          )}

          <form
            className="coupon-row"
            onSubmit={async (event) => {
              event.preventDefault();
              if (!code.trim()) return;
              setBusy(true);
              setCouponError(null);
              const result = await applyCoupon(code.trim());
              setBusy(false);
              if (result.ok) setCode("");
              else setCouponError(result.message ?? null);
            }}
          >
            <label htmlFor="coupon">{ar ? "كود الخصم" : "Discount code"}</label>
            <div className="coupon-field">
              <input
                id="coupon"
                value={code}
                onChange={(event) => setCode(event.target.value)}
                placeholder={ar ? "مثال: AMIRA10" : "e.g. AMIRA10"}
                autoComplete="off"
              />
              <button className="btn btn-secondary" disabled={busy}>
                <Tag size={16} /> {ar ? "تطبيق" : "Apply"}
              </button>
            </div>
          </form>

          {couponError && (
            <p className="form-error" role="alert">
              {couponError}
            </p>
          )}

          {cart.coupon?.applied && (
            <p className="coupon-applied">
              {ar ? "الكود المطبّق" : "Applied code"}: <b>{cart.coupon.code}</b>
              <button className="text-link" onClick={() => void removeCoupon()}>
                {ar ? "إزالة" : "Remove"}
              </button>
            </p>
          )}
          {/* A code that stopped working (the cart got smaller, or it expired) would block the order: say so, and let her drop it. */}
          {cart.coupon && !cart.coupon.applied && (
            <p className="form-error coupon-stale" role="alert">
              {cart.coupon.message} <b>({cart.coupon.code})</b>
              <button className="text-link" onClick={() => void removeCoupon()}>
                {ar ? "شيلي الكود" : "Remove code"}
              </button>
            </p>
          )}

          <div className="summary-row">
            <span>{ar ? "المجموع الفرعي" : "Subtotal"}</span>
            <strong>{formatMoney(summary.subtotal, locale, currency)}</strong>
          </div>
          {summary.discount > 0 && (
            <div className="summary-row discount">
              <span>{ar ? "الخصم" : "Discount"}</span>
              <strong>
                − {formatMoney(summary.discount, locale, currency)}
              </strong>
            </div>
          )}
          <div className="summary-row">
            <span>{ar ? "الشحن" : "Shipping"}</span>
            <span>
              {cart.destination
                ? summary.shipping === 0
                  ? ar
                    ? "مجاني"
                    : "Free"
                  : formatMoney(summary.shipping, locale, currency)
                : ar
                  ? "يُحسب حسب المحافظة"
                  : "Calculated by governorate"}
            </span>
          </div>
          {/* Until a governorate is chosen the server's total holds a default shipping rate:
              show the pieces only, and say shipping comes on top. */}
          <div className="summary-row total">
            <span>{cart.destination ? (ar ? "الإجمالي" : "Total") : ar ? "المجموع لحد دلوقتي" : "Total so far"}</span>
            <strong>
              {formatMoney(cart.destination ? summary.total : summary.subtotal - summary.discount, locale, currency)}
            </strong>
          </div>
          {!cart.destination && (
            <p className="shipping-hint">
              {ar ? "+ مصاريف الشحن، وبتتحسب لما تختاري المحافظة في الخطوة الجاية." : "+ shipping, calculated from your governorate at checkout."}
            </p>
          )}

          {cart.items.some((item) => item.soldOut) ? (
            // A sold-out line would be refused at checkout: say it here instead.
            <button className="btn btn-primary" disabled style={{ width: "100%", marginTop: 18 }}>
              {ar ? "شيلي اللون اللي خلص الأول" : "Remove the sold-out colour first"}
            </button>
          ) : (
            <Link className="btn btn-primary" href="/checkout" style={{ width: "100%", marginTop: 18 }}>
              {ar ? "متابعة الدفع" : "Continue to checkout"}
            </Link>
          )}
          <Link className="text-link" href="/products">
            {ar ? "متابعة التسوق" : "Keep shopping"}
          </Link>
        </aside>
      </div>
    </main>
  );
}

"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Banknote, Smartphone, Truck, Zap } from "lucide-react";
import { useCart } from "@/components/cart-context";
import { useStorefront } from "@/components/storefront-provider";
import { ApiError, clientFetch } from "@/lib/api";
import { formatMoney, pick, tidyPhoneInput } from "@/lib/display";
import type { PaymentMethod, Settings } from "@/lib/types";

/**
 * Checkout never computes money. The shopper's governorate is sent to the API,
 * which returns the shipping quote and totals, and the same server recalculates
 * everything again when the order is placed.
 */
export default function CheckoutPage() {
  const { cart, quoteShipping, clearLocalToken, refresh, removeCoupon } = useCart();
  const { locale, settings, track } = useStorefront();
  const router = useRouter();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [governorate, setGovernorate] = useState("");
  // Fees and methods are read fresh here: the page-wide settings can be a few minutes old,
  // and the total she sees must be the total the server charges.
  const [livePayment, setLivePayment] = useState<Settings["payment"] | null>(null);
  useEffect(() => {
    let alive = true;
    clientFetch<Settings>("/v1/catalog/settings")
      .then((fresh) => alive && fresh.payment && setLivePayment(fresh.payment))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);
  const payment = livePayment ?? settings.payment ?? { cod: { fee: 0 }, vodafoneCash: null, instapay: null };
  const methods = (
    [
      payment.cod && { id: "cod", fee: payment.cod.fee, Icon: Banknote, title: "الدفع عند الاستلام", hint: "تدفعي لمندوب الشحن لما الطلب يوصل." },
      payment.vodafoneCash && { id: "vodafone_cash", fee: payment.vodafoneCash.fee, Icon: Smartphone, title: "فودافون كاش", hint: "تحوّلي المبلغ وترفعي صورة التحويل بعد الطلب." },
      payment.instapay && { id: "instapay", fee: payment.instapay.fee, Icon: Zap, title: "إنستاباي", hint: "تحوّلي المبلغ وترفعي صورة التحويل بعد الطلب." },
    ] as const
  ).filter(Boolean) as Array<{ id: PaymentMethod; fee: number; Icon: typeof Banknote; title: string; hint: string }>;
  const [method, setMethod] = useState<PaymentMethod>("cod");
  const chosen = methods.find((entry) => entry.id === method) ?? methods[0];
  const fee = chosen?.fee ?? 0;
  const ar = locale === "ar";
  const currency = settings.store.currency;
  const zones = settings.shipping.zones;
  const governorates = [...new Set(zones.flatMap((zone) => zone.governorates))];

  // Once per visit to the checkout, not on every new shipping quote.
  const begun = useRef(false);
  useEffect(() => {
    if (begun.current || !cart?.items.length) return;
    begun.current = true;
    track("begin_checkout", { total: cart.summary.total });
  }, [cart?.items.length, cart?.summary.total, track]);

  if (!cart || cart.items.length === 0)
    return (
      <main id="content" className="container empty route-enter">
        <h1 className="section-title">
          {ar ? "لا توجد قطع في السلة" : "Your cart is empty"}
        </h1>
        <p>
          {ar
            ? "أضيفي قطعة واحدة على الأقل قبل إتمام الطلب."
            : "Add at least one piece before checking out."}
        </p>
        <Link className="btn btn-primary" href="/products">
          {ar ? "تسوّقي الآن" : "Shop now"}
        </Link>
      </main>
    );

  const quote = cart.shippingQuote;

  return (
    <main id="content" className="container route-enter">
      <header className="page-hero">
        <nav className="breadcrumbs">
          <Link href="/cart">{ar ? "السلة" : "Cart"}</Link> /{" "}
          <span aria-current="page">{ar ? "إتمام الطلب" : "Checkout"}</span>
        </nav>
        <h1>{ar ? "خطوة واحدة وتصل إليكِ" : "One step away"}</h1>
      </header>

      <form
        className="checkout-layout"
        onSubmit={async (event) => {
          event.preventDefault();
          const values = new FormData(event.currentTarget);
          setSubmitting(true);
          setError(null);
          try {
            const order = await clientFetch<{ orderNumber: string; total: number; paymentMethod: PaymentMethod; transferTo: string | null }>(
              "/v1/checkout",
              {
                method: "POST",
                body: {
                  cartToken: cart.token,
                  name: values.get("name"),
                  recipientName: values.get("recipientName") || undefined,
                  phone: values.get("phone"),
                  alternatePhone: values.get("alternatePhone") || "",
                  email: "",
                  governorate: values.get("governorate"),
                  area: values.get("area"),
                  addressLine: values.get("address"),
                  landmark: values.get("landmark") || undefined,
                  notes: values.get("notes") || undefined,
                  paymentMethod: chosen?.id ?? "cod",
                  saveAddress: false,
                },
              },
            );
            // The purchase itself is recorded by the server with the order (counting it here too doubled it).
            // The server empties the cart, so the local token is retired to avoid
            // showing a stale summary on the way back.
            clearLocalToken();
            // The success page needs these to show the transfer details and accept the screenshot.
            try {
              sessionStorage.setItem(
                "amira-last-order",
                JSON.stringify({ number: order.orderNumber, phone: values.get("phone"), total: order.total, method: order.paymentMethod, to: order.transferTo }),
              );
            } catch {
              /* private mode: the success page asks for nothing then */
            }
            router.push(
              `/checkout/success?order=${encodeURIComponent(order.orderNumber)}`,
            );
          } catch (cause) {
            const message =
              cause instanceof ApiError
                ? cause.message
                : ar
                  ? "لم يكتمل الطلب، حاولي مرة أخرى"
                  : "The order did not complete, please retry";
            setError(message);
            setSubmitting(false);
            // Stock or coupon problems change the cart, so it is reloaded, quoted again for
            // the governorate she chose (a plain reload would fall back to the default rate).
            const area = String(values.get("area") ?? "") || undefined;
            if (governorate) await quoteShipping(governorate, area);
            else await refresh();
          }
        }}
      >
        <section className="panel">
          <h2>{ar ? "بيانات التوصيل" : "Delivery details"}</h2>

          <div className="field">
            <label htmlFor="name">{ar ? "الاسم الكامل" : "Full name"}</label>
            <input
              id="name"
              name="name"
              autoComplete="name"
              required
              minLength={2}
            />
          </div>

          <div className="field">
            <label htmlFor="recipientName">اسم اللي هيستلم (اختياري)</label>
            <input id="recipientName" name="recipientName" maxLength={100} placeholder="لو حد غيركِ هيستلم الطلب" />
          </div>

          <div className="field">
            <label htmlFor="phone">{ar ? "رقم الهاتف" : "Phone number"}</label>
            <input
              id="phone"
              name="phone"
              dir="ltr"
              inputMode="tel"
              autoComplete="tel"
              required
              placeholder="01xxxxxxxxx"
              onInput={tidyPhoneInput}
              pattern="(?:\+20|0020|0)?1[0125][0-9]{8}"
            />
            <small className="field-hint">
              {ar
                ? "رقمك اللي عليه واتساب: هنبعتلكِ عليه نأكد الطلب قبل الشحن."
                : "Your WhatsApp number: we message you there to confirm before shipping."}
            </small>
          </div>

          <div className="field">
            <label htmlFor="alternatePhone">
              {ar ? "رقم بديل (اختياري)" : "Alternative phone (optional)"}
            </label>
            <input
              id="alternatePhone"
              name="alternatePhone"
              dir="ltr"
              inputMode="tel"
              onInput={tidyPhoneInput}
            />
          </div>

          <div className="field">
            <label htmlFor="governorate">
              {ar ? "المحافظة" : "Governorate"}
            </label>
            <select
              id="governorate"
              name="governorate"
              required
              value={governorate}
              onChange={(event) => {
                setGovernorate(event.target.value);
                if (event.target.value) void quoteShipping(event.target.value);
              }}
            >
              <option value="" disabled>
                {ar ? "اختاري المحافظة" : "Choose governorate"}
              </option>
              {governorates.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label htmlFor="area">{ar ? "المنطقة" : "Area"}</label>
            <input
              id="area"
              name="area"
              required
              minLength={2}
              onBlur={(event) => {
                if (governorate && event.target.value)
                  void quoteShipping(governorate, event.target.value);
              }}
            />
          </div>

          <div className="field">
            <label htmlFor="address">
              {ar ? "العنوان بالتفصيل" : "Detailed address"}
            </label>
            <textarea
              id="address"
              name="address"
              required
              minLength={8}
              rows={3}
              autoComplete="street-address"
            />
          </div>

          <div className="field">
            <label htmlFor="landmark">
              {ar ? "علامة مميزة (اختياري)" : "Landmark (optional)"}
            </label>
            <input id="landmark" name="landmark" />
          </div>

          <div className="field">
            <label htmlFor="notes">
              {ar ? "ملاحظات (اختياري)" : "Notes (optional)"}
            </label>
            <textarea id="notes" name="notes" rows={2} />
          </div>

          <h2>{ar ? "طريقة الدفع" : "Payment method"}</h2>
          <div className="payment-options" role="radiogroup" aria-label="طريقة الدفع">
            {methods.map(({ id, Icon, title, hint }) => (
              <label key={id} className={`payment-option ${chosen?.id === id ? "is-chosen" : ""}`}>
                <input type="radio" name="payment" value={id} checked={chosen?.id === id} onChange={() => setMethod(id)} />
                <Icon size={20} aria-hidden="true" />
                <span>
                  <b>{title}</b>
                  <small>{hint}</small>
                </span>
              </label>
            ))}
          </div>
        </section>

        <aside className="panel summary">
          <h2>{ar ? "طلبكِ" : "Your order"}</h2>
          {cart.items.map((item) => (
            <div className="summary-row" key={item.variantId}>
              <span>
                {pick(locale, item.nameAr, item.nameEn)}
                {item.color
                  ? ` — ${pick(locale, item.color.nameAr, item.color.nameEn)}`
                  : ""}
                {item.size ? ` · ${item.size}` : ""} × {item.quantity}
              </span>
              <strong>{formatMoney(item.lineTotal, locale, currency)}</strong>
            </div>
          ))}

          <div className="summary-row">
            <span>{ar ? "المجموع الفرعي" : "Subtotal"}</span>
            <strong>
              {formatMoney(cart.summary.subtotal, locale, currency)}
            </strong>
          </div>
          {cart.coupon && !cart.coupon.applied && (
            <p className="form-error coupon-stale" role="alert">
              {cart.coupon.message} <b>({cart.coupon.code})</b>
              <button type="button" className="text-link" onClick={() => void removeCoupon()}>
                {ar ? "شيلي الكود" : "Remove code"}
              </button>
            </p>
          )}
          {cart.summary.discount > 0 && (
            <div className="summary-row discount">
              <span>
                {ar ? "الخصم" : "Discount"}
                {cart.coupon?.applied ? ` (${cart.coupon.code})` : ""}
              </span>
              <strong>
                − {formatMoney(cart.summary.discount, locale, currency)}
              </strong>
            </div>
          )}
          <div className="summary-row">
            <span>{ar ? "الشحن" : "Shipping"}</span>
            <span>
              {governorate
                ? cart.summary.shipping === 0
                  ? ar
                    ? "مجاني"
                    : "Free"
                  : formatMoney(cart.summary.shipping, locale, currency)
                : ar
                  ? "اختاري المحافظة"
                  : "Choose a governorate"}
            </span>
          </div>
          {quote.zoneName && quote.minDays && quote.maxDays && (
            <p className="shipping-hint">
              <Truck size={15} /> {quote.zoneName} —{" "}
              {ar
                ? `${quote.minDays} إلى ${quote.maxDays} أيام عمل`
                : `${quote.minDays}–${quote.maxDays} working days`}
            </p>
          )}
          {fee > 0 && (
            <div className="summary-row">
              <span>رسوم {chosen?.title}</span>
              <span>{formatMoney(fee, locale, currency)}</span>
            </div>
          )}
          {/* Before the governorate the server's total holds a default shipping rate: leave it out. */}
          <div className="summary-row total">
            <span>{governorate ? (ar ? "الإجمالي" : "Total") : ar ? "المجموع لحد دلوقتي" : "Total so far"}</span>
            <strong>
              {formatMoney(
                (governorate ? cart.summary.total : cart.summary.subtotal - cart.summary.discount) + fee,
                locale,
                currency,
              )}
            </strong>
          </div>
          {!governorate && (
            <p className="shipping-hint">
              {ar ? "+ مصاريف الشحن. اختاري المحافظة وهيظهرلكِ الإجمالي النهائي." : "+ shipping. Choose your governorate to see the final total."}
            </p>
          )}

          <button
            className="btn btn-primary"
            disabled={submitting}
            style={{ width: "100%", marginTop: 18 }}
          >
            {submitting
              ? ar
                ? "جارٍ تأكيد الطلب…"
                : "Confirming order…"
              : ar
                ? "تأكيد الطلب"
                : "Confirm order"}
          </button>

          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <p className="field-hint">
            {ar
              ? chosen?.id === "cod"
                ? "مش هتدفعي حاجة دلوقتي. طلبكِ هيتسجل وهنبعتلكِ على واتساب نأكد."
                : "بعد تأكيد الطلب هتظهرلكِ بيانات التحويل، وترفعي صورة التحويل."
              : "Nothing is charged now. Your order is recorded immediately and we confirm it on WhatsApp."}
          </p>
        </aside>
        {/* Phone: the total and the confirm button stay at the bottom of the screen. */}
        <div className="confirm-bar">
          <span>
            <small>{governorate ? (ar ? "الإجمالي" : "Total") : ar ? "لحد دلوقتي" : "So far"}</small>
            <b>
              {formatMoney(
                (governorate ? cart.summary.total : cart.summary.subtotal - cart.summary.discount) + fee,
                locale,
                currency,
              )}
            </b>
          </span>
          <button className="btn btn-primary" disabled={submitting} type="submit">
            {submitting ? (ar ? "بيتأكد…" : "Confirming…") : ar ? "تأكيد الطلب" : "Confirm order"}
          </button>
        </div>
      </form>
    </main>
  );
}

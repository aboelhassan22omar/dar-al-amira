"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Copy, ImageUp, Smartphone, Zap } from "lucide-react";
import { useStorefront } from "./storefront-provider";
import { publicApiBase } from "@/lib/api";
import { formatMoney } from "@/lib/display";

export type TransferOrder = {
  number: string;
  phone: string;
  total: number;
  /** Shipping as charged and what the shipping offer took off (orders placed before 2026-12-13 lack them). */
  shipping?: number;
  shippingDiscount?: number;
  method: string;
  /** The number or InstaPay address, as the server gave it with the order. */
  to?: string | null;
};

/**
 * The wallet transfer, ready to confirm (owner, 2026-12-18): Vodafone Cash's own code *9*7*number*amount#
 * opens the phone's dialer with the number and the amount already in; she only enters her wallet PIN.
 * iPhones refuse codes with * and # from a web page, so there she gets the code to copy instead.
 * InstaPay has no public link that fills in the amount, so the amount and the number are one tap to copy.
 */
function vodafoneCode(number: string, totalPiasters: number) {
  return `*9*7*${number.replace(/\D/g, "")}*${Math.ceil(totalPiasters / 100)}#`;
}

function CopyButton({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className="copy-chip"
      onClick={async () => {
        await navigator.clipboard?.writeText(value).catch(() => undefined);
        setCopied(true);
        window.setTimeout(() => setCopied(false), 2000);
      }}
    >
      {copied ? <Check size={15} /> : <Copy size={15} />} {copied ? "اتنسخ" : label}
    </button>
  );
}

/**
 * Where to send the money for a Vodafone Cash or InstaPay order, and the place to upload the transfer
 * screenshot. Used right after the order and again on the tracking page, so she can come back later
 * (or upload again when the owner could not confirm the first screenshot).
 */
export function TransferBox({ order, retry = false }: { order: TransferOrder; retry?: boolean }) {
  const { locale, settings } = useStorefront();
  const [state, setState] = useState<"idle" | "uploading" | "done" | "error">("idle");
  const [problem, setProblem] = useState("");
  const [ios, setIos] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    setIos(/iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1));
  }, []);
  if (order.method === "cod") return null;
  const vodafone = order.method === "vodafone_cash";
  const title = vodafone ? "فودافون كاش" : "إنستاباي";
  const to = order.to || (vodafone ? settings.payment?.vodafoneCash?.number : settings.payment?.instapay?.address) || "";
  const label = vodafone ? "رقم المحفظة" : "رقم إنستاباي";
  const pounds = String(Math.ceil(order.total / 100));
  const code = vodafone && to ? vodafoneCode(to, order.total) : "";

  async function upload(file: File) {
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setState("error");
      setProblem("ارفعي صورة الشاشة JPG أو PNG.");
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setState("error");
      setProblem("الصورة أكبر من 8 ميجا. صوّري الشاشة تاني أو ابعتي صورة أصغر.");
      return;
    }
    setState("uploading");
    try {
      const params = new URLSearchParams({ number: order.number, phone: order.phone });
      const response = await fetch(`${publicApiBase}/v1/orders/payment-proof?${params}`, {
        method: "POST",
        headers: { "content-type": file.type },
        body: file,
      });
      if (!response.ok) {
        const body = (await response.json().catch(() => ({}))) as { error?: string };
        throw new Error(response.status === 413 ? "الصورة أكبر من 8 ميجا." : (body.error ?? "الرفع ماكملش"));
      }
      setState("done");
    } catch (cause) {
      setState("error");
      setProblem(cause instanceof Error ? cause.message : "الرفع ماكملش، جرّبي تاني.");
    }
  }

  return (
    <section className="transfer-box" aria-labelledby={`transfer-title-${order.number}`}>
      <h2 id={`transfer-title-${order.number}`}>
        {retry ? `الدفع بـ${title}: محتاجين صورة تحويل` : `خطوة أخيرة: التحويل بـ${title}`}
      </h2>
      <div className="transfer-amount">
        <span>المبلغ اللي هتحوّليه</span>
        <strong>{formatMoney(order.total, locale, settings.store.currency)}</strong>
        <CopyButton value={pounds} label="انسخي المبلغ" />
      </div>
      {to && (
        <p className="transfer-to">
          {label}: <strong dir="ltr">{to}</strong>
          <CopyButton value={to} label="انسخي الرقم" />
        </p>
      )}
      {vodafone && code && (
        <div className="transfer-go">
          {!ios && (
            <a className="btn btn-gold transfer-go-btn" href={`tel:${code.replace(/#/g, "%23")}`}>
              <Smartphone size={18} /> ادفعي بفودافون كاش دلوقتي
            </a>
          )}
          <p className="field-hint">
            {ios
              ? "من الآيفون: انسخي الكود ده واطلبيه من شاشة الاتصال، هيفتحلك التحويل بالرقم والمبلغ جاهزين، وأكدي بالرقم السري بتاع المحفظة."
              : "هيفتحلك شاشة الاتصال والرقم والمبلغ مكتوبين جاهزين، اضغطي اتصال وأكدي بالرقم السري بتاع المحفظة."}
          </p>
          <p className="transfer-code">
            <strong dir="ltr">{code}</strong>
            <CopyButton value={code} label="انسخي الكود" />
          </p>
          <p className="field-hint">لو محفظتك مش فودافون كاش، حوّلي من محفظتك على نفس الرقم بنفس المبلغ.</p>
        </div>
      )}
      {!vodafone && to && (
        <ol className="transfer-steps">
          <li>افتحي تطبيق إنستاباي واختاري «تحويل» لرقم موبايل.</li>
          <li>الصقي الرقم <strong dir="ltr">{to}</strong> والمبلغ <strong>{pounds} جنيه</strong> (اتنسخوا بزرار واحد فوق).</li>
          <li>أكدي التحويل بالرقم السري.</li>
        </ol>
      )}
      {state === "done" ? (
        <p className="form-success" role="status">
          وصلتنا صورة التحويل. هنراجعها ونأكدلكِ الطلب في أقرب وقت.
        </p>
      ) : (
        <>
          <p className="field-hint">
            {retry
              ? "لو حوّلتي خلاص، ارفعي صورة شاشة التحويل هنا عشان نأكد الطلب."
              : "بعد ما تحوّلي، صوّري شاشة التحويل وارفعيها هنا عشان نأكد الطلب."}
          </p>
          <input
            ref={input}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="sr-only"
            tabIndex={-1}
            aria-hidden="true"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (file) void upload(file);
            }}
          />
          <button type="button" className="btn btn-primary" disabled={state === "uploading"} onClick={() => input.current?.click()}>
            <ImageUp size={18} /> {state === "uploading" ? "بيترفع…" : "ارفعي صورة التحويل"}
          </button>
          {state === "error" && (
            <p className="form-error" role="alert">
              {problem}
            </p>
          )}
        </>
      )}
    </section>
  );
}

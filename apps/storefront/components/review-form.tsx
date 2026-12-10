"use client";

import { useState } from "react";
import { Send } from "lucide-react";
import { clientFetch } from "@/lib/api";
import { useStorefront } from "./storefront-provider";

/**
 * A submitted review is held for moderation, and the form says so before and
 * after sending, so nobody expects their words to appear instantly.
 */
export function ReviewForm({ slug }: { slug: string }) {
  const { locale } = useStorefront();
  const [rating, setRating] = useState(5);
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">(
    "idle",
  );
  const [message, setMessage] = useState<string | null>(null);
  const ar = locale === "ar";

  if (state === "sent")
    return (
      <p className="form-success" role="status">
        {ar
          ? "شكرًا لك — وصلت مراجعتك وستظهر بعد الاعتماد."
          : "Thank you — your review has arrived and will appear once approved."}
      </p>
    );

  return (
    <form
      className="review-form card"
      onSubmit={async (event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        setState("sending");
        setMessage(null);
        try {
          await clientFetch(`/v1/products/${slug}/reviews`, {
            method: "POST",
            body: {
              customerName: String(data.get("customerName") ?? ""),
              rating,
              comment: String(data.get("comment") ?? ""),
              phone: String(data.get("phone") ?? ""),
            },
          });
          setState("sent");
        } catch (cause) {
          setState("error");
          setMessage(
            cause instanceof Error
              ? cause.message
              : ar
                ? "تعذّر إرسال المراجعة"
                : "Could not send the review",
          );
        }
      }}
    >
      <h3>{ar ? "شاركينا تجربتك" : "Share your experience"}</h3>
      <p className="field-hint">
        {ar
          ? "تُنشر المراجعات بعد الاعتماد. إضافة رقم الهاتف المستخدم في الطلب توثّق الشراء."
          : "Reviews are published after approval. Adding the phone used for the order marks it as a verified purchase."}
      </p>

      <fieldset className="rating-field">
        <legend>{ar ? "التقييم" : "Rating"}</legend>
        {[1, 2, 3, 4, 5].map((value) => (
          <label key={value} className={rating >= value ? "is-on" : ""}>
            <input
              type="radio"
              name="rating"
              value={value}
              checked={rating === value}
              onChange={() => setRating(value)}
            />
            <span aria-hidden="true">★</span>
            <span className="sr-only">
              {ar ? `${value} من ٥` : `${value} of 5`}
            </span>
          </label>
        ))}
      </fieldset>

      <div className="field">
        <label htmlFor="review-name">{ar ? "الاسم المعروض" : "Display name"}</label>
        <input
          id="review-name"
          name="customerName"
          required
          minLength={2}
          maxLength={80}
          autoComplete="name"
        />
      </div>

      <div className="field">
        <label htmlFor="review-phone">
          {ar ? "رقم الهاتف (اختياري)" : "Phone (optional)"}
        </label>
        <input
          id="review-phone"
          name="phone"
          type="tel"
          inputMode="numeric"
          autoComplete="tel"
        />
      </div>

      <div className="field">
        <label htmlFor="review-comment">{ar ? "المراجعة" : "Review"}</label>
        <textarea
          id="review-comment"
          name="comment"
          required
          minLength={10}
          maxLength={1000}
          rows={4}
        />
      </div>

      {message && (
        <p className="form-error" role="alert">
          {message}
        </p>
      )}

      <button className="btn btn-secondary" disabled={state === "sending"}>
        <Send size={17} />{" "}
        {state === "sending"
          ? ar
            ? "جارٍ الإرسال"
            : "Sending"
          : ar
            ? "إرسال المراجعة"
            : "Send review"}
      </button>
    </form>
  );
}

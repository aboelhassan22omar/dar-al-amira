"use client";

import { useState } from "react";
import { PenLine, X } from "lucide-react";
import { ReviewForm } from "./review-form";
import { useStorefront } from "./storefront-provider";
import { formatDate } from "@/lib/display";
import type { Review } from "@/lib/types";

/**
 * "قالوا عن القطعة دي" (owner, 2026-12-09: softer and more feminine than a grid of boxes).
 * Each review sits in an arch, the shape of the store's windows; on a phone they swipe sideways.
 * The form stays folded behind one button until she wants to write.
 */
export function ProductReviews({
  slug,
  reviews,
  rating,
}: {
  slug: string;
  reviews: Review[];
  rating: { average: number; count: number };
}) {
  const { locale } = useStorefront();
  const ar = locale === "ar";
  const [writing, setWriting] = useState(false);
  const stars = (value: number) => (
    <span className="stars" aria-label={ar ? `${value} من ٥` : `${value} of 5`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <i key={n} className={n <= Math.round(value) ? "on" : ""} aria-hidden="true">
          ★
        </i>
      ))}
    </span>
  );

  return (
    <section className="section reviews-block" id="reviews" aria-labelledby="reviews-title">
      <header className="reviews-head">
        <h2 id="reviews-title" className="section-title">
          {ar ? "قالوا عن القطعة دي" : "What they say"}
        </h2>
        {rating.count > 0 && (
          <p className="reviews-score">
            <b>{rating.average.toLocaleString(ar ? "ar-EG" : "en", { maximumFractionDigits: 1 })}</b>
            {stars(rating.average)}
            <small>{ar ? `من ${rating.count} رأي` : `${rating.count} reviews`}</small>
          </p>
        )}
      </header>

      {reviews.length === 0 ? (
        <div className="reviews-empty">
          {stars(5)}
          <p>{ar ? "لسه محدش كتب رأيه في القطعة دي. كوني أول واحدة تقولّنا رأيها." : "No reviews yet. Be the first."}</p>
        </div>
      ) : (
        <ul className="review-arches">
          {reviews.map((review, index) => (
            <li key={review.id} className="review-arch" style={{ "--i": index } as React.CSSProperties}>
              <span className="review-initial" aria-hidden="true">
                {review.customerName.trim().charAt(0)}
              </span>
              {stars(review.rating)}
              <blockquote>{review.comment}</blockquote>
              <footer>
                <b>{review.customerName}</b>
                {review.verifiedPurchase && <span className="verified-pill">{ar ? "اشترت القطعة" : "Verified"}</span>}
                <small>{formatDate(review.createdAt, locale)}</small>
              </footer>
            </li>
          ))}
        </ul>
      )}

      <div className={`review-compose ${writing ? "is-open" : ""}`}>
        <button
          type="button"
          className={writing ? "btn btn-secondary review-toggle" : "btn btn-primary review-toggle"}
          aria-expanded={writing}
          aria-controls="review-form-panel"
          onClick={() => setWriting((open) => !open)}
        >
          {writing ? <X size={17} /> : <PenLine size={17} />}
          {writing ? (ar ? "مش دلوقتي" : "Not now") : ar ? "اكتبي رأيكِ" : "Write a review"}
        </button>
        <div id="review-form-panel" className="review-form-panel" hidden={!writing}>
          <ReviewForm slug={slug} />
        </div>
      </div>
    </section>
  );
}

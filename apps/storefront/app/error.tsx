"use client";
import { useStorefront } from "@/components/storefront-provider";
export default function ErrorPage({ reset }: { reset: () => void }) {
  const { locale } = useStorefront();
  const ar = locale === "ar";
  return (
    <main className="container empty">
      <h1 className="section-title">
        {ar ? "لم تكتمل الخطوة" : "Something went wrong"}
      </h1>
      <p>
        {ar
          ? "حدث خطأ مؤقت. جرّبي مرة أخرى."
          : "A temporary error occurred. Please try again."}
      </p>
      <button className="btn btn-primary" onClick={reset}>
        {ar ? "إعادة المحاولة" : "Try again"}
      </button>
    </main>
  );
}

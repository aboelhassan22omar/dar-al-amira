import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ProductPageShell } from "@/components/product-page-shell";
import { ApiError, serverFetch } from "@/lib/api";
import type { ProductPayload } from "@/lib/types";

const load = async (slug: string) => {
  try {
    return await serverFetch<ProductPayload>(
      `/v1/products/${encodeURIComponent(slug)}`,
      // Short, so a colour the owner marks sold out in the admin shows within half a minute.
      { revalidate: 30 },
    );
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  }
};

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const payload = await load(slug);
  if (!payload) return { title: "منتج غير موجود" };
  const { product } = payload;
  const image = product.images[0]?.url;
  return {
    title: product.seoTitle ?? product.nameAr,
    description: product.seoDescription ?? product.shortDescription,
    alternates: { canonical: `/products/${product.slug}` },
    openGraph: {
      title: product.nameAr,
      description: product.shortDescription,
      ...(image ? { images: [image] } : {}),
      type: "website",
    },
  };
}

export default async function ProductPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const payload = await load(slug);
  if (!payload) notFound();

  // Product structured data comes from the same numbers the page shows, so the
  // rich result cannot drift from the live price or availability.
  const structuredData = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: payload.product.nameAr,
    description: payload.product.shortDescription,
    sku: payload.product.variants[0]?.sku,
    image: payload.product.images.map((image) => image.url),
    category: payload.product.category.nameAr,
    offers: {
      "@type": "Offer",
      priceCurrency: "EGP",
      price: (payload.product.price / 100).toFixed(2),
      availability: payload.product.inStock
        ? "https://schema.org/InStock"
        : "https://schema.org/OutOfStock",
    },
    ...(payload.rating.count > 0
      ? {
          aggregateRating: {
            "@type": "AggregateRating",
            ratingValue: payload.rating.average,
            reviewCount: payload.rating.count,
          },
        }
      : {}),
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
      />
      <ProductPageShell {...payload} />
    </>
  );
}

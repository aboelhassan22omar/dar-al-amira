import { HomeView } from "@/components/home-view";
import { serverFetchOptional } from "@/lib/api";
import type { HomePayload } from "@/lib/types";

export default async function Home() {
  const payload = await serverFetchOptional<HomePayload>("/v1/catalog/home", {
    revalidate: 60,
  });

  const categories = payload?.categories ?? [];
  const sections = payload?.sections ?? {
    featured: [],
    bestsellers: [],
    newArrivals: [],
    onSale: [],
  };
  const colors = payload?.colors ?? [];
  const reviews = payload?.reviews ?? [];
  const counts = payload?.counts ?? { products: 0, colors: 0 };

  return (
    <HomeView
      categories={categories}
      sections={sections}
      colors={colors}
      reviews={reviews}
      counts={counts}
    />
  );
}

import type { PrismaClient } from "@prisma/client";

/** The store's three categories (owner, 2026-12-10). Created when missing, never overwritten. */
export const STORE_CATEGORIES = [
  {
    slug: "khimar",
    nameAr: "الخمارات والأطقم",
    nameEn: "Khimars & sets",
    description: "تغطية واسعة بانسيابية هادئة وخامات متماسكة.",
    accent: "#9672AD",
  },
  {
    slug: "niqab",
    nameAr: "النقابات",
    nameEn: "Niqabs",
    description: "قصّات خفيفة وثبات مريح لاستخدام يومي طويل.",
    accent: "#4A3455",
  },
  {
    slug: "veil",
    nameAr: "الطُرح",
    nameEn: "Veils",
    description: "طرح ساترة بلمسات رقيقة.",
    accent: "#C7A96F",
  },
] as const;

export async function ensureStoreCategories(db: PrismaClient) {
  for (const [position, category] of STORE_CATEGORIES.entries())
    await db.category.upsert({
      where: { slug: category.slug },
      update: {},
      create: { ...category, position, published: true, featured: true, showInNav: true },
    });
}

/**
 * The order colours are shown in everywhere on the store (owner, 2026-12-12): calm, dignified colours
 * first (the brown / café / beige family, then the dark classics), so a product's cover photo, its first
 * swatch and every featured picture is one of them. Loud colours stay orderable, listed after the rest.
 *
 * Plain TypeScript with no imports: packages/database/prisma/import-product.ts uses it too.
 */

/** The owner's preference order, by Arabic name. */
export const CALM_COLOR_ORDER = [
  "بني",
  "بني غامق",
  "كافيه",
  "كافيه غامق",
  "كافيه فاتح",
  "كاكاوي",
  "هافان",
  "جملي",
  "عودي",
  "بيج",
  "بيج فاتح",
  "كريمي",
  "أوف وايت",
  "أسود",
  "كحلي",
  "زيتي",
  "زيتوني",
  "أخضر ملكي",
  "رمادي",
  "رصاصي",
  "رصاصي فاتح",
  "موف غامق",
] as const;

/** Never a cover, a first swatch or a featured picture; still sold, after every other colour. */
export const LOUD_COLORS = [
  "نبيتي",
  "برجندي",
  "أحمر",
  "زهري",
  "منت",
  "لافندر",
  "تركواز",
  "بيبي بلو",
  "سماوي",
  "كشمير",
  "كشمير فاتح",
  "موف",
] as const;

/** Same spelling whatever the keyboard: أ/إ/آ → ا, ى → ي, ة → ه, single spaces. */
export const normalizeColorName = (name: string) =>
  name
    .trim()
    .replace(/[ً-ْـ]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/\s+/g, " ");

/**
 * Each piece opens on a different calm colour, so the shop doesn't look like one brown wall
 * (owner, 2026-12-12). A piece not listed here opens on its first calm colour. The colour must be
 * one the piece really comes in; if it isn't, the normal order applies.
 */
export const COVER_COLOR_BY_SLUG: Readonly<Record<string, string>> = {
  "khimar-french-mudarraj": "كافيه",
  "khimar-malaysian-set": "بني",
  "khimar-triangular-set": "كحلي",
  "ninja-pinless-set": "أخضر ملكي",
  "royal-giant-cape": "رصاصي",
};

export const coverColorFor = (slug: string | null | undefined) => (slug ? COVER_COLOR_BY_SLUG[slug] : undefined);

const calmRank = new Map<string, number>(CALM_COLOR_ORDER.map((name, index) => [normalizeColorName(name), index]));
const loud = new Set<string>(LOUD_COLORS.map(normalizeColorName));

/** Rank used for sorting only: calm colours by the owner's list, then unknown names, then loud ones. */
export function colorPreferenceRank(nameAr: string | null | undefined, cover?: string | null): number {
  if (!nameAr) return 1_000;
  const name = normalizeColorName(nameAr);
  if (cover && name === normalizeColorName(cover)) return -1;
  const calm = calmRank.get(name);
  if (calm !== undefined) return calm;
  return loud.has(name) ? 2_000 : 1_000;
}

export const isLoudColor = (nameAr: string | null | undefined) => colorPreferenceRank(nameAr) >= 2_000;

/**
 * Sorts colours (or anything carrying one) into the owner's order. Stable: colours the list does not
 * know keep their relative order after the known calm ones, and loud colours come last, also in order.
 */
export function sortByColorPreference<T>(
  items: readonly T[],
  nameOf: (item: T) => string | null | undefined,
  cover?: string | null,
): T[] {
  return items
    .map((item, index) => ({ item, index, rank: colorPreferenceRank(nameOf(item), cover) }))
    .sort((a, b) => a.rank - b.rank || a.index - b.index)
    .map((entry) => entry.item);
}

/**
 * Puts a product's photos in the owner's colour order, so the first photo (the cover, the card, the
 * share picture) is a calm colour. Each colour's photos stay together and in their own order (front,
 * then back); colours of the same rank keep the order they had. A photo of no colour (a colour chart,
 * say) keeps its place.
 */
export function sortPhotosByColorPreference<T>(
  photos: readonly T[],
  colorOf: (photo: T) => { key: string; nameAr: string | null | undefined } | null | undefined,
  cover?: string | null,
): T[] {
  const firstSeen = new Map<string, number>();
  photos.forEach((photo, index) => {
    const color = colorOf(photo);
    if (color && !firstSeen.has(color.key)) firstSeen.set(color.key, index);
  });
  const colored = photos
    .map((photo, index) => ({ photo, index, color: colorOf(photo) }))
    .filter((entry): entry is { photo: T; index: number; color: { key: string; nameAr: string | null | undefined } } =>
      Boolean(entry.color),
    )
    .sort(
      (a, b) =>
        colorPreferenceRank(a.color.nameAr, cover) - colorPreferenceRank(b.color.nameAr, cover) ||
        firstSeen.get(a.color.key)! - firstSeen.get(b.color.key)! ||
        a.index - b.index,
    );
  let next = 0;
  return photos.map((photo) => (colorOf(photo) ? colored[next++]!.photo : photo));
}

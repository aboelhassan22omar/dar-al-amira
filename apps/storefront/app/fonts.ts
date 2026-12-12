import { Amiri, Aref_Ruqaa, IBM_Plex_Sans_Arabic } from "next/font/google";

/**
 * The shop's three typefaces, self-hosted by Next at build time. next/font needs its options
 * written literally here, so a new shop changes the three imports and calls below (and the names
 * in brand.config.ts `fonts`). Keep the `variable` names: globals.css reads them.
 *
 *   brand    the shop name and the tagline only
 *   display  headings
 *   body     everything people read
 */
export const brandFont = Aref_Ruqaa({ subsets: ["arabic"], weight: ["400", "700"], variable: "--font-brand-loaded", display: "swap" });
export const displayFont = Amiri({ subsets: ["arabic"], weight: ["400", "700"], variable: "--font-display-loaded", display: "swap" });
export const bodyFont = IBM_Plex_Sans_Arabic({
  subsets: ["arabic"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-body-loaded",
  display: "swap",
});

export const fontVariables = `${brandFont.variable} ${displayFont.variable} ${bodyFont.variable}`;

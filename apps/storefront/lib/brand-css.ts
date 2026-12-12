import { brand, type Palette } from "@/brand.config";

/**
 * Turns brand.config.ts into the CSS custom properties globals.css is written against. The result
 * is rendered once in <head> by app/layout.tsx, so the colours are there before the first paint
 * and globals.css itself carries no brand values.
 */

const paletteVars = (p: Palette) => ({
  "--paper": p.paper,
  "--paper-2": p.paper2,
  "--white": p.surface,
  "--ink": p.ink,
  "--ink-2": p.ink2,
  "--ink-3": p.ink3,
  "--plum": p.primary,
  "--plum-hover": p.primaryHover,
  "--on-plum": p.onPrimary,
  "--velvet": p.deep,
  "--velvet-2": p.deep2,
  "--gold": p.accent,
  "--gold-soft": p.accentSoft,
  "--gold-bright": p.accentBright,
  "--line": `rgba(${p.lineRgb}, 0.12)`,
  "--line-strong": `rgba(${p.lineRgb}, 0.24)`,
  "--shadow-rgb": p.shadowRgb,
  "--danger": p.danger,
  "--success": p.success,
});

const shadows = {
  soft: {
    "--shadow-1": "0 1px 2px rgba(var(--shadow-rgb), 0.06), 0 2px 6px -2px rgba(var(--shadow-rgb), 0.08)",
    "--shadow-2":
      "0 1px 2px rgba(var(--shadow-rgb), 0.05), 0 6px 14px -6px rgba(var(--shadow-rgb), 0.14), 0 18px 36px -18px rgba(var(--shadow-rgb), 0.22)",
    "--shadow-3":
      "0 2px 4px rgba(var(--shadow-rgb), 0.06), 0 12px 24px -10px rgba(var(--shadow-rgb), 0.2), 0 32px 64px -28px rgba(var(--shadow-rgb), 0.34)",
  },
  crisp: {
    "--shadow-1": "0 1px 2px rgba(var(--shadow-rgb), 0.12)",
    "--shadow-2": "0 2px 6px rgba(var(--shadow-rgb), 0.14)",
    "--shadow-3": "0 6px 16px rgba(var(--shadow-rgb), 0.18)",
  },
  flat: { "--shadow-1": "none", "--shadow-2": "none", "--shadow-3": "none" },
} as const;

const motion = {
  lively: { "--press-scale": "0.96", "--lift": "-4px", "--rise": "18px", "--pulse": "running" },
  calm: { "--press-scale": "0.98", "--lift": "-2px", "--rise": "8px", "--pulse": "paused" },
  off: { "--press-scale": "1", "--lift": "0px", "--rise": "0px", "--pulse": "paused" },
} as const;

const block = (selector: string, vars: Record<string, string>) =>
  `${selector}{${Object.entries(vars)
    .map(([key, value]) => `${key}:${value}`)
    .join(";")}}`;

export function brandCss(): string {
  const fonts = {
    "--font-brand": `var(--font-brand-loaded), "${brand.fonts.brand}", serif`,
    "--font-display": `var(--font-display-loaded), "${brand.fonts.display}", serif`,
    "--font-body": `var(--font-body-loaded), "${brand.fonts.body}", "Segoe UI", Tahoma, sans-serif`,
  };
  const radius = {
    "--r-control": `${brand.radius.control}px`,
    "--r-chip": `${brand.radius.chip}px`,
    "--r-field": `${brand.radius.field}px`,
    "--r-media": `${brand.radius.media}px`,
    "--r-card": `${brand.radius.card}px`,
    "--r-sheet": `${brand.radius.sheet}px`,
  };
  return [
    block(":root", { ...fonts, ...radius, ...shadows[brand.shadow], ...motion[brand.motion], ...paletteVars(brand.palette.light) }),
    block('[data-theme="dark"]', paletteVars(brand.palette.dark)),
  ].join("\n");
}

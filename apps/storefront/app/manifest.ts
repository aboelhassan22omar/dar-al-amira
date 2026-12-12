import type { MetadataRoute } from "next";
import { brand } from "@/brand.config";

/** The home-screen install, from brand.config.ts (served at /manifest.webmanifest). */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: `${brand.name} ${brand.subline}`.trim(),
    short_name: brand.name,
    lang: brand.defaultLocale,
    dir: brand.defaultLocale === "ar" ? "rtl" : "ltr",
    start_url: "/",
    display: "standalone",
    background_color: brand.palette.light.deep,
    theme_color: brand.palette.light.deep,
    icons: [
      { src: brand.logo.icon192, sizes: "192x192", type: "image/png", purpose: "any" },
      { src: brand.logo.icon512, sizes: "512x512", type: "image/png", purpose: "any" },
      { src: brand.logo.icon512, sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}

import type { Metadata, Viewport } from "next";
import "./globals.css";
import "./palace.css";
import { brand } from "@/brand.config";
import { fontVariables } from "./fonts";
import { BottomNav } from "@/components/bottom-nav";
import { CartProvider } from "@/components/cart-context";
import { Header } from "@/components/header";
import { SiteFooter } from "@/components/site-footer";
import { StorefrontProvider } from "@/components/storefront-provider";
import { WhatsappFloat } from "@/components/whatsapp-float";
import { PressEffects } from "@/components/press-effects";
import { brandCss } from "@/lib/brand-css";
import { serverFetchOptional, siteUrl } from "@/lib/api";
import type { Category, Settings } from "@/lib/types";

/** Used when the API is unreachable, so the shell still renders and explains itself. */
const fallbackSettings: Settings = {
  store: {
    name: brand.name,
    nameEn: brand.nameEn,
    currency: "EGP",
    whatsapp: brand.social.whatsapp,
    whatsappSecondary: "",
    phone: "",
    email: "",
    facebook: brand.social.facebook,
    instagram: brand.social.instagram,
    tiktok: brand.social.tiktok,
  },
  announcement: { active: false, textAr: "", textEn: "" },
  payment: { cod: { fee: 0 }, vodafoneCash: null, instapay: null },
  shipping: { defaultRate: 0, freeThreshold: 0, currency: "EGP", zones: [] },
  homepage: {
    heroEyebrow: "",
    heroEyebrowEn: "",
    heroTitle: "",
    heroTitleEn: "",
    heroBody: "",
    heroBodyEn: "",
    sections: {
      categories: true,
      featured: true,
      bestsellers: true,
      newArrivals: true,
      editorial: true,
      reassurance: true,
    },
  },
  seo: {
    titleTemplate: brand.seo.titleTemplate,
    defaultTitle: brand.seo.defaultTitle,
    defaultDescription: brand.seo.description,
  },
};

/** An empty admin field falls back to the brand config's default (social links, WhatsApp). */
const withBrandDefaults = (settings: Settings): Settings => ({
  ...settings,
  store: {
    ...settings.store,
    whatsapp: settings.store.whatsapp || brand.social.whatsapp,
    facebook: settings.store.facebook || brand.social.facebook,
    instagram: settings.store.instagram || brand.social.instagram,
    tiktok: settings.store.tiktok || brand.social.tiktok,
  },
});

/** Titles and descriptions are owner-editable, so metadata reads them from the API. */
// Pages are rendered when they are asked for, never baked at build time: inside Docker the API is not
// running while the image builds, and a page baked then would stay empty. The API answers are still
// cached (`revalidate` on each fetch), so rendering stays fast.
export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const settings =
    (await serverFetchOptional<Settings>("/v1/catalog/settings", {
      revalidate: 300,
    })) ?? fallbackSettings;
  return {
    metadataBase: new URL(siteUrl()),
    title: {
      default: settings.seo.defaultTitle,
      template: settings.seo.titleTemplate,
    },
    description: settings.seo.defaultDescription,
    applicationName: settings.store.name,
    manifest: "/manifest.webmanifest",
    icons: {
      icon: brand.logo.favicon,
      shortcut: brand.logo.favicon,
      apple: brand.logo.icon512,
    },
    openGraph: {
      locale: brand.defaultLocale === "ar" ? "ar_EG" : "en_US",
      type: "website",
      siteName: settings.store.name,
      images: [brand.logo.ogImage],
    },
    robots: { index: true, follow: true },
  };
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    // The palace look is always the velvet night (owner, 2026-12-18), so the browser bar matches it.
    { media: "(prefers-color-scheme: light)", color: brand.palette.dark.paper },
    { media: "(prefers-color-scheme: dark)", color: brand.palette.dark.paper },
  ],
  // The software keyboard shrinks the layout on Android, so the bottom bars ride above it.
  interactiveWidget: "resizes-content",
};

export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const [settings, categoryPayload] = await Promise.all([
    serverFetchOptional<Settings>("/v1/catalog/settings", { revalidate: 300 }),
    serverFetchOptional<{ categories: Category[] }>("/v1/catalog/categories", {
      revalidate: 300,
    }),
  ]);
  const categories = categoryPayload?.categories ?? [];

  return (
    <html
      lang={brand.defaultLocale}
      dir={brand.defaultLocale === "ar" ? "rtl" : "ltr"}
      data-theme="dark"
      suppressHydrationWarning
      className={fontVariables}
    >
      <head>
        {/* The brand's colours, corners, shadows and motion (brand.config.ts), before the first paint. */}
        <style id="brand-tokens" dangerouslySetInnerHTML={{ __html: brandCss() }} />
        {/* The palace look (owner, 2026-12-18) is one velvet night: the day mode is retired, so an old
            saved choice of "light" no longer applies. */}
        <script
          dangerouslySetInnerHTML={{
            __html: "try{document.documentElement.dataset.theme='dark';document.documentElement.style.colorScheme='dark'}catch(e){}",
          }}
        />
      </head>
      {/* Browser extensions (Grammarly and others) add attributes to <body> before React loads. */}
      <body suppressHydrationWarning>
        {/* The velvet behind every page: a faint eight-pointed star lattice and two soft glows. */}
        <div className="palace-backdrop" aria-hidden="true">
          <i className="glow glow-1" />
          <i className="glow glow-2" />
          <i className="glow glow-3" />
        </div>
        {/* The mihrab arch every framed photo is cut to (clip-path: url(#mihrab)). */}
        <svg width="0" height="0" style={{ position: "absolute" }} aria-hidden="true" focusable="false">
          <clipPath id="mihrab" clipPathUnits="objectBoundingBox">
            <path d="M0,1 L0,.30 C0,.14 .30,.07 .5,0 C.70,.07 1,.14 1,.30 L1,1 Z" />
          </clipPath>
        </svg>
        <a className="skip" href="#content">
          تخطي إلى المحتوى
        </a>
        <StorefrontProvider settings={withBrandDefaults(settings ?? fallbackSettings)}>
          <CartProvider>
            <Header categories={categories} />
            {children}
            <SiteFooter categories={categories} />
            <BottomNav />
            <WhatsappFloat />
            <PressEffects />
          </CartProvider>
        </StorefrontProvider>
      </body>
    </html>
  );
}

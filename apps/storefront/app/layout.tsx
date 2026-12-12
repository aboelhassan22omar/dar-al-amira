import type { Metadata, Viewport } from "next";
import { Amiri, Aref_Ruqaa, IBM_Plex_Sans_Arabic } from "next/font/google";
import "./globals.css";
import { BottomNav } from "@/components/bottom-nav";
import { CartProvider } from "@/components/cart-context";
import { Header } from "@/components/header";
import { SiteFooter } from "@/components/site-footer";
import { StorefrontProvider } from "@/components/storefront-provider";
import { WhatsappFloat } from "@/components/whatsapp-float";
import { serverFetchOptional, siteUrl } from "@/lib/api";
import type { Category, Settings } from "@/lib/types";

// Self-hosted by Next at build time. Aref Ruqaa carries only the name (the calligraphy of the poster),
// Amiri the headings (a book naskh: the maison's serif), IBM Plex Sans Arabic everything people read.
const brandFont = Aref_Ruqaa({ subsets: ["arabic"], weight: ["400", "700"], variable: "--font-aref-ruqaa", display: "swap" });
const displayFont = Amiri({ subsets: ["arabic"], weight: ["400", "700"], variable: "--font-amiri", display: "swap" });
const bodyFont = IBM_Plex_Sans_Arabic({ subsets: ["arabic"], weight: ["400", "500", "600", "700"], variable: "--font-plex-arabic", display: "swap" });

/** Used when the API is unreachable, so the shell still renders and explains itself. */
const fallbackSettings: Settings = {
  store: {
    name: "دار الأميرة",
    nameEn: "Dar Al-Amira",
    currency: "EGP",
    whatsapp: "",
    whatsappSecondary: "",
    phone: "",
    email: "",
    facebook: "",
    instagram: "",
    tiktok: "",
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
    titleTemplate: "%s | دار الأميرة للحجاب والنقاب",
    defaultTitle: "دار الأميرة للحجاب والنقاب | أناقتك.. احتشامك.. سر جمالك",
    defaultDescription:
      "حجاب ونقاب وخمارات بجودة عالية وأسعار مميزة، والشحن لكل محافظات مصر.",
  },
};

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
      icon: "/brand/crown-mark.svg",
      shortcut: "/brand/crown-mark.svg",
      apple: "/brand/crown-icon-512.png",
    },
    openGraph: {
      locale: "ar_EG",
      type: "website",
      siteName: settings.store.name,
      images: ["/brand/campaign/poster.webp"],
    },
    robots: { index: true, follow: true },
  };
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#faf7f2" },
    { media: "(prefers-color-scheme: dark)", color: "#1c0418" },
  ],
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
      lang="ar"
      dir="rtl"
      data-theme="light"
      suppressHydrationWarning
      className={`${brandFont.variable} ${displayFont.variable} ${bodyFont.variable}`}
    >
      <head>
        {/* Night or day before the first paint, so a night visitor never sees a white flash. */}
        <script
          dangerouslySetInnerHTML={{
            __html:
              "try{var t=JSON.parse(localStorage.getItem('amira-theme')||'null');if(!t)t=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';document.documentElement.dataset.theme=t;document.documentElement.style.colorScheme=t}catch(e){}",
          }}
        />
      </head>
      {/* Browser extensions (Grammarly and others) add attributes to <body> before React loads. */}
      <body suppressHydrationWarning>
        <a className="skip" href="#content">
          تخطي إلى المحتوى
        </a>
        <StorefrontProvider settings={settings ?? fallbackSettings}>
          <CartProvider>
            <Header categories={categories} />
            {children}
            <SiteFooter categories={categories} />
            <BottomNav />
            <WhatsappFloat />
          </CartProvider>
        </StorefrontProvider>
      </body>
    </html>
  );
}

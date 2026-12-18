/**
 * ============================================================================================
 *  BRAND CONFIG: the one file that makes this storefront a particular shop.
 *  ملف الهوية: ده الملف الوحيد اللي بيتغيّر عشان المتجر يبقى محل تاني.
 *
 *  A new shop = edit this file + swap the pictures it points to (public/brand/...) + the three
 *  font loaders in app/fonts.ts. Everything else (colours, corners, shadows, motion, copy, SEO
 *  defaults, the manifest, the browser bar colour) is read from here. See docs/TEMPLATE.md.
 *
 *  Settings the owner edits in the admin (store name, WhatsApp, social links, SEO titles, hero
 *  text) still win over the defaults below whenever they are filled in.
 * ============================================================================================
 */

export type Palette = {
  /** Page background. */
  paper: string;
  /** Quiet surfaces: photo backgrounds, soft panels. */
  paper2: string;
  /** Raised surfaces: cards, fields, sheets. */
  surface: string;
  /** Text, then secondary and tertiary text. */
  ink: string;
  ink2: string;
  ink3: string;
  /** The action colour: primary button, selection, the name. */
  primary: string;
  primaryHover: string;
  onPrimary: string;
  /** The deep brand colour: campaign band, footer, WhatsApp button. */
  deep: string;
  deep2: string;
  /** Accent hairlines, stars, the sheen on buttons. */
  accent: string;
  accentSoft: string;
  accentBright: string;
  /** Lines are the primary colour at low opacity, as "r, g, b". */
  lineRgb: string;
  /** Shadows are tinted with this colour (never plain grey), as "r, g, b". */
  shadowRgb: string;
  danger: string;
  success: string;
};

export const brand = {
  /* ---------------------------------------------------------------- identity */
  name: "دار الأميرة",
  nameEn: "Dar Al-Amira",
  /** The small line under the name in the logo. */
  subline: "للحجاب والنقاب",
  sublineEn: "Hijab & niqab",
  tagline: "أناقتك.. احتشامك.. سر جمالك",
  taglineEn: "Your elegance.. your modesty.. your beauty",
  /** The language the shop opens in. */
  defaultLocale: "ar" as "ar" | "en",

  /* ---------------------------------------------------------------- pictures (all under public/) */
  logo: {
    /** The mark beside the name in the header and footer (transparent SVG or PNG). */
    mark: "/brand/logo-mark.svg",
    markWidth: 64,
    markHeight: 50,
    /** Browser tab and home-screen icons. */
    favicon: "/brand/crown-mark.svg",
    icon192: "/brand/crown-icon-192.png",
    icon512: "/brand/crown-icon-512.png",
    /** The picture shown when a link to the shop is shared. */
    ogImage: "/brand/campaign/poster.webp",
  },

  /* ---------------------------------------------------------------- colour */
  palette: {
    light: {
      paper: "#faf7f2",
      paper2: "#f3ece3",
      surface: "#ffffff",
      ink: "#1f0a1b",
      ink2: "#5d4657",
      ink3: "#7c6577",
      primary: "#4c0640",
      primaryHover: "#3a0430",
      onPrimary: "#fffaf2",
      deep: "#1c0418",
      deep2: "#2c0323",
      accent: "#9c6f22",
      accentSoft: "#e7c48a",
      accentBright: "#fadd9e",
      lineRgb: "76, 6, 64",
      shadowRgb: "44, 3, 35",
      danger: "#a3303f",
      success: "#2f7a55",
    },
    /** Night mode: the deep colour becomes the page, the soft accent becomes the action colour. */
    dark: {
      // The palace look (owner, 2026-12-18): deep velvet page, glass surfaces, gold as the action colour.
      paper: "#16030f",
      paper2: "#22051b",
      surface: "#2a0723",
      ink: "#f8efe2",
      ink2: "#dcc7d4",
      ink3: "#b89cae",
      primary: "#e7c48a",
      primaryHover: "#f3d6a2",
      onPrimary: "#2a0623",
      deep: "#100009",
      deep2: "#1c0418",
      accent: "#e7c48a",
      accentSoft: "#e7c48a",
      accentBright: "#fadd9e",
      lineRgb: "231, 196, 138",
      shadowRgb: "0, 0, 0",
      danger: "#ff8a95",
      success: "#7fd3a6",
    },
  } satisfies { light: Palette; dark: Palette },

  /* ---------------------------------------------------------------- type
     Families are loaded in app/fonts.ts (next/font needs literal options there). These names are
     the fallbacks written into CSS and the roles each font plays. */
  fonts: {
    /** The shop name and the tagline only. */
    brand: "Aref Ruqaa",
    /** Headings. */
    display: "Amiri",
    /** Everything people read. */
    body: "IBM Plex Sans Arabic",
  },

  /* ---------------------------------------------------------------- shape (px; 999 = pill) */
  radius: {
    /** Buttons, the search field, the bottom bar's items. */
    control: 999,
    /** Chips: categories, colours, sizes. */
    chip: 999,
    /** Text fields and selects. */
    field: 16,
    /** Product photos. */
    media: 20,
    /** Panels and cards (cart, checkout, reviews). */
    card: 24,
    /** Bottom sheets, the buy bar, the campaign band. */
    sheet: 30,
  },

  /** "soft" layered and tinted, "crisp" short and tight, "flat" none. */
  shadow: "soft" as "soft" | "crisp" | "flat",

  /** "lively" (press, lift, stagger, pulse), "calm" (half the travel), "off" (fades only). */
  motion: "lively" as "lively" | "calm" | "off",

  /* ---------------------------------------------------------------- words */
  seo: {
    titleTemplate: "%s | دار الأميرة للحجاب والنقاب",
    defaultTitle: "دار الأميرة للحجاب والنقاب | أناقتك.. احتشامك.. سر جمالك",
    description: "حجاب ونقاب وخمارات بجودة عالية وأسعار مميزة، والشحن لكل محافظات مصر.",
    searchDescription: "ابحثي في مجموعة دار الأميرة بالاسم أو اللون أو القسم.",
  },

  home: {
    /** Used when the admin's hero title and text are empty. */
    heroTitle: "أناقتك.. احتشامك.. سر جمالك",
    heroTitleEn: "Your elegance.. your modesty.. your beauty",
    heroBody: "حجاب ونقاب وخمارات مختارة بعناية، تصلكِ أينما كنتِ في مصر.",
    heroBodyEn: "Hijabs, niqabs and khimars chosen with care, delivered anywhere in Egypt.",
    /** The category whose window is zoomed on the face (a niqab reads better close up). Empty for none. */
    zoomCategory: "niqab",
    campaign: {
      title: "سر جمالك",
      titleEn: "Your beauty",
      body: "خامات تريحكِ طول اليوم، وألوان تليق بكل إطلالة، وتفاصيل تكمّل حضوركِ.",
      bodyEn: "Fabrics that stay comfortable all day, colours for every look, details that finish it.",
      image: "/brand/campaign/figure.webp",
      imageWidth: 520,
      imageHeight: 1024,
      imageAlt: "منتقبة بنقاب وخمار بنفسجي من دار الأميرة",
      imageAltEn: "A woman in a purple niqab and khimar",
      button: "تسوّقي المجموعة",
      buttonEn: "Shop the collection",
      /** icon: "quality" | "shipping" | "price" | "exchange" | "care" */
      promises: [
        { icon: "quality", ar: "جودة عالية", en: "High quality" },
        { icon: "shipping", ar: "الشحن لكل المحافظات", en: "Shipping to every governorate" },
        { icon: "price", ar: "أسعار مميزة", en: "Great prices" },
      ],
    },
    reviewsTitle: "قالوا عن دار الأميرة",
    reviewsTitleEn: "What customers say",
    /** The Qur'an and hadith band ("معانٍ نعتز بها"). */
    showReflection: true,
  },

  collectionIntro: "كل قطعة بلونها الحقيقي: من الأسود والكحلي إلى الموكا والعاجي والبنفسجي.",
  collectionIntroEn: "Every piece in its real colour: from black and navy to mocha, ivory and purple.",
  searchPlaceholder: "مثال: نقاب أسود، خمار زيتوني…",
  searchPlaceholderEn: "Try: black niqab, olive khimar…",
  thankYou: "شكرًا لاختياركِ دار الأميرة",
  thankYouEn: "Thank you for choosing Dar Al-Amira",

  /* ---------------------------------------------------------------- contact defaults
     Used only while the matching admin setting is empty. WhatsApp is written the Egyptian way. */
  social: {
    whatsapp: "",
    facebook: "https://www.facebook.com/share/1DnJU9GDdx/",
    instagram: "https://www.instagram.com/mohgabat511",
    tiktok: "https://www.tiktok.com/@_elmo7gabat_",
  },
  whatsappGreeting: "السلام عليكم، عايزة أسأل عن حاجة",
  whatsappGreetingEn: "Hello, I have a question",

  /** The footer credit. Set to null to hide it. */
  credit: { label: "AUREXIS", href: "https://aurexis.cc/" } as { label: string; href: string } | null,
} as const;

export type Brand = typeof brand;

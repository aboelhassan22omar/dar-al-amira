/**
 * The response shapes the storefront consumes, mirroring the API's DTOs. They are
 * declared here rather than imported from the API package so the storefront stays
 * a pure HTTP client with no build-time dependency on the server.
 */

export type BadgeKey = "bestseller" | "sale" | "new" | "selected" | null;
export type Color = {
  id: string;
  internalName: string;
  nameAr: string;
  nameEn: string | null;
  hex: string;
};

export type Variant = {
  id: string;
  sku: string;
  size: string | null;
  colorId: string | null;
  price: number;
  priceAdjustment: number;
  available: boolean;
};

export type ProductImage = {
  id: string;
  url: string;
  alt: string;
  neutral: boolean;
  variantId: string | null;
};

export type Product = {
  id: string;
  slug: string;
  nameAr: string;
  nameEn: string | null;
  shortDescription: string;
  shortDescriptionEn: string | null;
  description: string;
  descriptionEn: string | null;
  material: string | null;
  fabric: string | null;
  careInstructions: string | null;
  price: number;
  compareAtPrice: number | null;
  discountPercent: number;
  badge: BadgeKey;
  featured: boolean;
  bestseller: boolean;
  newArrival: boolean;
  isDemo: boolean;
  tags: string[];
  seoTitle: string | null;
  seoDescription: string | null;
  category: {
    id: string;
    slug: string;
    nameAr: string;
    nameEn: string | null;
    accent: string | null;
  };
  images: ProductImage[];
  colors: Color[];
  sizes: string[];
  variants: Variant[];
  inStock: boolean;
  totalStock: number;
  priceRange: { min: number; max: number };
};

export type Category = {
  id: string;
  slug: string;
  nameAr: string;
  nameEn: string | null;
  description: string | null;
  descriptionEn: string | null;
  imageUrl: string | null;
  accent: string | null;
  icon: string | null;
  featured: boolean;
  showInNav: boolean;
  position: number;
  parentId: string | null;
  productCount?: number;
  /** Front photo of one of the category's own pieces (home page arches). */
  coverUrl?: string | null;
  children?: Category[];
};

export type Review = {
  id: string;
  customerName: string;
  rating: number;
  comment: string;
  verifiedPurchase: boolean;
  isDemo: boolean;
  createdAt: string;
};

export type StoreSettings = {
  name: string;
  nameEn: string;
  currency: string;
  whatsapp: string;
  whatsappSecondary: string;
  phone: string;
  email: string;
  facebook: string;
  /** Optional links, shown only when the owner sets them. */
  instagram?: string;
  tiktok?: string;
};

/** Enabled payment methods only (null = turned off by the owner). Fees in piasters. */
export type PaymentOptions = {
  cod: { fee: number } | null;
  vodafoneCash: { fee: number; number: string } | null;
  instapay: { fee: number; address: string } | null;
};
export type PaymentMethod = "cod" | "vodafone_cash" | "instapay";

export type Settings = {
  payment?: PaymentOptions;
  store: StoreSettings;
  announcement: { active: boolean; textAr: string; textEn: string };
  shipping: {
    defaultRate: number;
    freeThreshold: number;
    /** The shipping offer, piastres off every zone (older API answers leave it out). */
    discount?: number;
    /** Order-value tiers: from minSubtotal (piastres) shipping is percent% off (100 = free). */
    tiers?: { minSubtotal: number; percent: number }[];
    currency: string;
    zones: {
      id: string;
      name: string;
      governorates: string[];
      /** Cities priced on their own inside the governorate (older API answers leave it out). */
      areas?: string[];
      rate: number;
      offerRate?: number;
      minDays: number;
      maxDays: number;
    }[];
  };
  homepage: {
    heroEyebrow: string;
    heroEyebrowEn: string;
    heroTitle: string;
    heroTitleEn: string;
    heroBody: string;
    heroBodyEn: string;
    sections: {
      categories: boolean;
      featured: boolean;
      bestsellers: boolean;
      newArrivals: boolean;
      editorial: boolean;
      reassurance: boolean;
    };
  };
  seo: {
    titleTemplate: string;
    defaultTitle: string;
    defaultDescription: string;
  };
};

export type HomePayload = {
  settings: Settings;
  categories: Category[];
  sections: {
    featured: Product[];
    bestsellers: Product[];
    newArrivals: Product[];
    onSale: Product[];
  };
  colors: {
    internalName: string;
    nameAr: string;
    nameEn: string | null;
    hex: string;
  }[];
  reviews: (Review & { productSlug: string; productName: string })[];
  counts: { products: number; colors: number };
};

export type ProductListPayload = {
  items: Product[];
  total: number;
  page: number;
  pages: number;
  facets: {
    price: { min: number; max: number };
    categories: {
      slug: string;
      nameAr: string;
      nameEn: string | null;
      count: number;
    }[];
    colors: {
      internalName: string;
      nameAr: string;
      nameEn: string | null;
      hex: string;
      count: number;
    }[];
    sizes: string[];
  };
};

export type ProductPayload = {
  product: Product;
  reviews: Review[];
  rating: { average: number; count: number };
  related: Product[];
};

export type CartItem = {
  variantId: string;
  productId: string;
  slug: string;
  nameAr: string;
  nameEn: string | null;
  sku: string;
  size: string | null;
  color: {
    id: string;
    nameAr: string;
    nameEn: string | null;
    hex: string;
  } | null;
  image: { url: string; alt: string; neutral: boolean } | null;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
  maxQuantity: number;
  soldOut?: boolean;
};

export type AppliedCoupon =
  | { code: string; applied: true; discount: number }
  | { code: string; applied: false; reason: string; message: string };

export type Cart = {
  token: string;
  items: CartItem[];
  itemCount: number;
  coupon: AppliedCoupon | null;
  rejectedCoupon?: AppliedCoupon;
  summary: {
    subtotal: number;
    discount: number;
    shipping: number;
    total: number;
    currency: string;
  };
  freeShipping: {
    reached: boolean;
    remaining: number;
    percent: number;
    threshold: number;
  };
  shippingQuote: {
    rate: number;
    /** The zone price before the shipping offer (shown struck through). */
    originalRate?: number;
    offerDiscount?: number;
    /** The order-value tier that set the price (100 = free), or null for the flat offer. */
    offerPercent?: number | null;
    free: boolean;
    zoneId: string | null;
    zoneName: string | null;
    minDays: number | null;
    maxDays: number | null;
  };
  /** How far the next order-value shipping tier is (older API answers leave it out). */
  shippingOffer?: {
    current: { minSubtotal: number; percent: number } | null;
    next: { minSubtotal: number; percent: number; remaining: number } | null;
  };
  destination: { governorate: string; area?: string } | null;
};

export type Customer = {
  id: string;
  name: string;
  phone: string;
  email: string | null;
};

export type AccountOrder = {
  number: string;
  status: string;
  total: number;
  placedAt: string;
  itemCount: number;
  items: {
    nameSnapshot: string;
    quantity: number;
    lineTotal: number;
    variantSnapshot: unknown;
  }[];
};

export type Address = {
  id: string;
  name: string;
  phone: string;
  alternatePhone: string | null;
  governorate: string;
  area: string;
  addressLine: string;
  landmark: string | null;
};

export type TrackedOrder = {
  number: string;
  status: string;
  paymentStatus: string;
  paymentMethod: string;
  placedAt: string;
  governorate: string;
  area: string;
  subtotal: number;
  discount: number;
  shipping: number;
  /** What the shipping offer took off: the full price was shipping + shippingDiscount. */
  shippingDiscount?: number;
  paymentFee?: number;
  total: number;
  /** The live transfer number or address, only while a transfer is still owed. */
  transferTo?: string | null;
  hasPaymentProof?: boolean;
  upcoming: string[];
  items: {
    nameSnapshot: string;
    skuSnapshot: string;
    quantity: number;
    unitPrice: number;
    lineTotal: number;
    variantSnapshot: unknown;
  }[];
  history: { toStatus: string; note: string | null; createdAt: string }[];
};

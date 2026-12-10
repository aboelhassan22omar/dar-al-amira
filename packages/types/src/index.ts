export type Money = number;
export type CartLineInput = { variantId: string; quantity: number };
export type ProductCardData = {
  id: string;
  slug: string;
  nameAr: string;
  price: Money;
  compareAtPrice?: Money | null;
  image: string;
  alt: string;
  colors: { nameAr: string; hex: string }[];
  badge?: string;
};
export type AnalyticsEventMap = {
  product_view: { productId: string; variantId?: string };
  category_view: { categoryId: string };
  search: { query: string; results: number };
  add_to_cart: {
    productId: string;
    variantId: string;
    price: number;
    quantity: number;
  };
  remove_from_cart: { variantId: string; quantity: number };
  begin_checkout: { cartId: string; total: number };
  checkout_step: { step: string };
  purchase: { orderId: string; total: number };
  wishlist_add: { productId: string };
  coupon_apply: { code: string; valid: boolean };
};

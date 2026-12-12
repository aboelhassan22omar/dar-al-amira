import { shippingOfferRate } from "@amira/commerce";
import { prisma } from "@amira/database";
import {
  announcementSettingsSchema,
  homepageSettingsSchema,
  paymentSettingsSchema,
  seoSettingsSchema,
  shippingSettingsSchema,
  storeSettingsSchema,
  type AnnouncementSettings,
  type HomepageSettings,
  type PaymentMethod,
  type PaymentSettings,
  type SeoSettings,
  type ShippingSettings,
  type StoreSettings,
} from "@amira/validation";

export type Settings = {
  store: StoreSettings;
  announcement: AnnouncementSettings;
  shipping: ShippingSettings;
  homepage: HomepageSettings;
  seo: SeoSettings;
  payment: PaymentSettings;
};

export const SETTING_KEYS = [
  "store",
  "announcement",
  "shipping",
  "homepage",
  "seo",
  "payment",
] as const;

export type SettingKey = (typeof SETTING_KEYS)[number];

/**
 * A missing or half-written row must never take the store down, so each key is
 * parsed on its own and falls back to the schema defaults.
 */
export async function readSettings(): Promise<Settings> {
  const rows = await prisma.setting.findMany({
    where: { key: { in: [...SETTING_KEYS] } },
  });
  const byKey = new Map(rows.map((row) => [row.key, row.value]));
  const parse = <T>(
    schema: { safeParse: (value: unknown) => { success: boolean; data?: T } },
    key: SettingKey,
    fallback: T,
  ): T => {
    const result = schema.safeParse(byKey.get(key) ?? {});
    return result.success && result.data !== undefined ? result.data : fallback;
  };

  return {
    store: parse(storeSettingsSchema, "store", storeSettingsSchema.parse({})),
    announcement: parse(
      announcementSettingsSchema,
      "announcement",
      announcementSettingsSchema.parse({}),
    ),
    shipping: parse(shippingSettingsSchema, "shipping", {
      defaultRate: 11500,
      freeThreshold: 0,
      discount: 0,
      tiers: [],
      currency: "EGP",
      zones: [],
    }),
    homepage: parse(
      homepageSettingsSchema,
      "homepage",
      homepageSettingsSchema.parse({}),
    ),
    seo: parse(seoSettingsSchema, "seo", seoSettingsSchema.parse({})),
    payment: parse(paymentSettingsSchema, "payment", paymentSettingsSchema.parse({})),
  };
}

/** The fee of a payment method, or null when the owner turned it off (or never set its number). */
export function paymentFee(payment: PaymentSettings, method: PaymentMethod): number | null {
  // No payment method costs the customer anything (owner, 2026-12-10: the store carries the transfer
  // fees). A stored fee is ignored; null still means the method is off.
  if (method === "cod") return payment.cod.enabled ? 0 : null;
  if (method === "vodafone_cash") return payment.vodafoneCash.enabled && payment.vodafoneCash.number ? 0 : null;
  return payment.instapay.enabled && payment.instapay.address ? 0 : null;
}

export async function readShippingSettings(): Promise<ShippingSettings> {
  const row = await prisma.setting.findUnique({ where: { key: "shipping" } });
  const parsed = shippingSettingsSchema.safeParse(row?.value ?? {});
  return parsed.success
    ? parsed.data
    : { defaultRate: 11500, freeThreshold: 0, discount: 0, tiers: [], currency: "EGP", zones: [] };
}

/** The storefront only needs the public half of the settings. */
export function publicSettings(settings: Settings) {
  return {
    store: settings.store,
    announcement: settings.announcement,
    shipping: {
      defaultRate: settings.shipping.defaultRate,
      freeThreshold: settings.shipping.freeThreshold,
      discount: settings.shipping.discount,
      tiers: settings.shipping.tiers,
      currency: settings.shipping.currency,
      zones: settings.shipping.zones
        .filter((zone) => zone.active)
        .map((zone) => ({
          id: zone.id,
          name: zone.name,
          governorates: zone.governorates,
          // A zone with cities is priced for those cities only (e.g. مدينتي inside القاهرة): the checkout lists them.
          areas: zone.areas,
          rate: zone.rate,
          offerRate: shippingOfferRate(zone.rate, settings.shipping.discount),
          minDays: zone.minDays,
          maxDays: zone.maxDays,
        })),
    },
    homepage: settings.homepage,
    seo: settings.seo,
    // The transfer numbers are meant to be shown to customers; only enabled methods go out.
    payment: {
      cod: settings.payment.cod.enabled ? { fee: 0 } : null,
      vodafoneCash:
        settings.payment.vodafoneCash.enabled && settings.payment.vodafoneCash.number
          ? { fee: 0, number: settings.payment.vodafoneCash.number }
          : null,
      instapay:
        settings.payment.instapay.enabled && settings.payment.instapay.address
          ? { fee: 0, address: settings.payment.instapay.address }
          : null,
    },
  };
}

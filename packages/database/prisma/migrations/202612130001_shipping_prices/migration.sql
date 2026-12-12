-- Shipping prices by governorate and city, and the shipping offer (owner's official table, 2026-12-13).
--
--   75  القاهرة، الجيزة
--   80  وجه بحري (12 governorates) and, inside Cairo/Giza: مدينتي، العبور، الشروق، مدينة بدر، مدينة المستقبل،
--       الحوامدية، البدرشين (zones with "areas": a city match beats the governorate price)
--   115 الفيوم، بني سويف، المنيا، أسيوط، سوهاج
--   155 قنا، الأقصر، أسوان، الوادي الجديد، البحر الأحمر، مطروح (only مرسى مطروح and الساحل الشمالي)
--   185 جنوب سيناء (شرم الشيخ، دهب، طور سيناء)
--   شمال سيناء is not in the table: it has no zone, so the checkout does not offer it.
--   Offer: 10 EGP off every price ("discount"), shown struck through at checkout.
--   Order-value tiers ("tiers", on the pieces' subtotal, applied on the zone price): from 1000 EGP shipping
--   is 50% off, from 2000 EGP it is free. She always pays the lowest of the offer and the tier.
--
-- Money is in piastres. The zones live in the "shipping" Setting row (JSON): this replaces that row's
-- zones, sets the offer and turns the old 1500 EGP free-shipping default off; the other keys (currency)
-- are kept. On a fresh database there is no row yet and the catalogue import writes the same values from
-- default-settings.json. Running it again gives the same result.

-- The order keeps what the offer took off, so the admin and the order page can show the full price.
ALTER TABLE "Order" ADD COLUMN IF NOT EXISTS "shippingDiscount" INTEGER NOT NULL DEFAULT 0;

UPDATE "Setting"
SET "value" = "value"
      || jsonb_build_object(
           'defaultRate', 11500,
           'freeThreshold', 0,
           'discount', 1000,
           'tiers', '[{"minSubtotal": 100000, "percent": 50}, {"minSubtotal": 200000, "percent": 100}]'::jsonb,
           'zones', '[
             {"id": "cairo", "name": "القاهرة والجيزة", "rate": 7500, "areas": [], "active": true, "minDays": 1, "maxDays": 3, "governorates": ["القاهرة", "الجيزة"]},
             {"id": "cairo-new-cities", "name": "مدن القاهرة الجديدة", "rate": 8000, "areas": ["مدينتي", "العبور", "الشروق", "مدينة بدر", "مدينة المستقبل"], "active": true, "minDays": 2, "maxDays": 4, "governorates": ["القاهرة"]},
             {"id": "giza-outskirts", "name": "أطراف الجيزة", "rate": 8000, "areas": ["الحوامدية", "البدرشين"], "active": true, "minDays": 2, "maxDays": 4, "governorates": ["الجيزة"]},
             {"id": "lower", "name": "وجه بحري", "rate": 8000, "areas": [], "active": true, "minDays": 2, "maxDays": 4, "governorates": ["الإسكندرية", "الإسماعيلية", "بورسعيد", "السويس", "القليوبية", "المنوفية", "الغربية", "الشرقية", "الدقهلية", "كفر الشيخ", "دمياط", "البحيرة"]},
             {"id": "upper", "name": "وجه قبلي", "rate": 11500, "areas": [], "active": true, "minDays": 3, "maxDays": 6, "governorates": ["الفيوم", "بني سويف", "المنيا", "أسيوط", "سوهاج"]},
             {"id": "south", "name": "جنوب الصعيد والمحافظات البعيدة", "rate": 15500, "areas": [], "active": true, "minDays": 4, "maxDays": 7, "governorates": ["قنا", "الأقصر", "أسوان", "الوادي الجديد", "البحر الأحمر"]},
             {"id": "matrouh", "name": "مرسى مطروح والساحل الشمالي", "rate": 15500, "areas": ["مرسى مطروح", "الساحل الشمالي"], "active": true, "minDays": 4, "maxDays": 7, "governorates": ["مطروح"]},
             {"id": "south-sinai", "name": "جنوب سيناء", "rate": 18500, "areas": [], "active": true, "minDays": 4, "maxDays": 8, "governorates": ["جنوب سيناء"]},
             {"id": "south-sinai-cities", "name": "مدن جنوب سيناء", "rate": 18500, "areas": ["شرم الشيخ", "دهب", "طور سيناء"], "active": true, "minDays": 4, "maxDays": 8, "governorates": ["جنوب سيناء"]}
           ]'::jsonb
         ),
    "updatedAt" = CURRENT_TIMESTAMP
WHERE "key" = 'shipping';

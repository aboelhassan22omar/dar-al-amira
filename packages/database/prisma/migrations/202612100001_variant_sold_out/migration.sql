-- The owner can mark a colour or option as sold out from the admin.
ALTER TABLE "ProductVariant" ADD COLUMN "soldOut" BOOLEAN NOT NULL DEFAULT false;

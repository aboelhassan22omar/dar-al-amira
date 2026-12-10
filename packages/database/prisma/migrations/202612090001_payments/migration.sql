-- Payment methods with fees, transfer screenshots, and the parcel's recipient (2026-12-09).
ALTER TABLE "Order" ADD COLUMN "paymentFee" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Order" ADD COLUMN "paymentProofPath" TEXT;
ALTER TABLE "Order" ADD COLUMN "paymentProofAt" TIMESTAMP(3);
ALTER TABLE "Order" ADD COLUMN "paymentReviewedAt" TIMESTAMP(3);
ALTER TABLE "Order" ADD COLUMN "recipientName" TEXT;

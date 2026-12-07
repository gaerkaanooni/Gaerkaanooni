-- AlterTable
ALTER TABLE "Referral" ADD COLUMN     "trackingCode" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "Referral_trackingCode_key" ON "Referral"("trackingCode");


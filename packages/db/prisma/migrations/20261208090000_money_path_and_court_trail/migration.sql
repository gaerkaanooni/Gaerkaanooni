-- AlterEnum
ALTER TYPE "ContributionStatus" ADD VALUE 'REFUND_PENDING';

-- AlterTable
ALTER TABLE "Case" ADD COLUMN     "courtName" TEXT,
ADD COLUMN     "filedAt" TIMESTAMP(3),
ADD COLUMN     "filingRef" TEXT,
ADD COLUMN     "finalizedAt" TIMESTAMP(3),
ADD COLUMN     "outcomeSummary" TEXT,
ADD COLUMN     "resolvedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "Contribution" ADD COLUMN     "capturedAt" TIMESTAMP(3),
ADD COLUMN     "razorpayPaymentId" TEXT,
ADD COLUMN     "razorpayRefundId" TEXT,
ADD COLUMN     "refundedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "Disbursement" ADD COLUMN     "note" TEXT,
ADD COLUMN     "payee" TEXT,
ADD COLUMN     "recordedBy" TEXT;

-- CreateTable
CREATE TABLE "WebhookEvent" (
    "id" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WebhookEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Contribution_razorpayOrderId_key" ON "Contribution"("razorpayOrderId");

-- CreateIndex
CREATE UNIQUE INDEX "Contribution_razorpayPaymentId_key" ON "Contribution"("razorpayPaymentId");

-- CreateIndex
CREATE INDEX "Contribution_backerId_idx" ON "Contribution"("backerId");


-- AlterTable
ALTER TABLE "Case" ADD COLUMN     "matterNo" SERIAL NOT NULL;

-- AlterTable
ALTER TABLE "Submission" ADD COLUMN     "trackingCode" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "Case_matterNo_key" ON "Case"("matterNo");

-- CreateIndex
CREATE UNIQUE INDEX "Submission_trackingCode_key" ON "Submission"("trackingCode");


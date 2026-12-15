-- DropIndex
DROP INDEX "ChecklistTemplateItem_templateId_position_key";

-- DropIndex
DROP INDEX "SurveyChecklistItem_surveyId_idx";

-- DropIndex
DROP INDEX "SurveyChecklistItem_surveyId_position_key";

-- AlterTable
ALTER TABLE "AppSetting" ADD COLUMN     "pdfPaperSize" TEXT NOT NULL DEFAULT 'A4',
ADD COLUMN     "technicianCanEditObservations" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "technicianCanUploadPhotos" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "whatsappTemplateLanguage" TEXT NOT NULL DEFAULT 'en';

-- AlterTable
ALTER TABLE "Survey" ADD COLUMN     "adminComment" TEXT,
ADD COLUMN     "reviewNote" TEXT,
ADD COLUMN     "submittedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "SurveyPhoto" ADD COLUMN     "sizeBytes" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "uploadedById" TEXT;

-- CreateTable
CREATE TABLE "StaffLoginToken" (
    "id" TEXT NOT NULL,
    "staffUserId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StaffLoginToken_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "StaffLoginToken_tokenHash_key" ON "StaffLoginToken"("tokenHash");

-- CreateIndex
CREATE INDEX "StaffLoginToken_staffUserId_idx" ON "StaffLoginToken"("staffUserId");

-- CreateIndex
CREATE INDEX "ChecklistTemplateItem_templateId_position_idx" ON "ChecklistTemplateItem"("templateId", "position");

-- CreateIndex
CREATE INDEX "SurveyChecklistItem_surveyId_position_idx" ON "SurveyChecklistItem"("surveyId", "position");

-- AddForeignKey
ALTER TABLE "StaffLoginToken" ADD CONSTRAINT "StaffLoginToken_staffUserId_fkey" FOREIGN KEY ("staffUserId") REFERENCES "StaffUser"("id") ON DELETE CASCADE ON UPDATE CASCADE;


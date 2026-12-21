-- AlterTable
ALTER TABLE "class_blocks" ADD COLUMN     "importBatchId" TEXT;

-- AlterTable
ALTER TABLE "wods" ADD COLUMN     "importBatchId" TEXT;

-- CreateIndex
CREATE INDEX "class_blocks_importBatchId_idx" ON "class_blocks"("importBatchId");

-- CreateIndex
CREATE INDEX "wods_importBatchId_idx" ON "wods"("importBatchId");

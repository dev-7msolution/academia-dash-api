-- CreateTable
CREATE TABLE "wod_plans" (
    "id" TEXT NOT NULL,
    "boxId" TEXT NOT NULL,
    "date" TEXT NOT NULL,
    "title" TEXT,
    "draft" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "wod_plans_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "wod_plans_boxId_date_idx" ON "wod_plans"("boxId", "date");

-- AddForeignKey
ALTER TABLE "wod_plans" ADD CONSTRAINT "wod_plans_boxId_fkey" FOREIGN KEY ("boxId") REFERENCES "boxes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

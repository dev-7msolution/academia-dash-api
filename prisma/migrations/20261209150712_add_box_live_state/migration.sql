-- CreateEnum
CREATE TYPE "LiveTimerStatus" AS ENUM ('IDLE', 'RUNNING', 'PAUSED');

-- DropForeignKey
ALTER TABLE "class_occurrences" DROP CONSTRAINT "class_occurrences_coachId_fkey";

-- CreateTable
CREATE TABLE "box_live_states" (
    "id" TEXT NOT NULL,
    "boxId" TEXT NOT NULL,
    "classOccurrenceId" TEXT,
    "activeWodPartId" TEXT,
    "timerStatus" "LiveTimerStatus" NOT NULL DEFAULT 'IDLE',
    "timerStartedAt" TIMESTAMP(3),
    "accumulatedSeconds" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "box_live_states_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "box_live_states_boxId_key" ON "box_live_states"("boxId");

-- AddForeignKey
ALTER TABLE "class_occurrences" ADD CONSTRAINT "class_occurrences_coachId_fkey" FOREIGN KEY ("coachId") REFERENCES "box_memberships"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "box_live_states" ADD CONSTRAINT "box_live_states_boxId_fkey" FOREIGN KEY ("boxId") REFERENCES "boxes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "box_live_states" ADD CONSTRAINT "box_live_states_classOccurrenceId_fkey" FOREIGN KEY ("classOccurrenceId") REFERENCES "class_occurrences"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "box_live_states" ADD CONSTRAINT "box_live_states_activeWodPartId_fkey" FOREIGN KEY ("activeWodPartId") REFERENCES "wod_parts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

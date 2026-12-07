-- CreateEnum
CREATE TYPE "MembershipRole" AS ENUM ('OWNER', 'COACH', 'STUDENT');

-- CreateEnum
CREATE TYPE "MovementCategory" AS ENUM ('GYMNASTICS', 'WEIGHTLIFTING', 'MONOSTRUCTURAL', 'OTHER');

-- CreateEnum
CREATE TYPE "ScoreType" AS ENUM ('FOR_TIME', 'AMRAP', 'MAX_LOAD', 'EMOM', 'ROUNDS_REPS');

-- CreateEnum
CREATE TYPE "ResultCategory" AS ENUM ('RX', 'SCALED');

-- CreateTable
CREATE TABLE "boxes" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "boxes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "box_memberships" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "boxId" TEXT NOT NULL,
    "role" "MembershipRole" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "box_memberships_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "movements" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "category" "MovementCategory" NOT NULL DEFAULT 'OTHER',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "movements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "class_occurrences" (
    "id" TEXT NOT NULL,
    "boxId" TEXT NOT NULL,
    "scheduledAt" TIMESTAMP(3) NOT NULL,
    "coachId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "class_occurrences_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "wods" (
    "id" TEXT NOT NULL,
    "classOccurrenceId" TEXT NOT NULL,
    "title" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "wods_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "wod_parts" (
    "id" TEXT NOT NULL,
    "wodId" TEXT NOT NULL,
    "order" INTEGER NOT NULL,
    "scoreType" "ScoreType" NOT NULL,
    "scheme" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "wod_parts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "wod_part_movements" (
    "id" TEXT NOT NULL,
    "wodPartId" TEXT NOT NULL,
    "movementId" TEXT NOT NULL,
    "order" INTEGER NOT NULL,
    "note" TEXT,

    CONSTRAINT "wod_part_movements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "checkins" (
    "id" TEXT NOT NULL,
    "classOccurrenceId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "checkedInAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "checkins_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "results" (
    "id" TEXT NOT NULL,
    "checkinId" TEXT NOT NULL,
    "wodPartId" TEXT NOT NULL,
    "category" "ResultCategory" NOT NULL DEFAULT 'RX',
    "valueRaw" TEXT NOT NULL,
    "valueSeconds" INTEGER,
    "valueReps" INTEGER,
    "valueLoad" DOUBLE PRECISION,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "results_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "box_memberships_userId_boxId_role_key" ON "box_memberships"("userId", "boxId", "role");

-- CreateIndex
CREATE UNIQUE INDEX "movements_name_key" ON "movements"("name");

-- CreateIndex
CREATE UNIQUE INDEX "wods_classOccurrenceId_key" ON "wods"("classOccurrenceId");

-- CreateIndex
CREATE UNIQUE INDEX "wod_parts_wodId_order_key" ON "wod_parts"("wodId", "order");

-- CreateIndex
CREATE UNIQUE INDEX "wod_part_movements_wodPartId_order_key" ON "wod_part_movements"("wodPartId", "order");

-- CreateIndex
CREATE UNIQUE INDEX "checkins_classOccurrenceId_studentId_key" ON "checkins"("classOccurrenceId", "studentId");

-- CreateIndex
CREATE UNIQUE INDEX "results_checkinId_key" ON "results"("checkinId");

-- AddForeignKey
ALTER TABLE "boxes" ADD CONSTRAINT "boxes_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "box_memberships" ADD CONSTRAINT "box_memberships_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "box_memberships" ADD CONSTRAINT "box_memberships_boxId_fkey" FOREIGN KEY ("boxId") REFERENCES "boxes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "class_occurrences" ADD CONSTRAINT "class_occurrences_boxId_fkey" FOREIGN KEY ("boxId") REFERENCES "boxes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "class_occurrences" ADD CONSTRAINT "class_occurrences_coachId_fkey" FOREIGN KEY ("coachId") REFERENCES "box_memberships"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "wods" ADD CONSTRAINT "wods_classOccurrenceId_fkey" FOREIGN KEY ("classOccurrenceId") REFERENCES "class_occurrences"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "wod_parts" ADD CONSTRAINT "wod_parts_wodId_fkey" FOREIGN KEY ("wodId") REFERENCES "wods"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "wod_part_movements" ADD CONSTRAINT "wod_part_movements_wodPartId_fkey" FOREIGN KEY ("wodPartId") REFERENCES "wod_parts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "wod_part_movements" ADD CONSTRAINT "wod_part_movements_movementId_fkey" FOREIGN KEY ("movementId") REFERENCES "movements"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "checkins" ADD CONSTRAINT "checkins_classOccurrenceId_fkey" FOREIGN KEY ("classOccurrenceId") REFERENCES "class_occurrences"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "checkins" ADD CONSTRAINT "checkins_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "box_memberships"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "results" ADD CONSTRAINT "results_checkinId_fkey" FOREIGN KEY ("checkinId") REFERENCES "checkins"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "results" ADD CONSTRAINT "results_wodPartId_fkey" FOREIGN KEY ("wodPartId") REFERENCES "wod_parts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

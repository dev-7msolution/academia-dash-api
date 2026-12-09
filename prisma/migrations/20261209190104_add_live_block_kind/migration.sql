-- CreateEnum
CREATE TYPE "LiveBlockKind" AS ENUM ('WARMUP', 'SKILL', 'WOD');

-- AlterTable
ALTER TABLE "box_live_states" ADD COLUMN     "activeBlockKind" "LiveBlockKind";

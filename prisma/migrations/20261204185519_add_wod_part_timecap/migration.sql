-- DropForeignKey
ALTER TABLE "movements" DROP CONSTRAINT "movements_boxId_fkey";

-- AlterTable
ALTER TABLE "wod_parts" ADD COLUMN     "timeCapSeconds" INTEGER;

-- AddForeignKey
ALTER TABLE "movements" ADD CONSTRAINT "movements_boxId_fkey" FOREIGN KEY ("boxId") REFERENCES "boxes"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- CreateEnum
CREATE TYPE "ClassBlockKind" AS ENUM ('WARMUP', 'SKILL');

-- CreateTable
CREATE TABLE "class_blocks" (
    "id" TEXT NOT NULL,
    "classOccurrenceId" TEXT NOT NULL,
    "kind" "ClassBlockKind" NOT NULL,
    "title" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "class_blocks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "class_block_movements" (
    "id" TEXT NOT NULL,
    "classBlockId" TEXT NOT NULL,
    "movementId" TEXT NOT NULL,
    "order" INTEGER NOT NULL,
    "reps" INTEGER,
    "note" TEXT,

    CONSTRAINT "class_block_movements_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "class_blocks_classOccurrenceId_kind_key" ON "class_blocks"("classOccurrenceId", "kind");

-- CreateIndex
CREATE UNIQUE INDEX "class_block_movements_classBlockId_order_key" ON "class_block_movements"("classBlockId", "order");

-- AddForeignKey
ALTER TABLE "class_blocks" ADD CONSTRAINT "class_blocks_classOccurrenceId_fkey" FOREIGN KEY ("classOccurrenceId") REFERENCES "class_occurrences"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "class_block_movements" ADD CONSTRAINT "class_block_movements_classBlockId_fkey" FOREIGN KEY ("classBlockId") REFERENCES "class_blocks"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "class_block_movements" ADD CONSTRAINT "class_block_movements_movementId_fkey" FOREIGN KEY ("movementId") REFERENCES "movements"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

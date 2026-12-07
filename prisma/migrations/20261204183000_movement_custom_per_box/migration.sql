-- Movimentos passam a poder ser globais (boxId null) ou customizados por
-- um box (boxId preenchido). Trocamos a unique simples em "name" por dois
-- índices parciais: um garante nome único no catálogo global, outro
-- garante nome único dentro de cada box.
DROP INDEX "movements_name_key";

ALTER TABLE "movements" ADD COLUMN "boxId" TEXT;

CREATE UNIQUE INDEX "movements_global_name_key" ON "movements"("name") WHERE "boxId" IS NULL;
CREATE UNIQUE INDEX "movements_box_name_key" ON "movements"("boxId", "name") WHERE "boxId" IS NOT NULL;

ALTER TABLE "movements" ADD CONSTRAINT "movements_boxId_fkey" FOREIGN KEY ("boxId") REFERENCES "boxes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

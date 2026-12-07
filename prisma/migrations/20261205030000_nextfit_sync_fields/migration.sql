-- ClassOccurrence criada automaticamente pela sincronização do NextFit não
-- tem coach definido, então coachId passa a ser opcional.
ALTER TABLE "class_occurrences" ALTER COLUMN "coachId" DROP NOT NULL;

-- Rastreia o id da agenda no NextFit, pra não duplicar a mesma aula em
-- execuções seguintes do job de sincronização.
ALTER TABLE "class_occurrences" ADD COLUMN "nextfitAgendaId" INTEGER;
CREATE UNIQUE INDEX "class_occurrences_boxId_nextfitAgendaId_key" ON "class_occurrences"("boxId", "nextfitAgendaId");

-- Cache do id do cliente no NextFit, preenchido na primeira vez que a
-- sincronização resolve esse aluno — evita buscar por nome de novo depois.
ALTER TABLE "box_memberships" ADD COLUMN "nextfitClienteId" INTEGER;
CREATE UNIQUE INDEX "box_memberships_boxId_nextfitClienteId_key" ON "box_memberships"("boxId", "nextfitClienteId");

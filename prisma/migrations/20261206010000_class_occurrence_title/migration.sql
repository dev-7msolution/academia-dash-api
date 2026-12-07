-- Nome/descrição da aula — permite distinguir aulas que coincidem no
-- mesmo horário (salas/modalidades diferentes, comum em dados do NextFit).
ALTER TABLE "class_occurrences" ADD COLUMN "title" TEXT;

-- Guarda a origem/tipo reportados pelo NextFit no check-in sincronizado
-- (null em check-ins feitos direto no nosso app).
ALTER TABLE "checkins" ADD COLUMN "nextfitOrigem" TEXT;
ALTER TABLE "checkins" ADD COLUMN "nextfitTipo" TEXT;

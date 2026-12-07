-- Credencial da integração NextFit por box (sempre armazenada criptografada
-- pela aplicação — ver src/lib/crypto.ts — nunca em texto plano).
ALTER TABLE "boxes" ADD COLUMN "nextfitApiKey" TEXT;

-- Corrige o ON DELETE da FK movements.boxId para CASCADE: um movimento
-- customizado não tem sentido sem o box que o criou, então ao deletar o
-- box ele deve ser deletado também (em vez de virar "global" com SET NULL).
ALTER TABLE "movements" DROP CONSTRAINT "movements_boxId_fkey";
ALTER TABLE "movements" ADD CONSTRAINT "movements_boxId_fkey" FOREIGN KEY ("boxId") REFERENCES "boxes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

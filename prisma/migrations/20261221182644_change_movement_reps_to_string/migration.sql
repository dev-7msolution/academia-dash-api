-- Converte "reps" de Int para String nos movimentos de WOD e de blocos
-- (warmup/skill/advanced), preservando os valores existentes, para permitir
-- lançar reps não-numéricas (ex: "200m", "30 segundos").
ALTER TABLE "wod_part_movements" ALTER COLUMN "reps" TYPE TEXT USING "reps"::TEXT;
ALTER TABLE "class_block_movements" ALTER COLUMN "reps" TYPE TEXT USING "reps"::TEXT;

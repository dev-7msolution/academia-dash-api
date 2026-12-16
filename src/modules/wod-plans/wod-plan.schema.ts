import { z } from "zod";
import { wodDraftSchema } from "../wod-import/wod-import.schema.js";

export const createWodPlanSchema = z.object({
  date: z.string().min(1).describe("Formato YYYY-MM-DD"),
  title: z
    .string()
    .min(1)
    .optional()
    .describe("Quando preenchido, só aplica em aulas com esse título (case-insensitive). Sem isso, aplica em qualquer aula da data."),
  draft: wodDraftSchema,
});

export type CreateWodPlanInput = z.infer<typeof createWodPlanSchema>;

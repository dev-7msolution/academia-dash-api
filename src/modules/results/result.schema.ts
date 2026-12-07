import { z } from "zod";

export const upsertResultSchema = z.object({
  wodPartId: z.string().uuid(),
  category: z.enum(["RX", "SCALED"]).default("RX"),
  valueRaw: z.string().min(1),
  valueSeconds: z.number().int().nonnegative().optional(),
  valueReps: z.number().int().nonnegative().optional(),
  valueLoad: z.number().nonnegative().optional(),
});

export type UpsertResultInput = z.infer<typeof upsertResultSchema>;
